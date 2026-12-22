// Mock handlers: auth, users, leads, enquiries, integrations, clients. Mirrors docs/API_CONTRACT.md exactly.
import { route, paginate, applyFilters, inRange, requireFields, findOr404, ApiError, resetDb, workspaceConfig } from './engine';
import { findDuplicateLead, nextRoundRobinAssignee, isLeadActive, computePerformance } from '@/lib/rules';
import { LEAD_STAGES } from '@/lib/constants';
import { avatarColors } from '@/lib/utils';
import { ensureDepartments, visiblePeople } from './departments';

// ---------- Scoping (identical rules to the backend) ----------
export const coll = (db, user, name) => (db[name] || []).filter((x) => x.companyId === user.companyId);
export const teamIds = (db, user) => (user.role === 'owner' ? null : user.role === 'manager' ? [user.id, ...visiblePeople(db, user).filter((u) => u.reportingManagerId === user.id && u.departmentId === user.departmentId).map((u) => u.id)] : [user.id]);
export const inTeam = (db, user, id) => { const t = teamIds(db, user); return !t || t.includes(id); };
export const managerOf = (db, userId) => db.users.find((u) => u.id === userId)?.reportingManagerId || null;
export const ownersAndManagersOf = (db, user, userId) => [...coll(db, user, 'users').filter((u) => u.role === 'owner').map((u) => u.id), managerOf(db, userId)].filter(Boolean);
export const publicUser = (u) => { if (!u) return null; const { ...rest } = u; return rest; };
export function scopedUsers(db, user) { const all = coll(db, user, 'users'); if (user.role === 'owner') return all; const t = teamIds(db, user); return all.filter((u) => t.includes(u.id)); }
export function scopedLeads(db, user) { const all = coll(db, user, 'leads'); if (user.role === 'owner') return all; if (user.role === 'manager') { const t = teamIds(db, user); return all.filter((l) => !l.assigneeId || t.includes(l.assigneeId) || l.createdBy === user.id); } return all.filter((l) => l.assigneeId === user.id); }
export function scopedProjects(db, user) { const all = coll(db, user, 'projects'); if (user.role === 'owner') return all; if (user.role === 'manager') { const t = teamIds(db, user); return all.filter((p) => p.managerId === user.id || p.memberIds.some((m) => t.includes(m))); } return all.filter((p) => p.memberIds.includes(user.id) || p.managerId === user.id); }
export function scopedTasks(db, user) { const all = coll(db, user, 'tasks'); if (user.role === 'owner') return all; if (user.role === 'manager') { const t = teamIds(db, user); const pids = scopedProjects(db, user).filter((p) => p.managerId === user.id).map((p) => p.id); return all.filter((x) => pids.includes(x.projectId) || t.includes(x.assigneeId) || x.reporterId === user.id); } return all.filter((x) => x.assigneeId === user.id); }
export function scopedMeetings(db, user) { const all = coll(db, user, 'meetings'); if (user.role === 'owner') return all; const t = teamIds(db, user); return all.filter((m) => t.includes(m.organizerId) || m.attendeeIds.some((a) => t.includes(a))); }
export function scopedVisits(db, user) { const all = coll(db, user, 'visits'); if (user.role === 'owner') return all; const t = teamIds(db, user); return all.filter((v) => t.includes(v.employeeId) || v.assignedBy === user.id); }
export function scopedClients(db, user) { const all = coll(db, user, 'clients'); if (user.role === 'owner') return all; const t = teamIds(db, user); const linked = new Set([...scopedProjects(db, user).map((p) => p.clientId), ...scopedLeads(db, user).map((l) => l.clientId), ...scopedVisits(db, user).map((v) => v.clientId)].filter(Boolean)); return all.filter((c) => t.includes(c.ownerUserId) || linked.has(c.id)); }
export function scopedEnquiries(db, user) { const leadIds = new Set(scopedLeads(db, user).map((l) => l.id)); return coll(db, user, 'enquiries').filter((e) => leadIds.has(e.leadId)); }
const assertVisible = (list, id, label) => findOr404(list, id, label);
const touchLead = (l, iso) => { l.lastActivityAt = iso; l.updatedAt = iso; };
export const userName = (db, id) => db.users.find((u) => u.id === id)?.name || (id ? 'Unknown' : 'Website');

// ---------- Auth ----------
route('POST', '/auth/login', ({ db, body }) => {
  requireFields(body, ['email', 'password']);
  const user = db.users.find((u) => u.email.toLowerCase() === String(body.email).toLowerCase());
  if (!user || db.passwords[user.id] !== body.password) throw new ApiError(401, 'Invalid email or password');
  if (user.status !== 'active') throw new ApiError(403, 'Your account is deactivated. Contact your owner.');
  return { token: `mock:${user.id}`, user: publicUser(user), company: db.companies.find((c) => c.id === user.companyId) };
}, { public: true, noFail: true });
route('POST', '/auth/register', ({ db, body, uid, iso }) => {
  requireFields(body, ['companyName', 'ownerName', 'email', 'password']);
  if (db.users.some((u) => u.email.toLowerCase() === body.email.toLowerCase())) throw new ApiError(422, 'An account with this email already exists');
  const company = { id: uid('co'), name: body.companyName, industry: body.industry || '', city: body.city || '', address: '', phone: body.phone || '', email: body.email, website: '', createdAt: iso };
  const user = { id: uid('u'), companyId: company.id, name: body.ownerName, email: body.email, phone: body.phone || '', role: 'owner', designation: 'Owner', reportingManagerId: null, status: 'active', avatarColor: avatarColors[0], consentAcceptedAt: null, createdAt: iso };
  db.companies.push(company); db.users.push(user); db.passwords[user.id] = body.password;
  ensureDepartments(db);
  return { token: `mock:${user.id}`, user: publicUser(user), company };
}, { public: true, noFail: true });
route('POST', '/auth/logout', () => ({ ok: true }), { noFail: true });
route('GET', '/auth/me', ({ db, user }) => ({ user: publicUser(user), company: db.companies.find((c) => c.id === user.companyId) }), { noFail: true });
route('PATCH', '/auth/profile', ({ db, user, body, log }) => { ['name', 'phone', 'designation'].forEach((k) => { if (body[k] != null) user[k] = body[k]; }); log('profile.updated', 'user', user.id, user.name); return publicUser(user); });
route('POST', '/auth/change-password', ({ db, user, body }) => { requireFields(body, ['currentPassword', 'newPassword']); if (db.passwords[user.id] !== body.currentPassword) throw new ApiError(422, 'Current password is incorrect'); if (String(body.newPassword).length < 8) throw new ApiError(422, 'New password must be at least 8 characters'); db.passwords[user.id] = body.newPassword; return { ok: true }; });

// ---------- Users ----------
route('GET', '/users/directory', ({ db, user }) => visiblePeople(db, user).map(({ id, name, role, reportingManagerId, departmentId, status, avatarColor, designation, email, phone }) => ({ id, name, role, reportingManagerId, departmentId, status, avatarColor, designation, email, phone })), { noFail: true });
route('GET', '/users', ({ db, user, query, assert }) => { assert('employees', 'view'); return paginate(applyFilters(visiblePeople(db, user).filter((person) => user.role === 'owner' || person.role !== 'owner'), query, ['role', 'status', 'reportingManagerId', 'departmentId']), query, { searchKeys: ['name', 'email', 'designation', 'phone'], defaultSort: 'name', defaultOrder: 'asc' }); });

function staffDepartment(db, actor, body, existing) {
  const available = coll(db, actor, 'departments');
  const departmentId = body.departmentId ?? existing?.departmentId ?? (actor.role === 'owner' ? (available.length === 1 ? available[0].id : null) : actor.departmentId);
  if (!available.some((department) => department.id === departmentId)) throw new ApiError(422, 'Select a department.');
  if (actor.role !== 'owner' && departmentId !== actor.departmentId) throw new ApiError(403, 'You can only manage staff in your department.');
  return departmentId;
}
function reportingManager(db, actor, body, departmentId, role, existing) {
  if (role === 'manager') return coll(db, actor, 'users').find((member) => member.role === 'owner')?.id || null;
  if (actor.role === 'manager') return actor.id;
  const selected = body.reportingManagerId === undefined ? existing?.reportingManagerId : body.reportingManagerId;
  if (!selected) return null;
  const manager = coll(db, actor, 'users').find((member) => member.id === selected && member.status === 'active' && (member.role === 'owner' || (member.role === 'manager' && member.departmentId === departmentId)));
  if (!manager || manager.id === existing?.id) {
    if (body.reportingManagerId === undefined) return null;
    throw new ApiError(422, 'Reporting managers must belong to the selected department.');
  }
  return manager.id;
}
route('POST', '/users', ({ db, user, body, assert, uid, iso, log, notify }) => {
  assert('employees', 'create'); requireFields(body, ['name', 'email', 'role']);
  if (body.role === 'owner' || (user.role !== 'owner' && body.role !== 'employee')) throw new ApiError(403, user.role === 'owner' ? 'Only one owner per company' : 'Managers can only create employees');
  if (db.users.some((u) => u.email.toLowerCase() === body.email.toLowerCase())) throw new ApiError(422, 'Email already in use');
  const departmentId = staffDepartment(db, user, body);
  const u = { id: uid('u'), companyId: user.companyId, name: body.name, email: body.email, phone: body.phone || '', role: body.role, designation: body.designation || '', departmentId, reportingManagerId: reportingManager(db, user, body, departmentId, body.role), status: 'active', avatarColor: avatarColors[db.users.length % avatarColors.length], consentAcceptedAt: null, createdAt: iso };
  db.users.push(u); db.passwords[u.id] = body.password || 'password123'; log('user.created', 'user', u.id, u.name, { role: u.role }); notify(u.id, { type: 'user', title: 'Welcome to Founder OS', body: `${user.name} added you as ${u.role}.`, link: '/settings' });
  return publicUser(u);
});
route('GET', '/users/:id', ({ db, user, params }) => {
  const u = assertVisible(visiblePeople(db, user), params.id, 'User');
  if (user.role !== 'owner' && !scopedUsers(db, user).some((member) => member.id === u.id)) {
    return { ...publicUser(u), profileOnly: true, manager: null, reports: [], leads: [], tasks: [], visits: [], performance: computePerformance(u.id, { tasks: [], leads: [], visits: [] }) };
  }
  const leads = coll(db, user, 'leads').filter((l) => l.assigneeId === u.id), tasks = coll(db, user, 'tasks').filter((t) => t.assigneeId === u.id), visits = coll(db, user, 'visits').filter((v) => v.employeeId === u.id);
  const people = visiblePeople(db, user);
  return { ...publicUser(u), manager: publicUser(people.find((x) => x.id === u.reportingManagerId)), reports: people.filter((x) => x.reportingManagerId === u.id).map(publicUser), leads, tasks, visits, performance: computePerformance(u.id, { tasks, leads, visits }) };
});
route('GET', '/users/:id/performance', ({ db, user, params, query }) => { const u = assertVisible(scopedUsers(db, user), params.id, 'User'); const f = (arr, k) => arr.filter((x) => !query.from && !query.to ? true : inRange(x[k], query.from, query.to)); return computePerformance(u.id, { tasks: f(coll(db, user, 'tasks'), 'createdAt'), leads: f(coll(db, user, 'leads'), 'createdAt'), visits: f(coll(db, user, 'visits'), 'scheduledAt') }); });
route('PATCH', '/users/:id', ({ db, user, params, body, assert, log }) => {
  assert('employees', 'edit'); const u = assertVisible(scopedUsers(db, user), params.id, 'User');
  if (user.role !== 'owner' && (u.role !== 'employee' || body.role)) throw new ApiError(403, 'Managers can only edit their employees');
  if (body.role === 'owner' && u.role !== 'owner') throw new ApiError(403, 'Only one owner per company');
  if (u.role !== 'owner') {
    const role = user.role === 'owner' && body.role ? body.role : u.role;
    const departmentId = staffDepartment(db, user, body, u);
    const managerId = reportingManager(db, user, body, departmentId, role, u);
    if (role !== 'manager' || departmentId !== u.departmentId) {
      for (const report of coll(db, user, 'users').filter((member) => member.reportingManagerId === u.id)) {
        if (role !== 'manager' || report.departmentId !== departmentId) report.reportingManagerId = null;
      }
    }
    Object.assign(u, { role, departmentId, reportingManagerId: managerId });
  }
  ['name', 'phone', 'designation', 'email'].forEach((k) => { if (body[k] !== undefined) u[k] = body[k]; });
  log('user.updated', 'user', u.id, u.name); return publicUser(u);
});
route('POST', '/users/:id/status', ({ db, user, params, body, assert, log }) => { assert('employees', 'edit'); const u = assertVisible(scopedUsers(db, user), params.id, 'User'); if (u.role === 'owner') throw new ApiError(403, 'Owner cannot be deactivated'); u.status = body.status === 'inactive' ? 'inactive' : 'active'; log(`user.${u.status === 'active' ? 'activated' : 'deactivated'}`, 'user', u.id, u.name); return publicUser(u); });
route('POST', '/users/bulk-status', ({ db, user, body, assert, log }) => { assert('employees', 'edit'); const list = scopedUsers(db, user).filter((u) => body.ids.includes(u.id) && u.role !== 'owner'); list.forEach((u) => { u.status = body.status; log(`user.${u.status === 'active' ? 'activated' : 'deactivated'}`, 'user', u.id, u.name); }); return { updated: list.length }; });

function deleteEmployees({ db, user, config, assert, log, iso }, ids) {
  assert('employees', 'delete');
  if (!['owner', 'manager'].includes(user.role)) throw new ApiError(403, 'Only owners and authorized managers can delete employees');
  if (!Array.isArray(ids) || !ids.length || !ids.every((id) => typeof id === 'string' && id)) {
    throw new ApiError(422, 'Select at least one employee to delete');
  }

  const visible = scopedUsers(db, user);
  const employees = [...new Set(ids)].map((id) => findOr404(visible, id, 'Employee'));
  if (employees.some((employee) => employee.id === user.id || employee.role === 'owner')) {
    throw new ApiError(403, 'The owner and your own account cannot be deleted here');
  }
  if (user.role === 'manager' && employees.some((employee) => employee.role !== 'employee' || employee.reportingManagerId !== user.id)) {
    throw new ApiError(403, 'Managers can only delete their direct-report employees');
  }

  const deleted = new Set(employees.map((employee) => employee.id));
  const owner = coll(db, user, 'users').find((member) => member.role === 'owner');
  const active = new Set(coll(db, user, 'users').filter((member) => member.status === 'active' && !deleted.has(member.id)).map((member) => member.id));
  const replacements = new Map(employees.map((employee) => [employee.id, active.has(employee.reportingManagerId) ? employee.reportingManagerId : owner.id]));
  const replace = (id) => replacements.get(id) ?? id;

  for (const member of coll(db, user, 'users')) member.reportingManagerId = replace(member.reportingManagerId);
  for (const lead of coll(db, user, 'leads')) {
    if (isLeadActive(lead)) lead.assigneeId = replace(lead.assigneeId);
  }
  for (const client of coll(db, user, 'clients')) client.ownerUserId = replace(client.ownerUserId);
  for (const project of coll(db, user, 'projects')) {
    project.managerId = replace(project.managerId);
    project.memberIds = project.memberIds.filter((id) => !deleted.has(id));
  }
  for (const task of coll(db, user, 'tasks')) {
    if (task.status === 'done') continue;
    if (deleted.has(task.assigneeId)) {
      const managerId = db.projects.find((project) => project.id === task.projectId)?.managerId;
      task.assigneeId = active.has(managerId) ? managerId : replace(task.assigneeId);
    }
    task.reporterId = replace(task.reporterId);
    task.reviewerId = replace(task.reviewerId);
  }
  for (const meeting of coll(db, user, 'meetings')) {
    if (meeting.status !== 'scheduled') continue;
    meeting.organizerId = replace(meeting.organizerId);
    meeting.attendeeIds = meeting.attendeeIds.filter((id) => !deleted.has(id));
  }
  for (const visit of coll(db, user, 'visits')) {
    if (visit.status === 'planned') {
      visit.employeeId = replace(visit.employeeId);
      visit.assignedBy = replace(visit.assignedBy);
    } else if (deleted.has(visit.employeeId) && ['on_the_way', 'arrived'].includes(visit.status)) {
      Object.assign(visit, { status: 'missed', missedAt: iso, missedReason: 'Assigned employee account was deleted' });
    }
  }

  const assignment = config.settings.assignment;
  if (assignment.userIds.some((id) => deleted.has(id))) {
    assignment.userIds = assignment.userIds.filter((id) => !deleted.has(id));
    assignment.cursor = 0;
  }
  for (const employee of employees) {
    delete db.passwords[employee.id];
    log('user.deleted', 'user', employee.id, employee.name);
  }
  db.users = db.users.filter((member) => !deleted.has(member.id));
  for (const key of ['notifications', 'shifts', 'pings']) {
    db[key] = db[key].filter((record) => record.companyId !== user.companyId || !deleted.has(record.userId));
  }
  return { deleted: employees.length };
}

route('DELETE', '/users/:id', (ctx) => deleteEmployees(ctx, [ctx.params.id]), { persistRequired: true });
route('POST', '/users/bulk-delete', (ctx) => deleteEmployees(ctx, ctx.body.ids), { persistRequired: true });

// ---------- Leads ----------
const assignLead = (ctx, lead, assigneeId, silent) => {
  const { db, user, iso, notify, log } = ctx; const target = db.users.find((u) => u.id === assigneeId);
  if (assigneeId && (!target || target.status !== 'active')) throw new ApiError(422, 'Assignee must be an active user');
  if (assigneeId && !inTeam(db, user, assigneeId)) throw new ApiError(403, 'You can only assign to your own team');
  lead.assigneeId = assigneeId || null; touchLead(lead, iso);
  if (assigneeId && !silent) { notify(assigneeId, { type: 'lead', title: 'Lead assigned to you', body: `${lead.name}${lead.company ? ` (${lead.company})` : ''}`, link: `/leads/${lead.id}` }); log('lead.assigned', 'lead', lead.id, lead.name, { assigneeId }); }
};
const changeStage = (ctx, lead, stage, note = '') => {
  if (!LEAD_STAGES.some((s) => s.value === stage)) throw new ApiError(422, 'Invalid stage');
  if (stage === lead.stage) return;
  lead.stageHistory.push({ from: lead.stage, to: stage, at: ctx.iso, by: ctx.user.id, note }); lead.stage = stage; touchLead(lead, ctx.iso);
  ctx.log('lead.stage_changed', 'lead', lead.id, lead.name, { from: lead.stageHistory.at(-1).from, to: stage });
};
const leadDetail = (db, user, lead) => {
  const visits = coll(db, user, 'visits').filter((v) => v.leadId === lead.id), meetings = coll(db, user, 'meetings').filter((m) => m.leadId === lead.id), enquiries = coll(db, user, 'enquiries').filter((e) => e.leadId === lead.id);
  const timeline = [
    ...lead.interactions.map((i) => ({ id: i.id, kind: i.type, title: i.summary, at: i.at, by: i.by, meta: i.meta })),
    ...lead.stageHistory.map((h, k) => ({ id: `sh${k}`, kind: 'stage', title: h.from ? `Stage moved ${h.from} → ${h.to}` : 'Lead created', detail: h.note, at: h.at, by: h.by })),
    ...lead.followUps.filter((f) => f.status !== 'pending').map((f) => ({ id: f.id, kind: 'follow_up', title: `Follow-up ${f.status}: ${f.note}`, at: f.doneAt || f.date, by: lead.assigneeId })),
    ...visits.map((v) => ({ id: v.id, kind: 'visit', title: `Visit ${v.status.replace('_', ' ')}: ${v.purpose}`, detail: v.checkOut?.note, at: v.checkOut?.at || v.checkIn?.at || v.scheduledAt, by: v.employeeId, link: `/visits/${v.id}` })),
    ...meetings.map((m) => ({ id: m.id, kind: 'meeting', title: `Meeting: ${m.title}`, detail: m.notes, at: m.start, by: m.organizerId, link: `/meetings?open=${m.id}` })),
    ...enquiries.map((e) => ({ id: e.id, kind: 'enquiry', title: e.status === 'attached_duplicate' ? 'Duplicate website enquiry attached' : 'Website enquiry received', detail: e.message, at: e.receivedAt, by: null })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at));
  return { ...lead, assignee: publicUser(visiblePeople(db, user).find((u) => u.id === lead.assigneeId)), client: db.clients.find((c) => c.id === lead.clientId) || null, visits, meetings, enquiries, timeline };
};
route('GET', '/leads', ({ db, user, query, assert }) => {
  assert('leads', 'view'); let list = applyFilters(scopedLeads(db, user), query, ['stage', 'assigneeId', 'source', 'sourceMeta.websiteId']);
  if (query.unassigned === 'true') list = list.filter((l) => !l.assigneeId && isLeadActive(l));
  if (query.active === 'true') list = list.filter(isLeadActive);
  if (query.from || query.to) list = list.filter((l) => inRange(l.createdAt, query.from, query.to));
  const res = paginate(list, query, { searchKeys: ['name', 'company', 'phone', 'email', 'notes'] });
  return { ...res, items: res.items.map((l) => ({ ...l, assigneeName: userName(db, l.assigneeId), pendingFollowUps: l.followUps.filter((f) => f.status === 'pending').length })) };
});
route('GET', '/leads/pipeline', ({ db, user }) => { const leads = scopedLeads(db, user); return LEAD_STAGES.map((s) => ({ stage: s.value, label: s.label, count: leads.filter((l) => l.stage === s.value).length })); });
route('POST', '/leads', (ctx) => {
  const { db, user, body, uid, iso, log } = ctx; ctx.assert('leads', 'create'); requireFields(body, ['name']);
  const dup = findDuplicateLead(coll(db, user, 'leads'), body); if (dup && body.force !== true) throw new ApiError(409, `A lead with this phone/email already exists: ${dup.name}`, 'DUPLICATE');
  const lead = { id: uid('l'), companyId: user.companyId, name: body.name, company: body.company || '', phone: body.phone || '', email: body.email || '', source: body.source || 'other', sourceMeta: body.sourceMeta || {}, stage: 'new', assigneeId: null, notes: body.notes || '', lostReason: null, revisit: { flag: false, date: null }, proposalApproval: { status: 'none' }, stageHistory: [{ from: null, to: 'new', at: iso, by: user.id, note: 'Lead created' }], followUps: [], interactions: [], clientId: null, duplicateFlag: false, lastActivityAt: iso, createdAt: iso, updatedAt: iso, createdBy: user.id };
  db.leads.unshift(lead); log('lead.created', 'lead', lead.id, lead.name);
  const assignee = body.assigneeId || (user.role === 'employee' ? user.id : null); if (assignee) assignLead(ctx, lead, assignee, assignee === user.id);
  return lead;
});
route('GET', '/leads/:id', ({ db, user, params, assert }) => { assert('leads', 'view'); return leadDetail(db, user, assertVisible(scopedLeads(db, user), params.id, 'Lead')); });
route('PATCH', '/leads/:id', ({ db, user, params, body, assert, iso, log }) => { assert('leads', 'edit'); const l = assertVisible(scopedLeads(db, user), params.id, 'Lead'); ['name', 'company', 'phone', 'email', 'source', 'notes', 'sourceMeta'].forEach((k) => { if (body[k] !== undefined) l[k] = body[k]; }); touchLead(l, iso); log('lead.updated', 'lead', l.id, l.name); return leadDetail(db, user, l); });
route('DELETE', '/leads/:id', ({ db, user, params, assert, log }) => { assert('leads', 'delete'); const l = assertVisible(scopedLeads(db, user), params.id, 'Lead'); db.leads = db.leads.filter((x) => x.id !== l.id); log('lead.deleted', 'lead', l.id, l.name); return { ok: true }; });
route('POST', '/leads/bulk-delete', ({ db, user, body, assert, log }) => { assert('leads', 'delete'); const ids = new Set(scopedLeads(db, user).filter((l) => body.ids.includes(l.id)).map((l) => l.id)); db.leads = db.leads.filter((l) => !ids.has(l.id)); log('lead.bulk_deleted', 'lead', null, `${ids.size} leads`); return { deleted: ids.size }; });
route('POST', '/leads/bulk-assign', (ctx) => { ctx.assert('leads', 'assign'); const list = scopedLeads(ctx.db, ctx.user).filter((l) => ctx.body.ids.includes(l.id)); list.forEach((l) => assignLead(ctx, l, ctx.body.assigneeId)); return { assigned: list.length }; });
route('POST', '/leads/:id/assign', (ctx) => { ctx.assert('leads', 'assign'); const l = assertVisible(scopedLeads(ctx.db, ctx.user), ctx.params.id, 'Lead'); assignLead(ctx, l, ctx.body.assigneeId); return leadDetail(ctx.db, ctx.user, l); });
route('POST', '/leads/:id/stage', (ctx) => {
  ctx.assert('leads', 'edit'); const l = assertVisible(scopedLeads(ctx.db, ctx.user), ctx.params.id, 'Lead');
  if (ctx.body.stage === 'won' || ctx.body.stage === 'lost') throw new ApiError(422, 'Use the won/lost endpoints for closing a lead');
  changeStage(ctx, l, ctx.body.stage, ctx.body.note); return leadDetail(ctx.db, ctx.user, l);
});
route('POST', '/leads/:id/interactions', ({ db, user, params, body, assert, uid, iso, log }) => { assert('leads', 'edit'); const l = assertVisible(scopedLeads(db, user), params.id, 'Lead'); requireFields(body, ['type', 'summary']); l.interactions.push({ id: uid('int'), type: body.type, summary: body.summary, at: body.at || iso, by: user.id }); touchLead(l, iso); if (l.stage === 'new' && body.type !== 'note') { l.stageHistory.push({ from: 'new', to: 'contacted', at: iso, by: user.id, note: 'Auto: first interaction logged' }); l.stage = 'contacted'; } log('lead.interaction_logged', 'lead', l.id, l.name, { type: body.type }); return leadDetail(db, user, l); });
route('POST', '/leads/:id/follow-ups', ({ db, user, params, body, assert, uid, iso, log }) => { assert('leads', 'edit'); const l = assertVisible(scopedLeads(db, user), params.id, 'Lead'); requireFields(body, ['date']); l.followUps.push({ id: uid('fu'), date: body.date, note: body.note || '', status: 'pending', createdAt: iso }); touchLead(l, iso); log('lead.follow_up_added', 'lead', l.id, l.name); return leadDetail(db, user, l); });
route('PATCH', '/leads/:id/follow-ups/:fid', ({ db, user, params, body, assert, iso, log }) => { assert('leads', 'edit'); const l = assertVisible(scopedLeads(db, user), params.id, 'Lead'); const f = findOr404(l.followUps, params.fid, 'Follow-up'); if (body.status) { f.status = body.status; if (body.status === 'done') f.doneAt = iso; } if (body.date) f.date = body.date; if (body.note !== undefined) f.note = body.note; touchLead(l, iso); log(`lead.follow_up_${f.status}`, 'lead', l.id, l.name); return leadDetail(db, user, l); });
route('POST', '/leads/:id/proposal/request', (ctx) => {
  const { db, user, params, body, iso, notify, log } = ctx; ctx.assert('leads', 'edit'); const l = assertVisible(scopedLeads(db, user), params.id, 'Lead');
  l.proposalApproval = { status: 'pending', note: body.note || '', requestedAt: iso, requestedBy: user.id, reviewedAt: null, reviewedBy: null, comment: '' };
  if (l.stage === 'new' || l.stage === 'contacted') changeStage(ctx, l, 'proposal', 'Proposal prepared'); touchLead(l, iso);
  const mgr = managerOf(db, l.assigneeId || user.id) || managerOf(db, user.id); notify(mgr ? [mgr] : ownersAndManagersOf(db, user, user.id), { type: 'proposal', title: 'Proposal approval requested', body: `${l.name} — ${l.company || ''}`, link: `/leads/${l.id}` });
  log('lead.proposal_requested', 'lead', l.id, l.name); return leadDetail(db, user, l);
});
route('POST', '/leads/:id/proposal/review', ({ db, user, params, body, assert, iso, notify, log }) => {
  assert('leads', 'assign'); if (user.role === 'employee') throw new ApiError(403, 'Only managers can review proposals'); const l = assertVisible(scopedLeads(db, user), params.id, 'Lead');
  if (l.proposalApproval?.status !== 'pending') throw new ApiError(422, 'No pending proposal on this lead');
  l.proposalApproval = { ...l.proposalApproval, status: body.decision === 'approved' ? 'approved' : 'sent_back', comment: body.comment || '', reviewedAt: iso, reviewedBy: user.id }; touchLead(l, iso);
  notify(l.proposalApproval.requestedBy, { type: 'proposal', title: body.decision === 'approved' ? 'Proposal approved' : 'Proposal sent back', body: `${l.name}${body.comment ? `: ${body.comment}` : ''}`, link: `/leads/${l.id}` });
  log(body.decision === 'approved' ? 'lead.proposal_approved' : 'lead.proposal_sent_back', 'lead', l.id, l.name, { comment: body.comment }); return leadDetail(db, user, l);
});
route('POST', '/leads/:id/won', (ctx) => {
  const { db, user, params, body, uid, iso, notify, log } = ctx; ctx.assert('leads', 'edit'); const l = assertVisible(scopedLeads(db, user), params.id, 'Lead');
  let client = db.clients.find((c) => c.id === l.clientId);
  if (!client) { client = { id: uid('c'), companyId: user.companyId, name: l.name, company: l.company, industry: body.industry || '', address: body.address || '', city: body.city || '', lat: null, lng: null, phone: l.phone, email: l.email, ownerUserId: l.assigneeId || user.id, leadId: l.id, status: 'active', notes: '', contacts: [{ id: uid('ct'), name: l.name, role: 'Primary contact', phone: l.phone, email: l.email, primary: true }], interactions: [{ id: uid('int'), type: 'note', summary: `Converted from lead (${l.source})`, at: iso, by: user.id }], createdAt: iso }; db.clients.unshift(client); l.clientId = client.id; log('client.created', 'client', client.id, client.company || client.name); }
  changeStage(ctx, l, 'won', body.note || 'Marked won');
  let project = null;
  if (body.createProject) { project = { id: uid('p'), companyId: user.companyId, name: body.projectName || `${client.company || client.name} – Project`, clientId: client.id, managerId: body.managerId || (user.role === 'manager' ? user.id : managerOf(db, user.id)) || user.id, memberIds: body.memberIds || (l.assigneeId ? [l.assigneeId] : []), status: 'planning', priority: body.priority || 'medium', startDate: iso, deadline: body.deadline || null, progress: 0, description: body.description || `Created from won lead ${l.name}`, createdAt: iso, createdBy: user.id }; db.projects.unshift(project); log('project.created', 'project', project.id, project.name); notify(project.managerId, { type: 'project', title: 'New project created', body: project.name, link: `/projects/${project.id}` }); }
  notify(ownersAndManagersOf(db, user, l.assigneeId || user.id), { type: 'lead', title: 'Lead won 🎉', body: `${l.name} (${l.company || 'no company'}) by ${user.name}`, link: `/leads/${l.id}` }); log('lead.won', 'lead', l.id, l.name);
  return { lead: leadDetail(db, user, l), client, project };
});
route('POST', '/leads/:id/lost', (ctx) => { const { db, user, params, body, log } = ctx; ctx.assert('leads', 'edit'); const l = assertVisible(scopedLeads(db, user), params.id, 'Lead'); requireFields(body, ['reason']); l.lostReason = body.reason; l.revisit = body.revisit ? { flag: true, date: body.revisitDate || null } : { flag: false, date: null }; changeStage(ctx, l, 'lost', body.reason); log('lead.lost', 'lead', l.id, l.name, { reason: body.reason, revisit: !!body.revisit }); return leadDetail(db, user, l); });
route('POST', '/leads/:id/reopen', (ctx) => { ctx.assert('leads', 'edit'); const l = assertVisible(scopedLeads(ctx.db, ctx.user), ctx.params.id, 'Lead'); l.lostReason = null; l.revisit = { flag: false, date: null }; changeStage(ctx, l, 'contacted', 'Reopened for revisit'); return leadDetail(ctx.db, ctx.user, l); });

// ---------- Enquiry intake (website, webhook, test, manual) ----------
export function intakeEnquiry(ctx, { website, payload, source, actorIsSystem = true }) {
  const { db, uid, iso, notify } = ctx; const companyId = website?.companyId || ctx.user?.companyId;
  const actor = actorIsSystem ? { actorId: null, actorName: 'Website (' + (website?.label || 'enquiry') + ')' } : { actorId: ctx.user.id, actorName: ctx.user.name };
  const systemUser = { companyId }; const leads = coll(db, systemUser, 'leads');
  const normalized = { name: payload.name || payload.full_name || 'Website visitor', phone: payload.phone || payload.mobile || '', email: payload.email || '', message: payload.message || payload.requirement || '', pageUrl: payload.pageUrl || payload.page_url || '', campaign: payload.campaign || payload.utm_campaign || '', tags: payload.tags || [] };
  const dup = findDuplicateLead(leads, normalized);
  let lead = dup, status = 'new_lead';
  const logAct = (action, l, meta) => db.activities.unshift({ id: uid('act'), companyId, actorId: actorIsSystem ? null : ctx.user.id, actorName: actorIsSystem ? `Website (${website?.label || 'manual'})` : ctx.user.name, action, entityType: 'lead', entityId: l.id, entityName: l.name, meta, at: iso });
  if (dup) {
    status = 'attached_duplicate'; dup.duplicateFlag = true; dup.interactions.push({ id: uid('int'), type: 'enquiry', summary: `Repeat enquiry via ${website?.label || 'manual entry'}: ${normalized.message}`, at: iso, by: null, meta: { duplicate: true } }); touchLead(dup, iso); logAct('enquiry.duplicate_attached', dup);
  } else {
    lead = { id: uid('l'), companyId, name: normalized.name, company: payload.company || '', phone: normalized.phone, email: normalized.email, source: source === 'manual' ? payload.source || 'website' : 'website', sourceMeta: { websiteId: website?.id || null, campaign: normalized.campaign, pageUrl: normalized.pageUrl }, stage: 'new', assigneeId: null, notes: normalized.message, lostReason: null, revisit: { flag: false, date: null }, proposalApproval: { status: 'none' }, stageHistory: [{ from: null, to: 'new', at: iso, by: null, note: `Created from ${source} enquiry` }], followUps: [], interactions: [{ id: uid('int'), type: 'enquiry', summary: `Website enquiry: ${normalized.message}`, at: iso, by: null }], clientId: null, duplicateFlag: false, lastActivityAt: iso, createdAt: iso, updatedAt: iso, createdBy: actorIsSystem ? null : ctx.user.id };
    db.leads.unshift(lead); logAct('enquiry.received', lead, { websiteId: website?.id });
    const active = coll(db, systemUser, 'users').filter((u) => u.status === 'active').map((u) => u.id);
    const assignment = workspaceConfig(db, companyId).settings.assignment;
    const rr = nextRoundRobinAssignee(assignment, active);
    if (rr.assigneeId) { lead.assigneeId = rr.assigneeId; assignment.cursor = rr.cursor; notify(rr.assigneeId, { type: 'lead', ...actor, title: 'New enquiry auto-assigned to you', body: `${lead.name} via ${website?.label || 'website'}`, link: `/leads/${lead.id}`, self: true }); logAct('lead.auto_assigned', lead, { assigneeId: rr.assigneeId }); }
  }
  const enquiry = { id: uid('e'), companyId, websiteId: website?.id || null, ...normalized, receivedAt: iso, leadId: lead.id, status: source === 'manual' && !dup ? 'manual' : status, duplicateOfLeadId: dup ? dup.id : null, raw: payload };
  db.enquiries.unshift(enquiry);
  db.submissions.unshift({ id: uid('sub'), companyId, websiteId: website?.id || null, receivedAt: iso, status: dup ? 'duplicate' : 'accepted', enquiryId: enquiry.id, leadId: lead.id, payload, source });
  if (website) { website.submissionsCount = (website.submissionsCount || 0) + 1; website.lastSubmissionAt = iso; }
  const recipients = coll(db, systemUser, 'users').filter((u) => ['owner', 'manager'].includes(u.role) && u.status === 'active').map((u) => u.id);
  notify(recipients, { type: 'enquiry', ...actor, title: dup ? 'Duplicate enquiry attached' : lead.assigneeId ? 'New website enquiry (auto-assigned)' : 'New website enquiry', body: `${normalized.name}${website ? ` via ${website.label}` : ''}`, link: dup || lead.assigneeId ? `/leads/${lead.id}` : '/enquiries', self: true });
  return { enquiry, lead, duplicate: !!dup };
}
route('POST', '/public/enquiries', (ctx) => {
  const key = ctx.query.key || ctx.body.websiteKey || ctx.body.key; const website = ctx.db.websites.find((w) => w.secret === key && w.active);
  if (!website) throw new ApiError(401, 'Invalid or inactive website key');
  const { enquiry, duplicate } = intakeEnquiry({ ...ctx, user: null }, { website, payload: ctx.body, source: 'webhook' });
  return { received: true, enquiryId: enquiry.id, duplicate };
}, { public: true, noFail: true });
route('GET', '/enquiries', ({ db, user, query, assert }) => {
  assert('enquiries', 'view'); const leads = Object.fromEntries(scopedLeads(db, user).map((l) => [l.id, l]));
  let list = applyFilters(scopedEnquiries(db, user), query, ['websiteId', 'status', 'campaign']).map((e) => ({ ...e, lead: leads[e.leadId] ? { id: e.leadId, stage: leads[e.leadId].stage, assigneeId: leads[e.leadId].assigneeId, assigneeName: userName(db, leads[e.leadId].assigneeId) } : null, websiteLabel: db.websites.find((w) => w.id === e.websiteId)?.label || 'Manual' }));
  if (query.assigned === 'false') list = list.filter((e) => e.lead && !e.lead.assigneeId && e.status !== 'attached_duplicate' && isLeadActive(leads[e.leadId]));
  if (query.assigned === 'true') list = list.filter((e) => e.lead?.assigneeId);
  return paginate(list, query, { searchKeys: ['name', 'phone', 'email', 'message', 'campaign'], defaultSort: 'receivedAt' });
});
route('POST', '/enquiries', (ctx) => { ctx.assert('enquiries', 'create'); requireFields(ctx.body, ['name']); const website = ctx.body.websiteId ? findOr404(coll(ctx.db, ctx.user, 'websites'), ctx.body.websiteId, 'Website') : null; const { enquiry, lead, duplicate } = intakeEnquiry(ctx, { website, payload: ctx.body, source: 'manual', actorIsSystem: false }); return { enquiry, lead, duplicate }; });
route('GET', '/enquiries/:id', ({ db, user, params, assert }) => { assert('enquiries', 'view'); const e = assertVisible(scopedEnquiries(db, user), params.id, 'Enquiry'); return { ...e, lead: db.leads.find((l) => l.id === e.leadId) || null, website: db.websites.find((w) => w.id === e.websiteId) || null }; });
route('POST', '/enquiries/bulk-assign', (ctx) => { ctx.assert('enquiries', 'assign'); const enq = scopedEnquiries(ctx.db, ctx.user).filter((e) => ctx.body.ids.includes(e.id)); const leadIds = [...new Set(enq.map((e) => e.leadId))]; const leads = scopedLeads(ctx.db, ctx.user).filter((l) => leadIds.includes(l.id)); leads.forEach((l) => assignLead(ctx, l, ctx.body.assigneeId)); return { assigned: leads.length }; });

// ---------- Integrations ----------
const safeSite = ({ secret, ...w }) => ({ ...w, maskedKey: `fos_live_••••••••${w.keyHint}` });
route('GET', '/integrations/websites', ({ db, user, assert }) => { assert('integrations', 'view'); return coll(db, user, 'websites').map(safeSite); });
route('POST', '/integrations/websites', ({ db, user, body, assert, uid, iso, log }) => { assert('integrations', 'create'); requireFields(body, ['label', 'domain']); const secret = `fos_live_${uid('').slice(1)}${Math.random().toString(36).slice(2, 10)}`; const w = { id: uid('w'), companyId: user.companyId, label: body.label, domain: body.domain.replace(/^https?:\/\//, '').replace(/\/$/, ''), allowedDomains: body.allowedDomains?.length ? body.allowedDomains : [body.domain.replace(/^https?:\/\//, '')], secret, keyHint: secret.slice(-4), active: true, createdAt: iso, submissionsCount: 0, lastSubmissionAt: null }; db.websites.push(w); log('integration.website_added', 'website', w.id, w.label); return { website: safeSite(w), secretKey: secret }; });
route('PATCH', '/integrations/websites/:id', ({ db, user, params, body, assert, log }) => { assert('integrations', 'edit'); const w = findOr404(coll(db, user, 'websites'), params.id, 'Website'); ['label', 'domain', 'allowedDomains', 'active'].forEach((k) => { if (body[k] !== undefined) w[k] = body[k]; }); log('integration.website_updated', 'website', w.id, w.label); return safeSite(w); });
route('DELETE', '/integrations/websites/:id', ({ db, user, params, assert, log }) => { assert('integrations', 'delete'); const w = findOr404(coll(db, user, 'websites'), params.id, 'Website'); db.websites = db.websites.filter((x) => x.id !== w.id); log('integration.website_removed', 'website', w.id, w.label); return { ok: true }; });
route('POST', '/integrations/websites/:id/regenerate-key', ({ db, user, params, assert, uid, log }) => { assert('integrations', 'edit'); const w = findOr404(coll(db, user, 'websites'), params.id, 'Website'); w.secret = `fos_live_${uid('').slice(1)}${Math.random().toString(36).slice(2, 10)}`; w.keyHint = w.secret.slice(-4); log('integration.key_regenerated', 'website', w.id, w.label); return { website: safeSite(w), secretKey: w.secret }; });
route('POST', '/integrations/websites/:id/test', (ctx) => { ctx.assert('integrations', 'view'); const w = findOr404(coll(ctx.db, ctx.user, 'websites'), ctx.params.id, 'Website'); const n = Math.floor(Math.random() * 900) + 100; const payload = { name: `Test Visitor ${n}`, phone: `+91 90000${n}00`, email: `test${n}@example.com`, message: 'This is a test enquiry generated from the integrations page.', pageUrl: `https://${w.domain}/contact`, campaign: 'test_submission', tags: ['test'], ...(ctx.body || {}) }; const { enquiry, duplicate } = intakeEnquiry(ctx, { website: w, payload, source: 'test' }); return { received: true, enquiryId: enquiry.id, leadId: enquiry.leadId, duplicate }; });
route('GET', '/integrations/submissions', ({ db, user, query, assert }) => { assert('integrations', 'view'); const sites = Object.fromEntries(coll(db, user, 'websites').map((w) => [w.id, w.label])); return paginate(applyFilters(coll(db, user, 'submissions'), query, ['websiteId', 'status']).map((s) => ({ ...s, websiteLabel: sites[s.websiteId] || 'Manual' })), query, { searchKeys: ['payload.name', 'payload.phone', 'payload.email'], defaultSort: 'receivedAt' }); });

// ---------- Clients ----------
const clientDetail = (db, user, c) => {
  const leads = coll(db, user, 'leads').filter((l) => l.clientId === c.id || (c.leadId && l.id === c.leadId)), projects = coll(db, user, 'projects').filter((p) => p.clientId === c.id), visits = coll(db, user, 'visits').filter((v) => v.clientId === c.id), meetings = coll(db, user, 'meetings').filter((m) => m.clientId === c.id), enquiries = coll(db, user, 'enquiries').filter((e) => leads.some((l) => l.id === e.leadId));
  const timeline = [
    ...c.interactions.map((i) => ({ id: i.id, kind: i.type, title: i.summary, at: i.at, by: i.by })),
    ...leads.flatMap((l) => l.interactions.map((i) => ({ id: i.id, kind: i.type, title: i.summary, detail: `Lead: ${l.name}`, at: i.at, by: i.by }))),
    ...visits.map((v) => ({ id: v.id, kind: 'visit', title: `Visit ${v.status.replace('_', ' ')}: ${v.purpose}`, detail: v.checkOut?.note, at: v.checkOut?.at || v.scheduledAt, by: v.employeeId, link: `/visits/${v.id}` })),
    ...meetings.map((m) => ({ id: m.id, kind: 'meeting', title: `Meeting: ${m.title}`, detail: m.notes, at: m.start, by: m.organizerId, link: `/meetings?open=${m.id}` })),
    ...enquiries.map((e) => ({ id: e.id, kind: 'enquiry', title: 'Website enquiry', detail: e.message, at: e.receivedAt, by: null })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at));
  return { ...c, owner: publicUser(visiblePeople(db, user).find((u) => u.id === c.ownerUserId)), leads, projects, visits, meetings, timeline };
};
route('GET', '/clients', ({ db, user, query, assert }) => { assert('clients', 'view'); const projects = coll(db, user, 'projects'); const res = paginate(applyFilters(scopedClients(db, user), query, ['status', 'ownerUserId', 'industry']), query, { searchKeys: ['name', 'company', 'phone', 'email', 'city'] }); return { ...res, items: res.items.map((c) => ({ ...c, ownerName: userName(db, c.ownerUserId), projectCount: projects.filter((p) => p.clientId === c.id).length })) }; });
route('POST', '/clients', ({ db, user, body, assert, uid, iso, log }) => { assert('clients', 'create'); requireFields(body, ['name']); const c = { id: uid('c'), companyId: user.companyId, name: body.name, company: body.company || '', industry: body.industry || '', address: body.address || '', city: body.city || '', lat: body.lat ?? null, lng: body.lng ?? null, phone: body.phone || '', email: body.email || '', ownerUserId: body.ownerUserId || user.id, leadId: null, status: 'active', notes: body.notes || '', contacts: [{ id: uid('ct'), name: body.name, role: 'Primary contact', phone: body.phone || '', email: body.email || '', primary: true }], interactions: [], createdAt: iso }; db.clients.unshift(c); log('client.created', 'client', c.id, c.company || c.name); return c; });
route('GET', '/clients/:id', ({ db, user, params, assert }) => { assert('clients', 'view'); return clientDetail(db, user, assertVisible(scopedClients(db, user), params.id, 'Client')); });
route('PATCH', '/clients/:id', ({ db, user, params, body, assert, log }) => { assert('clients', 'edit'); const c = assertVisible(scopedClients(db, user), params.id, 'Client'); ['name', 'company', 'industry', 'address', 'city', 'lat', 'lng', 'phone', 'email', 'ownerUserId', 'status', 'notes'].forEach((k) => { if (body[k] !== undefined) c[k] = body[k]; }); log('client.updated', 'client', c.id, c.company || c.name); return clientDetail(db, user, c); });
route('DELETE', '/clients/:id', ({ db, user, params, assert, log }) => { assert('clients', 'delete'); const c = assertVisible(scopedClients(db, user), params.id, 'Client'); db.clients = db.clients.filter((x) => x.id !== c.id); log('client.deleted', 'client', c.id, c.company || c.name); return { ok: true }; });
route('POST', '/clients/bulk-delete', ({ db, user, body, assert, log }) => { assert('clients', 'delete'); const ids = new Set(scopedClients(db, user).filter((c) => body.ids.includes(c.id)).map((c) => c.id)); db.clients = db.clients.filter((c) => !ids.has(c.id)); log('client.bulk_deleted', 'client', null, `${ids.size} clients`); return { deleted: ids.size }; });
route('POST', '/clients/:id/contacts', ({ db, user, params, body, assert, uid }) => { assert('clients', 'edit'); const c = assertVisible(scopedClients(db, user), params.id, 'Client'); requireFields(body, ['name']); if (body.primary) c.contacts.forEach((x) => (x.primary = false)); c.contacts.push({ id: uid('ct'), name: body.name, role: body.role || '', phone: body.phone || '', email: body.email || '', primary: !!body.primary }); return clientDetail(db, user, c); });
route('PATCH', '/clients/:id/contacts/:cid', ({ db, user, params, body, assert }) => { assert('clients', 'edit'); const c = assertVisible(scopedClients(db, user), params.id, 'Client'); const ct = findOr404(c.contacts, params.cid, 'Contact'); if (body.primary) c.contacts.forEach((x) => (x.primary = false)); Object.assign(ct, body); return clientDetail(db, user, c); });
route('DELETE', '/clients/:id/contacts/:cid', ({ db, user, params, assert }) => { assert('clients', 'edit'); const c = assertVisible(scopedClients(db, user), params.id, 'Client'); c.contacts = c.contacts.filter((x) => x.id !== params.cid); return clientDetail(db, user, c); });
route('POST', '/clients/:id/interactions', ({ db, user, params, body, assert, uid, iso, log }) => { assert('clients', 'view'); const c = assertVisible(scopedClients(db, user), params.id, 'Client'); requireFields(body, ['type', 'summary']); c.interactions.push({ id: uid('int'), type: body.type, summary: body.summary, at: body.at || iso, by: user.id }); log('client.interaction_logged', 'client', c.id, c.company || c.name, { type: body.type }); return clientDetail(db, user, c); });

// ---------- Demo ----------
route('POST', '/demo/reset', ({ user }) => { if (user.role !== 'owner') throw new ApiError(403, 'Only the owner can reset demo data'); resetDb(); return { ok: true }; }, { noFail: true });
