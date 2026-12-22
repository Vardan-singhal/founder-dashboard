// Shared business rules. Pure functions, no UI, no storage: the backend can port these 1:1.
import { differenceInMinutes, differenceInDays, differenceInCalendarDays, isSameDay } from 'date-fns';
import { ACTIVE_STAGES, DEFAULT_SETTINGS } from './constants';

const d = (x) => (x instanceof Date ? x : new Date(x));
const cfg = (s) => (s && s !== DEFAULT_SETTINGS ? { ...DEFAULT_SETTINGS, ...s } : DEFAULT_SETTINGS);

// ---- Geo ----
export function distanceMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000, toRad = (v) => (v * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
export function isWithinRadius(distanceM, radiusM = DEFAULT_SETTINGS.visitRadiusM) { return distanceM <= radiusM; }
/** Compares device position with the assigned visit location. */
export function evaluateCheckIn(visit, position, radiusM = DEFAULT_SETTINGS.visitRadiusM) {
  if (!position || position.lat == null || visit.lat == null) return { distanceM: null, verified: false, reason: 'no_position' };
  const distanceM = Math.round(distanceMeters(visit.lat, visit.lng, position.lat, position.lng));
  return { distanceM, verified: isWithinRadius(distanceM, radiusM), reason: isWithinRadius(distanceM, radiusM) ? 'within_radius' : 'outside_radius' };
}
export function routeDistanceMeters(points = []) {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += distanceMeters(points[i - 1].lat, points[i - 1].lng, points[i].lat, points[i].lng);
  return Math.round(total);
}

// ---- Tasks ----
export const isTaskOpen = (t) => t.status !== 'done';
export const isTaskDelayed = (t, now = new Date()) => isTaskOpen(t) && !!t.deadline && d(t.deadline) < now;
export const isTaskDueToday = (t, now = new Date()) => isTaskOpen(t) && !!t.deadline && isSameDay(d(t.deadline), now);
export const wasTaskCompletedOnTime = (t) => t.status === 'done' && (!t.deadline || !t.completedAt || d(t.completedAt) <= d(t.deadline));
export const isTaskAwaitingReview = (t) => t.status === 'in_review' && t.reviewStatus === 'pending';
export function computeProjectProgress(tasks = []) {
  if (!tasks.length) return 0;
  const weights = { todo: 0, in_progress: 0.5, in_review: 0.9, done: 1 };
  return Math.round((tasks.reduce((a, t) => a + (weights[t.status] ?? 0), 0) / tasks.length) * 100);
}

// ---- Leads ----
export const isLeadActive = (l) => ACTIVE_STAGES.includes(l.stage);
export const isLeadUnassigned = (l) => isLeadActive(l) && !l.assigneeId;
export const isFollowUpMissed = (f, now = new Date()) => f.status === 'pending' && d(f.date) < now;
export const isFollowUpDueToday = (f, now = new Date()) => f.status === 'pending' && isSameDay(d(f.date), now);
export const isLeadStalled = (l, days, now = new Date()) =>
  isLeadActive(l) && !!l.assigneeId && differenceInDays(now, d(l.lastActivityAt || l.createdAt)) >= (days || DEFAULT_SETTINGS.stalledLeadDays);
export const leadAgeDays = (l, now = new Date()) => differenceInCalendarDays(isLeadActive(l) ? now : d(l.updatedAt || now), d(l.createdAt));
export const isProposalPending = (l) => l.proposalApproval?.status === 'pending';
export const isRevisitDue = (l, now = new Date()) => l.stage === 'lost' && l.revisit?.flag && !!l.revisit.date && d(l.revisit.date) <= now;
export function conversionRate(leads = []) {
  const closed = leads.filter((l) => l.stage === 'won' || l.stage === 'lost').length;
  const won = leads.filter((l) => l.stage === 'won').length;
  return closed ? Math.round((won / closed) * 100) : 0;
}
/** Duplicate detection used by the enquiry intake: same phone (digits only) or same email. */
export function findDuplicateLead(leads, { phone, email }) {
  const p = (phone || '').replace(/\D/g, '').slice(-10), e = (email || '').trim().toLowerCase();
  return leads.find((l) => (p && (l.phone || '').replace(/\D/g, '').slice(-10) === p) || (e && (l.email || '').toLowerCase() === e)) || null;
}
export function nextRoundRobinAssignee(assignment, activeUserIds) {
  const pool = (assignment?.userIds || []).filter((id) => activeUserIds.includes(id));
  if (assignment?.mode !== 'round_robin' || !pool.length) return { assigneeId: null, cursor: assignment?.cursor || 0 };
  const cursor = (assignment.cursor || 0) % pool.length;
  return { assigneeId: pool[cursor], cursor: cursor + 1 };
}

// ---- Visits ----
export const isVisitOpen = (v) => ['planned', 'on_the_way', 'arrived'].includes(v.status);
export const isVisitNotStarted = (v, now = new Date(), s) =>
  v.status === 'planned' && d(v.scheduledAt) < now && differenceInMinutes(now, d(v.scheduledAt)) < cfg(s).visitMissedAfterMin;
export const shouldAutoMarkMissed = (v, now = new Date(), s) =>
  ['planned', 'on_the_way'].includes(v.status) && differenceInMinutes(now, d(v.scheduledAt)) >= cfg(s).visitMissedAfterMin;
export const isLateArrival = (v, s) =>
  !!v.checkIn?.at && differenceInMinutes(d(v.checkIn.at), d(v.scheduledAt)) > cfg(s).lateArrivalGraceMin;
export const isOutsideRadius = (v) => !!v.checkIn && (v.checkIn.withinRadius === false || v.checkIn.withinRadius === undefined && v.checkIn.verified === false);
export const timeOnSiteMinutes = (v) => (v.checkIn?.at && v.checkOut?.at ? Math.max(0, differenceInMinutes(d(v.checkOut.at), d(v.checkIn.at))) : null);

// ---- Meetings ----
export const isMeetingUpcoming = (m, now = new Date(), s) =>
  m.status === 'scheduled' && d(m.start) >= now && differenceInMinutes(d(m.start), now) <= cfg(s).upcomingMeetingWindowMin;

// ---- Performance ----
export function computePerformance(userId, { tasks = [], leads = [], visits = [] }, now = new Date()) {
  const myTasks = tasks.filter((t) => t.assigneeId === userId), done = myTasks.filter((t) => t.status === 'done');
  const myLeads = leads.filter((l) => l.assigneeId === userId), myVisits = visits.filter((v) => v.employeeId === userId);
  const completedVisits = myVisits.filter((v) => v.status === 'completed');
  const onSite = completedVisits.map(timeOnSiteMinutes).filter((x) => x != null);
  return {
    tasksTotal: myTasks.length, tasksDone: done.length, tasksOnTime: done.filter(wasTaskCompletedOnTime).length,
    tasksDelayed: myTasks.filter((t) => isTaskDelayed(t, now)).length + done.filter((t) => !wasTaskCompletedOnTime(t)).length,
    leadsTotal: myLeads.length, leadsWon: myLeads.filter((l) => l.stage === 'won').length, leadsLost: myLeads.filter((l) => l.stage === 'lost').length,
    conversionRate: conversionRate(myLeads), visitsPlanned: myVisits.length, visitsCompleted: completedVisits.length,
    visitsMissed: myVisits.filter((v) => v.status === 'missed').length,
    avgTimeOnSiteMin: onSite.length ? Math.round(onSite.reduce((a, b) => a + b, 0) / onSite.length) : 0,
  };
}

// ---- Smart Action Centre: one rule-based queue, no AI ----
/**
 * Builds alerts from already-scoped data. `forUserId` is the person who should act.
 * `managerOf(userId)` returns the reporting manager id (or null).
 */
export function buildAlerts({ leads = [], tasks = [], visits = [], meetings = [], enquiries = [], users = [] }, settings, now = new Date()) {
  const s = cfg(settings);
  const userById = Object.fromEntries(users.map((u) => [u.id, u]));
  const managerOf = (id) => userById[id]?.reportingManagerId || null;
  const managers = users.filter((u) => u.role === 'manager' && u.status === 'active').map((u) => u.id);
  const alerts = [];
  const push = (a) => alerts.push({ severity: 'medium', ...a, id: `${a.type}:${a.entityType}:${a.entityId}` });

  tasks.forEach((t) => {
    if (isTaskDelayed(t, now)) push({ type: 'delayed_task', severity: 'high', title: t.title, detail: `Due ${d(t.deadline).toLocaleDateString('en-IN')}`, forUserId: t.assigneeId, alsoFor: [managerOf(t.assigneeId)], entityType: 'task', entityId: t.id, link: `/tasks?open=${t.id}`, at: t.deadline });
    if (isTaskAwaitingReview(t)) push({ type: 'work_review', title: t.title, detail: `Completed by ${userById[t.assigneeId]?.name || 'employee'}`, forUserId: t.reviewerId || managerOf(t.assigneeId) || t.reporterId, entityType: 'task', entityId: t.id, link: `/tasks?open=${t.id}`, at: t.completedAt });
  });
  leads.forEach((l) => {
    (l.followUps || []).forEach((f) => { if (isFollowUpMissed(f, now)) push({ type: 'missed_follow_up', severity: 'high', title: l.name, detail: f.note || 'Follow-up overdue', forUserId: l.assigneeId, alsoFor: [managerOf(l.assigneeId)], entityType: 'lead', entityId: l.id, link: `/leads/${l.id}`, at: f.date }); });
    if (isLeadUnassigned(l)) push({ type: l.source === 'website' ? 'unassigned_enquiry' : 'unassigned_lead', title: l.name, detail: l.company || l.source, forUserId: null, alsoFor: managers, entityType: 'lead', entityId: l.id, link: l.source === 'website' ? '/enquiries' : `/leads/${l.id}`, at: l.createdAt });
    if (isProposalPending(l)) push({ type: 'proposal_approval', title: l.name, detail: l.proposalApproval.note || 'Proposal approval requested', forUserId: managerOf(l.assigneeId), entityType: 'lead', entityId: l.id, link: `/leads/${l.id}`, at: l.proposalApproval.requestedAt });
    if (isLeadStalled(l, s.stalledLeadDays, now)) push({ type: 'stalled_lead', title: l.name, detail: `No activity for ${differenceInDays(now, d(l.lastActivityAt || l.createdAt))} days`, forUserId: l.assigneeId, alsoFor: [managerOf(l.assigneeId)], entityType: 'lead', entityId: l.id, link: `/leads/${l.id}`, at: l.lastActivityAt });
  });
  visits.forEach((v) => {
    const base = { entityType: 'visit', entityId: v.id, link: `/visits/${v.id}`, at: v.scheduledAt, title: v.purpose || 'Visit', detail: `${userById[v.employeeId]?.name || 'Employee'} · ${v.address || ''}` };
    if (isVisitNotStarted(v, now, s)) push({ ...base, type: 'visit_not_started', forUserId: v.employeeId, alsoFor: [managerOf(v.employeeId)] });
    if (v.status === 'missed' || shouldAutoMarkMissed(v, now, s)) push({ ...base, type: 'missed_visit', severity: 'high', forUserId: managerOf(v.employeeId) || v.assignedBy, alsoFor: [v.employeeId] });
    if (isLateArrival(v, s)) push({ ...base, type: 'late_arrival', forUserId: managerOf(v.employeeId) || v.assignedBy, alsoFor: [v.employeeId], at: v.checkIn.at });
    if (isOutsideRadius(v)) push({ ...base, type: 'outside_radius', severity: 'high', detail: `${base.detail} · ${v.checkIn.distanceM} m away`, forUserId: managerOf(v.employeeId) || v.assignedBy, alsoFor: [v.employeeId], at: v.checkIn.at });
  });
  meetings.forEach((m) => { if (isMeetingUpcoming(m, now, s)) push({ type: 'upcoming_meeting', severity: 'low', title: m.title, detail: `Starts ${d(m.start).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`, forUserId: m.organizerId, alsoFor: m.attendeeIds, entityType: 'meeting', entityId: m.id, link: `/meetings?open=${m.id}`, at: m.start }); });
  enquiries.forEach((e) => { if (e.status === 'attached_duplicate' && !e.acknowledged) { /* informational only; shown on the lead */ } });
  const order = { high: 0, medium: 1, low: 2 };
  return alerts.sort((a, b) => order[a.severity] - order[b.severity] || new Date(a.at || 0) - new Date(b.at || 0));
}
/** Keeps only alerts relevant to the viewer: owner sees all, others see alerts addressed to them. */
export function alertsForViewer(alerts, viewer) {
  if (viewer.role === 'owner') return alerts;
  return alerts.filter((a) => a.forUserId === viewer.id || (a.alsoFor || []).includes(viewer.id));
}
