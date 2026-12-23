import { NextResponse } from 'next/server';
import { emptyWorkspace } from '@/mock/seed';
import { ApiError, executeRoute } from '@/mock';
import { inTeam, scopedClients, scopedLeads, scopedMeetings, scopedProjects, scopedTasks, scopedVisits } from '@/mock/handlers.core';
import { ensureDepartments, meetingAttendeeIds } from '@/mock/departments';
import { crmCollections, runWorkspaceRequest } from './crm-store';
import { readBillingEmail, sendBillingPdf } from './billing-email';
import { billingDocumentRequest } from './billing-documents';
import { locationRequest, locationRoute, pruneWorkspaceLocation } from './location-verification';
import { pushRequest } from './web-push';
import { requestPasswordReset, resetPassword } from './password-reset';
import { getDb } from '@/db';
import {
  crmId, crmOrigin, digest, emailAddress, hashPassword, issueSession, rateLimit,
  sessionResponse, sessionScope, sessionToken, verifyPassword, webSessionStatus,
} from './crm-auth';
import {
  invitationCooldown, requireStaffPasswordChange, sendStaffInvitation,
  temporaryPasswordExpired, temporaryStaffPassword,
} from './staff-invitation';

const noStore = { 'Cache-Control': 'no-store' };
const maxRequestBytes = 3 * 1024 * 1024;
const unauthorized = () => new ApiError(401, 'Invalid email or password.');
const expired = () => new ApiError(401, 'Session expired. Please sign in again.');
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const activityScopes = {
  lead: scopedLeads, client: scopedClients, project: scopedProjects,
  task: scopedTasks, meeting: scopedMeetings, visit: scopedVisits,
};

function enquiryHeaders(request) {
  const origin = request.headers.get('origin');
  return origin ? {
    ...noStore,
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Website-Key',
    Vary: 'Origin',
  } : noStore;
}

export async function crmOptions(request, { params }) {
  const path = '/' + (await params).path.join('/');
  return new Response(null, path === '/public/enquiries'
    ? { status: 204, headers: enquiryHeaders(request) }
    : { status: 405, headers: noStore });
}

function safeJson(value, depth = 0) {
  if (!value || typeof value !== 'object') return;
  if (depth > 24) throw new ApiError(422, 'The request contains deeply nested data.');
  for (const [key, child] of Object.entries(value)) {
    if (['__proto__', 'prototype', 'constructor'].includes(key) || key.startsWith('$') || key.includes('\0')) {
      throw new ApiError(422, 'The request contains an invalid field.');
    }
    safeJson(child, depth + 1);
  }
}

function assertRequestOrigin(request) {
  const origin = request.headers.get('origin');
  if (origin && origin !== crmOrigin(request)) {
    throw new ApiError(403, 'This request must come from the CRM website.');
  }
}

async function readBody(request, publicEnquiry) {
  if (request.method === 'GET') return {};
  if (!publicEnquiry) assertRequestOrigin(request);
  if (Number(request.headers.get('content-length')) > maxRequestBytes) {
    throw new ApiError(413, 'The request or attachment is too large.');
  }
  const raw = await request.text();
  if (!raw) return {};
  if (Buffer.byteLength(raw) > maxRequestBytes) throw new ApiError(413, 'The request or attachment is too large.');
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    throw new ApiError(415, 'Send the request as JSON.');
  }
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    throw new ApiError(400, 'The request body is not valid JSON.');
  }
  if (!body || Array.isArray(body) || typeof body !== 'object') throw new ApiError(422, 'Send a JSON object.');
  safeJson(body);
  return body;
}

function validateLinks(state, user, path, body) {
  if (/^\/(projects|tasks|meetings|visits|clients|leads)(?:\/|$)/.test(path)) {
    for (const id of [body.assigneeId, body.employeeId, body.managerId, body.ownerUserId, ...teamList(body.memberIds)]) {
      if (id == null || id === '') continue;
      if (!state.users.some((member) => member.id === id && member.status === 'active') || !inTeam(state, user, id)) {
        throw new ApiError(403, 'Assignments must use active members of your team.');
      }
    }
    if (path.startsWith('/meetings') && body.attendeeIds !== undefined) {
      const allowed = meetingAttendeeIds(state, user);
      if (teamList(body.attendeeIds).some((id) => !allowed.has(id))) throw new ApiError(403, 'Meeting attendees must be active members of your department or the owner.');
    }
    const readScope = { leadId: scopedLeads, clientId: scopedClients, projectId: scopedProjects };
    for (const [key, read] of Object.entries(readScope)) {
      if (body[key] && !read(state, user).some((record) => record.id === body[key])) {
        throw new ApiError(404, 'The linked record was not found in your workspace or team.');
      }
    }
  }
  if (/^\/users(?:\/[^/]+)?$/.test(path) && body.reportingManagerId) {
    const manager = state.users.find((entry) => entry.id === body.reportingManagerId && entry.status === 'active');
    if (!manager || !['manager', 'owner'].includes(manager.role) ||
        (user.role !== 'owner' && manager.id !== user.id)) {
      throw new ApiError(403, 'Select an active reporting manager in your team.');
    }
  }
}

function teamList(value) {
  if (value == null) return [];
  if (!Array.isArray(value)) throw new ApiError(422, 'Team members must be supplied as a list.');
  return value;
}

function checkEmailAvailable(state, email, id) {
  if (state.users.some((user) => user.email === email && user.id !== id)) {
    throw new ApiError(409, 'This email address is already in use.');
  }
}

function runRoute(state, request, path, { user, body, query }) {
  return executeRoute(state, request.method, path, { user, body, query, makeId: crmId }).result;
}

async function register(request, { workspaces, sessions, limits }, body, token) {
  await rateLimit(request, limits, 'register', 8, 3600);
  if (typeof body.companyName !== 'string' || typeof body.ownerName !== 'string' ||
      !body.companyName.trim() || !body.ownerName.trim()) {
    throw new ApiError(422, 'Enter the workspace name and owner name.');
  }
  const state = emptyWorkspace();
  const password = await hashPassword(body.password);
  const { user, company } = runRoute(state, request, '/auth/register', {
    body: { ...body, companyName: body.companyName.trim(), ownerName: body.ownerName.trim(), email: emailAddress(body.email), password },
  });
  await workspaces.insertOne({ _id: company.id, revision: 0, state });
  return issueSession(request, sessions, user, password, { user, company }, token);
}

async function login(request, { sessions, limits }, body, token) {
  await rateLimit(request, limits, 'login', 20, 600);
  const email = emailAddress(body.email);
  const workspace = await getDb().workspaceByEmail(email);
  const user = workspace?.state.users.find((member) => member.email === email);
  const password = user && workspace.state.passwords[user.id];
  if (!await verifyPassword(body.password, password) || !user) throw unauthorized();
  if (user.status !== 'active') throw new ApiError(403, 'Your account is deactivated. Contact your owner.');
  if (temporaryPasswordExpired(user)) {
    throw new ApiError(403, 'Your temporary password has expired. Ask your workspace owner to resend the invitation.', 'TEMPORARY_PASSWORD_EXPIRED');
  }
  return issueSession(request, sessions, user, password, { user, company: workspace.state.companies[0] }, token);
}

function canInvite(state, actor, role, reportTo = actor.id) {
  return actor.role === 'owner' || (actor.role === 'manager' && role === 'employee' &&
    reportTo === actor.id && state.workspaceConfig[actor.companyId]?.permissions.manager?.employees?.create);
}

function invitationDetails(state, member, credential) {
  requireStaffPasswordChange(member, credential);
  return { member, workspace: state.companies[0].name, credential };
}

async function authenticated(request, { workspaces, sessions, limits }, path, query, body, token) {
  if (!token) throw expired();
  const session = await sessions.findOne({ ...sessionScope(request, token), expiresAt: { $gt: new Date() } });
  if (!session) throw expired();
  const workspace = await workspaces.findOne({ _id: session.companyId });
  const outcome = await runWorkspaceRequest(workspaces, workspace, async (state, revision) => {
    ensureDepartments(state);
    pruneWorkspaceLocation(state, session.companyId);
    const user = state.users.find((member) => member.id === session.userId && member.status === 'active');
    const current = user && state.passwords[user.id];
    if (!current || digest(current) !== session.credential) throw expired();
    if (temporaryPasswordExpired(user)) {
      throw new ApiError(401, 'Your temporary password has expired. Ask your workspace owner to resend the invitation.', 'TEMPORARY_PASSWORD_EXPIRED');
    }
    if (path === '/auth/change-password' && request.method === 'POST') {
      if (!await verifyPassword(body.currentPassword, current)) throw new ApiError(422, 'Current password is incorrect.');
      if (body.newPassword === body.currentPassword) throw new ApiError(422, 'Choose a password different from your current password.');
      state.passwords[user.id] = await hashPassword(body.newPassword);
      if (user.mustChangePassword) {
        delete user.mustChangePassword;
        delete user.temporaryPasswordIssuedAt;
        delete user.temporaryPasswordExpiresAt;
        return { user, newCredential: state.passwords[user.id], firstPasswordChanged: true };
      }
      return { user, newCredential: state.passwords[user.id] };
    }
    if (path === '/auth/session' && ['GET', 'POST'].includes(request.method)) {
      return { sessionStatus: true };
    }
    if (user.mustChangePassword && !(path === '/auth/me' && request.method === 'GET')) {
      throw new ApiError(403, 'Change your temporary password before opening the CRM.', 'PASSWORD_CHANGE_REQUIRED');
    }
    if (user.role === 'owner' && /^\/tracking\/(consent|shift|pings)(?:\/|$)/.test(path)) {
      throw new ApiError(403, 'Owners can view team locations without starting a personal shift.');
    }
    if (locationRoute(path, request.method)) return { location: { request, state, user, session, limits, path, body, query } };
    if (path === '/sync' && request.method === 'GET') {
      const unread = state.notifications.filter((notification) => notification.userId === user.id && !notification.read);
      return { data: { revision, items: unread.slice(0, 100), unreadCount: unread.length } };
    }
    if ((path === '/push/config' && request.method === 'GET') ||
        (request.method === 'POST' && ['/push/status', '/push/subscribe', '/push/unsubscribe', '/push/test'].includes(path))) {
      return { push: { user, session, path, body } };
    }

    if (path.startsWith('/billing/documents')) {
      return { billingDocuments: { user, session, state, method: request.method, path, query, body } };
    }

    if (path === '/billing/email' && request.method === 'POST') {
      const moduleKey = body.kind === 'quotation' ? 'quotations' : 'invoices';
      const permissions = state.workspaceConfig[user.companyId]?.permissions[user.role];
      if (user.role !== 'owner' && (!permissions?.clients?.view || !permissions?.[moduleKey]?.view || !permissions?.[moduleKey]?.create)) {
        throw new ApiError(403, 'You do not have permission to email this document.');
      }
      const client = scopedClients(state, user).find((entry) => entry.id === body.clientId);
      if (!client) throw new ApiError(404, 'Client not found.');
      return { billingEmail: { ...body, client, workspaceName: state.companies[0].name } };
    }

    const resend = request.method === 'POST' && path.match(/^\/users\/([^/]+)\/resend-invitation$/);
    if (resend) {
      const member = state.users.find((entry) => entry.id === resend[1]);
      if (!member || !canInvite(state, user, member.role, member.reportingManagerId)) {
        throw new ApiError(404, 'Staff account not found.');
      }
      if (!member.mustChangePassword || member.status !== 'active') {
        throw new ApiError(422, 'Only active staff who still need to change their first password can receive another invitation.');
      }
      if (Date.now() - Date.parse(member.temporaryPasswordIssuedAt) < invitationCooldown) {
        throw new ApiError(429, 'Wait one minute before resending the invitation.');
      }
      const credential = await temporaryStaffPassword();
      state.passwords[member.id] = credential.hash;
      return { data: { id: member.id }, invitation: invitationDetails(state, member, credential) };
    }

    if (path.startsWith('/visits') && query.date && !Number.isFinite(Date.parse(query.date))) throw new ApiError(422, 'Invalid visit date.');
    if (user.role === 'employee' && request.method === 'PATCH' && /^\/visits\/[^/]+$/.test(path)) {
      const currentVisit = state.visits.find((visit) => visit.companyId === user.companyId && visit.id === path.split('/').at(-1) && visit.employeeId === user.id);
      if (currentVisit && ['employeeId', 'clientId', 'lat', 'lng', 'scheduledAt'].some((field) => body[field] !== undefined && body[field] !== currentVisit[field])) {
        throw new ApiError(403, 'Ask your manager to change the assigned visit verification details.');
      }
    }
    if ((request.method === 'POST' && path === '/visits') || (request.method === 'PATCH' && /^\/visits\/[^/]+$/.test(path))) {
      for (const [field, bound] of [['lat', 90], ['lng', 180]]) {
        if ((request.method === 'POST' || body[field] !== undefined) && (!Number.isFinite(body[field]) || Math.abs(body[field]) > bound)) {
          throw new ApiError(422, 'Invalid assigned visit coordinates.');
        }
      }
      if (body.scheduledAt !== undefined && (typeof body.scheduledAt !== 'string' || !Number.isFinite(Date.parse(body.scheduledAt)))) throw new ApiError(422, 'Invalid scheduled visit time.');
    }
    validateLinks(state, user, path, body);
    if (path === '/activity' && user.role !== 'owner' && query.entityType && query.entityId) {
      const scope = activityScopes[query.entityType];
      if (!hasOwn(activityScopes, query.entityType) || !scope(state, user).some((entry) => entry.id === query.entityId)) {
        throw new ApiError(404, 'This record is unavailable to your team.');
      }
    }
    if (/^\/tasks\/[^/]+$/.test(path) && request.method === 'PATCH' && body.status === 'done' && user.role === 'employee') {
      throw new ApiError(403, 'Employees submit work for review.');
    }
    const createsUser = path === '/users' && request.method === 'POST';
    const updatesUser = /^\/users\/[^/]+$/.test(path) && request.method === 'PATCH';
    let input = body;
    let credential;
    let pendingMember;
    if (createsUser || updatesUser) {
      input = { ...body };
      if (createsUser && (typeof body.name !== 'string' || !body.name.trim() || !['employee', 'manager'].includes(body.role))) {
        throw new ApiError(422, 'Enter the employee name and select a role.');
      }
      if (hasOwn(body, 'email') || createsUser) {
        input.email = emailAddress(body.email);
        checkEmailAvailable(state, input.email, updatesUser ? path.split('/').at(-1) : undefined);
      }
      if (body.role !== undefined && !['employee', 'manager'].includes(body.role)) throw new ApiError(422, 'Select a valid staff role.');
      if (createsUser) {
        if (!canInvite(state, user, body.role)) {
          throw new ApiError(403, 'You cannot create this staff account.');
        }
        credential = await temporaryStaffPassword(body.password);
        input.password = credential.hash;
      } else {
        const id = path.split('/').at(-1);
        const member = state.users.find((entry) => entry.id === id && entry.role !== 'owner');
        if (hasOwn(body, 'password') && user.role !== 'owner') {
          throw new ApiError(403, 'Only the owner can reset a staff password.');
        }
        if (hasOwn(body, 'password') && !member) {
          throw new ApiError(404, 'Staff account not found.');
        }
        if (member?.mustChangePassword && (hasOwn(body, 'password') || (input.email && input.email !== member.email))) {
          if (!canInvite(state, user, member.role, member.reportingManagerId)) {
            throw new ApiError(403, 'You cannot replace this staff invitation.');
          }
          pendingMember = member;
          credential = await temporaryStaffPassword(body.password);
          state.passwords[id] = credential.hash;
        } else if (hasOwn(body, 'password')) {
          state.passwords[id] = await hashPassword(body.password);
        }
        delete input.password;
      }
    }
    const data = runRoute(state, request, path, { user, body: input, query });
    if (createsUser) {
      const member = state.users.find((entry) => entry.id === data.id);
      const invitation = invitationDetails(state, member, credential);
      return { data: { ...data, mustChangePassword: true }, invitation };
    }
    if (pendingMember) {
      return { data, invitation: invitationDetails(state, pendingMember, credential) };
    }
    return { data };
  });

  if (outcome.location) {
    const result = await locationRequest(outcome.location);
    return result instanceof Response ? result : NextResponse.json({ data: result }, { headers: noStore });
  }
  if (outcome.sessionStatus) {
    const delay = request.method === 'POST' ? body.activityDelay ?? null : undefined;
    return NextResponse.json({ data: await webSessionStatus(sessions, session, delay) }, { headers: noStore });
  }
  if (outcome.push) {
    if (path === '/push/test' || path === '/push/subscribe') {
      await rateLimit(request, limits, `push:${session.userId}`, 20, 600);
    }
    return NextResponse.json({ data: await pushRequest(outcome.push) }, { headers: noStore });
  }
  if (outcome.newCredential) {
    const response = await issueSession(request, sessions, outcome.user, outcome.newCredential, { ok: true }, token);
    if (outcome.firstPasswordChanged) {
      await sessions.deleteMany({ companyId: session.companyId, userId: session.userId, credential: session.credential }).catch((error) => {
        console.warn('Expired staff sessions could not be removed', { code: error.code || error.name });
      });
    }
    return response;
  }
  if (path === '/company' && request.method === 'DELETE') {
    return sessionResponse(request, outcome.data);
  }
  if (outcome.billingDocuments) {
    return NextResponse.json({ data: await billingDocumentRequest(outcome.billingDocuments) }, { headers: noStore });
  }
  if (outcome.billingEmail) {
    await rateLimit(request, limits, `billing-email:${session.companyId}:${session.userId}`, 20, 600);
    const data = await sendBillingPdf(outcome.billingEmail);
    return NextResponse.json({ data }, { headers: noStore });
  }
  const data = outcome.invitation
    ? { ...outcome.data, invitationStatus: await sendStaffInvitation(request, outcome.invitation) }
    : outcome.data;
  return NextResponse.json({ data }, { headers: noStore });
}

export async function crmRequest(request, { params }) {
  const path = '/' + (await params).path.join('/');
  const isPost = request.method === 'POST';
  const publicEnquiry = isPost && path === '/public/enquiries';
  const billingEmail = isPost && path === '/billing/email';
  const headers = publicEnquiry ? enquiryHeaders(request) : noStore;
  try {
    if (path === '/billing/document-generated') throw new ApiError(404, 'Endpoint not found.');
    if (path === '/demo/reset') throw new ApiError(404, 'This endpoint is available only in demo mode.');
    const publicAuth = isPost && ['/auth/register', '/auth/login', '/auth/logout', '/auth/forgot-password', '/auth/reset-password'].includes(path);
    const token = sessionToken(request);
    if (!publicAuth && !publicEnquiry && !token) throw expired();
    if (billingEmail) assertRequestOrigin(request);
    const body = billingEmail ? await readBillingEmail(request) : await readBody(request, publicEnquiry);
    const query = Object.fromEntries(request.nextUrl.searchParams);
    const collections = await crmCollections();

    if (isPost && path === '/auth/forgot-password') {
      return NextResponse.json({ data: await requestPasswordReset(request, collections, body) }, { headers: noStore });
    }
    if (isPost && path === '/auth/reset-password') {
      await resetPassword(request, collections, body);
      return sessionResponse(request, { ok: true });
    }
    if (isPost && path === '/auth/register') return await register(request, collections, body, token);
    if (isPost && path === '/auth/login') return await login(request, collections, body, token);
    if (isPost && path === '/auth/logout') {
      if (token) {
        const result = await collections.sessions.deleteOne(sessionScope(request, token));
        if (result.deletedCount) await getDb().collection('crm_push_subscriptions').deleteMany({ sessionId: token });
      }
      return sessionResponse(request, { ok: true });
    }
    if (publicEnquiry) {
      const key = request.headers.get('x-website-key') || query.key || body.websiteKey || body.key;
      if (typeof key !== 'string' || key.length > 128) throw new ApiError(401, 'Invalid or inactive website key.');
      await rateLimit(request, collections.limits, 'enquiry', 100, 60);
      const workspace = await collections.workspaces.findOne({ 'state.websites.secret': key });
      if (!workspace) throw new ApiError(401, 'Invalid or inactive website key.');
      const data = await runWorkspaceRequest(collections.workspaces, workspace, (state) => {
        const website = state.websites.find((site) => site.secret === key && site.active);
        if (!website) throw new ApiError(401, 'Invalid or inactive website key.');
        const origin = request.headers.get('origin');
        if (origin && origin !== crmOrigin(request)) {
          let hostname;
          try { hostname = new URL(origin).hostname; } catch { throw new ApiError(403, 'Website origin is not allowed.'); }
          if (!website.allowedDomains.some((domain) => domain.toLowerCase() === hostname.toLowerCase())) {
            throw new ApiError(403, 'Website origin is not allowed.');
          }
        }
        return runRoute(state, request, path, { body, query: { ...query, key } });
      });
      return NextResponse.json({ data }, { headers });
    }
    return await authenticated(request, collections, path, query, body, token);
  } catch (failure) {
    let error = failure;
    if (error.code === '23505' && error.constraint === 'crm_account_emails_pkey') error = new ApiError(409, 'This email address is already in use.');
    if (error instanceof ApiError) {
      return NextResponse.json({ error: { message: error.message, code: error.code } }, { status: error.status, headers });
    }
    if (error instanceof TypeError || error instanceof RangeError) {
      return NextResponse.json({ error: { message: 'The request contains invalid data.', code: 'VALIDATION' } }, { status: 422, headers });
    }
    console.error('CRM API request failed', { method: request.method, code: error.code ?? error.name });
    return NextResponse.json({ error: { message: 'The CRM service is temporarily unavailable.', code: 'UNAVAILABLE' } }, { status: 503, headers });
  }
}
