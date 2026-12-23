# Founder OS — API Contract (v1)

This document is the single source of truth for the backend. The frontend service layer (`src/services/*`) already calls every endpoint below; the in-browser mock engine (`src/mock/*`) implements the same contract. Build the server to this spec and the app switches over by setting `NEXT_PUBLIC_USE_MOCK_DATA=false` and `NEXT_PUBLIC_API_BASE_URL`.

## 1. Conventions

- Base URL: `{API_BASE_URL}` (e.g. `https://api.example.com/api/v1`). All paths below are relative to it.
- Format: JSON request and response bodies. `Content-Type: application/json`.
- Auth uses an HTTP-only session cookie in the built-in PostgreSQL API. External API implementations can use `Authorization: Bearer <token>`. Login, registration, and website enquiry intake are public routes.
- Success envelope: `{ "data": <payload>, "meta"?: {...} }`. The frontend unwraps `data`.
- Error envelope: `{ "error": { "code": "VALIDATION|UNAUTHENTICATED|FORBIDDEN|NOT_FOUND|DUPLICATE|ERROR", "message": "human readable", "details"?: {...} } }` with HTTP status 400/401/403/404/409/422/500.
- Lists: query params `page` (1-based), `pageSize` (default 20, max 500), `q` (free text), `sort` (field), `order` (`asc|desc`) plus entity filters. Comma separated filter values mean IN. Response: `{ items: [], total, page, pageSize, totalPages }`.
- Timestamps: ISO-8601 UTC strings. IDs: opaque strings.
- Multi-tenancy: every record belongs to one `companyId`. The server derives the company from the token and MUST never return another company's data. Role scoping (section 4) MUST be applied server-side on every list and detail endpoint — the frontend guards are UX only.
- Activity log: every mutating endpoint writes an activity entry (`actorId, action, entityType, entityId, entityName, meta, at`).
- Notifications: created server-side as described per endpoint; channel `in_app` today, `email`/`whatsapp` later with the same payload shape.

## 2. Entities

### Company
`id, name, industry, city, address, phone, email, website, createdAt`

### User
`id, companyId, name, email, phone, role (owner|manager|employee), designation, reportingManagerId (User|null), status (active|inactive), avatarColor, consentAcceptedAt (datetime|null), createdAt`
- Exactly one owner per company. Managers report to the owner; employees report to a manager (or owner). A "sales employee" is any employee that has leads assigned.

### Lead
`id, companyId, name, company, phone, email, source (website|referral|cold_call|social|walk_in|event|other), sourceMeta { websiteId, campaign, pageUrl }, stage (new|contacted|proposal|negotiation|won|lost), assigneeId (User|null = unassigned), notes, lostReason (string|null), revisit { flag: bool, date: date|null }, proposalApproval { status: none|pending|approved|sent_back, note, comment, requestedAt, requestedBy, reviewedAt, reviewedBy }, stageHistory [{ from, to, at, by, note }], followUps [{ id, date, note, status: pending|done|missed, doneAt, createdAt }], interactions [{ id, type: call|email|whatsapp|meeting|note|visit|enquiry, summary, at, by, meta }], clientId (Client|null), duplicateFlag (bool), lastActivityAt, createdAt, updatedAt, createdBy`
- Detail responses add: `assignee, client, visits[], meetings[], enquiries[], timeline[] ({ id, kind, title, detail, at, by, link })`.
- List rows add: `assigneeName, pendingFollowUps`.

### Enquiry (website submission)
`id, companyId, websiteId (Website|null), name, phone, email, message, pageUrl, campaign, tags[], receivedAt, leadId, status (new_lead|attached_duplicate|manual), duplicateOfLeadId, raw (original payload)`
- List rows add: `lead { id, stage, assigneeId, assigneeName }, websiteLabel`.

### Website (integration)
`id, companyId, label, domain, allowedDomains[], keyHint (last 4 chars), maskedKey, active, submissionsCount, lastSubmissionAt, createdAt`
- The secret key is returned ONLY by create and regenerate (`secretKey`). Store a hash server-side.

### Submission log
`id, websiteId, receivedAt, status (accepted|duplicate|rejected), enquiryId, leadId, payload, source (form|webhook|test|manual)`

### Client
`id, companyId, name (primary contact), company, industry, address, city, lat, lng, phone, email, ownerUserId, leadId, status (active|inactive), notes, contacts [{ id, name, role, phone, email, primary }], interactions [{ id, type, summary, at, by }], createdAt`
- Detail adds: `owner, leads[], projects[], visits[], meetings[], timeline[]`. List rows add `ownerName, projectCount`.

### Project
`id, companyId, name, clientId, managerId, memberIds[], status (planning|active|on_hold|review|completed|cancelled), priority (low|medium|high|urgent), startDate, deadline, progress (0–100, computed from tasks when tasks exist), description, createdAt, createdBy`
- Detail adds: `client, manager, members[], tasks[], meetings[], taskCount, doneCount`.

### Task
`id, companyId, projectId (Project|null), title, description, assigneeId, reporterId, reviewerId, deadline, priority, status (todo|in_progress|in_review|done), reviewStatus (none|pending|approved|sent_back), completedAt, isChangeRequest, parentTaskId, meetingId, updates [{ id, type: update|comment|review, text, at, by }], createdAt, createdBy`
- Rows add `assigneeName, projectName`. Only managers/owner can move a task to `done` (via review). Employees submit `in_review`.

### Meeting
`id, companyId, title, leadId, clientId, projectId, start, end, mode (in_person|call|online), location, attendeeIds[], organizerId, reminderMinutes, notes, actionItems [{ id, text, done, taskId }], status (scheduled|completed|cancelled), createdAt`
- Rows add `organizerName, attendees[], leadName, clientName, projectName`.

### Visit
`id, companyId, employeeId, assignedBy, leadId, clientId, purpose, address, placeName, lat, lng, scheduledAt, status (planned|on_the_way|arrived|completed|missed), startedAt, checkIn { at, lat, lng, accuracy, distanceM, verified (bool), offlineQueued }, checkOut { at, note, photoUrl, durationMin }, missedAt, missedReason, syncStatus (synced|pending), createdAt`
- Rows add `employeeName, assignedByName, leadName, clientName, timeOnSiteMin`. Detail adds `radiusM, lead, client`.

### Shift & LocationPing
Shift: `id, companyId, userId, startedAt, endedAt, status (active|ended), pingCount`
Ping: `id, companyId, userId, shiftId, lat, lng, accuracy, at`. Pings are accepted only while a shift is active and deleted after `settings.retentionDays`.

### Notification
`id, companyId, userId, type, title, body, link, read, channel (in_app), createdAt`

### Activity
`id, companyId, actorId (null = system/website), actorName, action (e.g. lead.assigned), entityType, entityId, entityName, meta, at`

### Settings (per company)
`visitRadiusM (150), trackingIntervalMin (5), retentionDays (60), stalledLeadDays (7), lateArrivalGraceMin (15), visitMissedAfterMin (120), upcomingMeetingWindowMin (120), assignment { mode: manual|round_robin, userIds[], cursor }`

### Permissions (per company)
`{ manager: { [module]: { view, create, edit, delete, assign } }, employee: {...} }` — modules: `dashboard, leads, enquiries, clients, invoices, quotations, projects, tasks, meetings, visits, tracking, employees, action_centre, reports, activity, integrations, permissions, settings`. Owner is implicitly all-true.

## 3. Endpoints

### Auth
| Method | Path | Body | Response |
|---|---|---|---|
| POST | /auth/register | `{ companyName, industry?, city?, ownerName, email, phone?, password }` | `{ user, company }` and a session cookie, or a bearer token for external APIs |
| POST | /auth/login | `{ email, password }` | `{ user, company }` and a session cookie, or a bearer token for external APIs |
| POST | /auth/logout | — | `{ ok }` |
| GET | /auth/me | — | `{ user, company }` |
| PATCH | /auth/profile | `{ name?, phone?, designation? }` | `User` |
| POST | /auth/change-password | `{ currentPassword, newPassword }` | `{ ok }` |

### Users
| Method | Path | Notes |
|---|---|---|
| GET | /users | Scoped list. Filters `role, status, reportingManagerId, q`. |
| GET | /users/directory | Owner sees all workspace users. Staff see their own department and the owner. Includes `departmentId` on staff records. |
| POST | /users | `{ name, email, phone?, role (manager|employee), designation?, reportingManagerId?, password? }`. Owner may create managers/employees; manager only employees (auto reportingManagerId = manager). Notifies the new user. |
| POST | /users/:id/resend-invitation | Live API only. Replace and email a pending staff member's temporary password. Returns `{ id, invitationStatus }`. |

Departments are workspace records with `id`, `companyId`, and `name`. Use `GET /departments` to see available departments, and owner-only `POST /departments`, `PATCH /departments/:id`, and `DELETE /departments/:id` to manage them. Staff creation and editing accept `departmentId`. Managers create employees in their own department. Meeting invitations can include the owner and any active member of the creator's department. Owners can invite staff across departments. Meetings accept an optional `departmentId` to restrict attendee choices; owners may choose all departments, and staff meetings default to their own department. The selected department is saved with the meeting.
| GET | /users/:id | User + `manager, reports[], leads[], tasks[], visits[], performance` |
| GET | /users/:id/performance?from&to | `{ tasksTotal, tasksDone, tasksOnTime, tasksDelayed, leadsTotal, leadsWon, leadsLost, conversionRate, visitsPlanned, visitsCompleted, visitsMissed, avgTimeOnSiteMin }` |
| PATCH | /users/:id | `{ name?, phone?, designation?, reportingManagerId?, email?, role? (owner only) }` |
| POST | /users/:id/status | `{ status: active|inactive }` (owner cannot be deactivated) |
| POST | /users/bulk-status | `{ ids[], status }` → `{ updated }` |
| DELETE | /users/:id | Permanently remove an employee or manager account and revoke its sessions. Returns `{ deleted: 1 }`. |
| POST | /users/bulk-delete | `{ ids[] }` → `{ deleted }`. Validate the entire selection before deletion. |

Employee deletion requires the Employees Delete permission. Owners may delete staff accounts. Managers with that permission may delete only their direct-report employees. Protect the owner and the current actor's account. Preserve business records and move open assignments to a remaining manager or the owner. End access to personal tracking and notifications for the removed account.

In the live API, new staff receive a 24-hour temporary password and a sign-in link by email. Creation also returns `invitationStatus` as `accepted` or `failed`, independent of whether the account was saved. A first-login session can call `/auth/me`, change the temporary password, or sign out. Changing the temporary password returns `{ ok: true }`, replaces the temporary session with a new authenticated session, and allows the staff member to continue to the dashboard.

### Leads
| Method | Path | Notes |
|---|---|---|
| GET | /leads | Filters: `stage, assigneeId, source, sourceMeta.websiteId, unassigned=true, active=true, from, to, q, sort, order, page, pageSize` |
| GET | /leads/pipeline | `[{ stage, label, count }]` |
| POST | /leads | `{ name, company?, phone?, email?, source?, notes?, assigneeId?, force? }`. Returns 409 `DUPLICATE` if phone/email exists unless `force=true`. Employees auto-assign to themselves. |
| GET | /leads/:id | Lead detail (see entity) |
| PATCH | /leads/:id | Editable: `name, company, phone, email, source, notes, sourceMeta` |
| DELETE | /leads/:id | |
| POST | /leads/bulk-delete | `{ ids[] }` → `{ deleted }` |
| POST | /leads/bulk-assign | `{ ids[], assigneeId }` → `{ assigned }`; notifies assignee |
| POST | /leads/:id/assign | `{ assigneeId|null }`; notifies assignee; logs `lead.assigned` |
| POST | /leads/:id/stage | `{ stage (new|contacted|proposal|negotiation), note? }` — won/lost use dedicated endpoints; appends stageHistory |
| POST | /leads/:id/interactions | `{ type, summary, at? }`; first non-note interaction on a `new` lead auto-moves it to `contacted` |
| POST | /leads/:id/follow-ups | `{ date, note? }` |
| PATCH | /leads/:id/follow-ups/:fid | `{ status? (done|missed|pending), date?, note? }` |
| POST | /leads/:id/proposal/request | `{ note? }` → proposalApproval pending, stage ≥ proposal; notifies reporting manager |
| POST | /leads/:id/proposal/review | `{ decision: approved|sent_back, comment? }` (manager/owner only); notifies requester |
| POST | /leads/:id/won | `{ note?, createProject?, projectName?, deadline?, managerId?, memberIds? }` → `{ lead, client, project|null }`. Creates Client (if none) with the lead's contact; notifies owner & manager |
| POST | /leads/:id/lost | `{ reason, revisit?: bool, revisitDate? }` |
| POST | /leads/:id/reopen | Lost → contacted |

### Enquiries & public intake
| Method | Path | Notes |
|---|---|---|
| POST | /public/enquiries | **Public.** Auth by `X-Website-Key` header or `?key=`. Body: `{ name|full_name, phone|mobile, email, message|requirement, pageUrl|page_url, campaign|utm_campaign, tags[], ...any }`. Response `{ received: true, enquiryId, duplicate }`. Behaviour: validate key + `Origin`/`Referer` against `allowedDomains`; dedupe by normalised phone (last 10 digits) or lower-cased email → attach as interaction + `duplicateFlag` on the existing lead; else create lead `{ stage: new, source: website, assigneeId: null }`; apply round-robin if enabled; write submission log; notify owner + managers. **Spam protection (backend concern):** per-key and per-IP rate limits, honeypot field (`website` / `_hp` must be empty), optional reCAPTCHA/Turnstile token verification, payload size limit (16 KB), reject keys of inactive websites, strip HTML from text fields. |
| GET | /enquiries | Filters: `websiteId, status, campaign, assigned=false|true, q`. Scoped through lead visibility. |
| GET | /enquiries/:id | Enquiry + `lead, website` |
| POST | /enquiries | Manual entry `{ name, phone?, email?, message?, source?, websiteId?, campaign? }` → `{ enquiry, lead, duplicate }` (same dedupe) |
| POST | /enquiries/bulk-assign | `{ ids[], assigneeId }` → assigns the underlying leads |

### Integrations
| Method | Path | Notes |
|---|---|---|
| GET | /integrations/websites | `[Website]` (masked key) |
| POST | /integrations/websites | `{ label, domain, allowedDomains? }` → `{ website, secretKey }` (secret shown once) |
| PATCH | /integrations/websites/:id | `{ label?, domain?, allowedDomains?, active? }` |
| DELETE | /integrations/websites/:id | |
| POST | /integrations/websites/:id/regenerate-key | → `{ website, secretKey }`; old key invalid immediately |
| POST | /integrations/websites/:id/test | Simulates a submission through the intake pipeline → `{ received, enquiryId, leadId, duplicate }` |
| GET | /integrations/submissions | Filters `websiteId, status`; rows add `websiteLabel` |

### Clients
| Method | Path | Notes |
|---|---|---|
| GET | /clients | Filters `status, ownerUserId, industry, q` |
| POST | /clients | `{ name, company?, industry?, phone?, email?, address?, city?, lat?, lng?, ownerUserId?, notes? }` |
| GET | /clients/:id | Detail with timeline |
| PATCH | /clients/:id | Any profile field incl. `status` |
| DELETE | /clients/:id | |
| POST | /clients/bulk-delete | `{ ids[] }` |
| POST | /clients/:id/contacts | `{ name, role?, phone?, email?, primary? }` |
| PATCH | /clients/:id/contacts/:cid | partial contact |
| DELETE | /clients/:id/contacts/:cid | |
| POST | /clients/:id/interactions | `{ type, summary, at? }` |

### Projects & Tasks
| Method | Path | Notes |
|---|---|---|
| GET | /projects | Filters `status, managerId, clientId, priority, q`; rows add `clientName, managerName, progress, taskCount, doneCount` |
| POST | /projects | `{ name, clientId, managerId?, memberIds?, status?, priority?, startDate?, deadline?, description? }`; notifies manager + members |
| GET | /projects/:id | Detail |
| PATCH | /projects/:id | Any field; status change logged |
| DELETE | /projects/:id | Deletes its tasks |
| POST | /projects/bulk-delete | `{ ids[] }` |
| POST | /projects/:id/change-request | `{ title, description?, assigneeId?, deadline?, priority? }` → Task with `isChangeRequest=true`; reopens completed/review projects to `active` |
| GET | /tasks | Filters `projectId, assigneeId, status, priority, reviewStatus, due=today|overdue, open=true, q` |
| POST | /tasks | `{ title, description?, projectId?, assigneeId?, deadline?, priority?, isChangeRequest?, parentTaskId?, meetingId? }`; notifies assignee |
| GET | /tasks/:id | Task + `project`, `updates[].byName` |
| PATCH | /tasks/:id | `title, description, assigneeId, deadline, priority, projectId, status` |
| DELETE | /tasks/:id | |
| POST | /tasks/bulk-delete | `{ ids[] }` |
| POST | /tasks/bulk-assign | `{ ids[], assigneeId }` |
| POST | /tasks/:id/status | `{ status }`. Employees may not set `done`. `in_review` sets `reviewStatus=pending` and notifies reviewer |
| POST | /tasks/:id/updates | `{ text, type: update|comment }`; first update by assignee moves `todo → in_progress`; notifies the other participants |
| POST | /tasks/:id/complete | `{ note? }` → `in_review` / `pending`; notifies reviewer |
| POST | /tasks/:id/review | `{ decision: approved|sent_back, comment? }` (manager/owner) → `done/approved` or `in_progress/sent_back`; notifies assignee |

### Meetings
| Method | Path | Notes |
|---|---|---|
| GET | /meetings | Filters `from, to, leadId, clientId, projectId, attendeeId, organizerId, status`; sorted by `start asc` |
| POST | /meetings | `{ title, start, end, mode?, location?, leadId?, clientId?, projectId?, attendeeIds?, reminderMinutes?, notes? }`; organizer auto-added; notifies attendees |
| GET | /meetings/:id | |
| PATCH | /meetings/:id | any field; reschedule notifies attendees |
| DELETE | /meetings/:id | |
| POST | /meetings/:id/status | `{ status: completed|cancelled|scheduled, notes? }`; completing a lead meeting logs an interaction on the lead |
| POST | /meetings/:id/action-items | `{ text }` |
| PATCH | /meetings/:id/action-items/:aid | `{ text?, done? }` |
| POST | /meetings/:id/action-items/:aid/convert | `{ assigneeId?, deadline?, priority?, projectId? }` → `{ meeting, task }` |

### Visits (Level 1)
| Method | Path | Notes |
|---|---|---|
| GET | /visits | Filters `date (same day), from, to, employeeId, status, leadId, clientId, q`. Server auto-marks `planned/on_the_way` visits as `missed` once `now > scheduledAt + visitMissedAfterMin` (notifies manager & employee). |
| GET | /visits/live?date | `{ date, visits[], routes: [{ employeeId, employeeName, visits[] (in order), completed }], radiusM }` |
| POST | /visits | `{ employeeId, scheduledAt, lat, lng, address, placeName?, purpose?, leadId?, clientId? }`; notifies employee |
| GET | /visits/:id | Detail |
| PATCH | /visits/:id | Planned visits only for employees; managers any open visit |
| DELETE | /visits/:id | |
| POST | /visits/bulk-delete | `{ ids[] }` |
| POST | /visits/:id/start | → `on_the_way` |
| POST | /visits/:id/check-in | `{ lat, lng, accuracy?, at?, offlineQueued? }` → status `arrived`, `checkIn.distanceM` (haversine) and `verified = distance ≤ settings.visitRadiusM`. Outside radius notifies owner & manager. `at` may be in the past when replayed from the offline queue — the server MUST honour it (bounded to ≤ 24 h). |
| POST | /visits/:id/check-out | `{ note?, photoDataUrl? (JPEG data URL, ≤ 300 KB), at? }` → `completed`, `durationMin`; logs a `visit` interaction on the linked lead/client; notifies assigner/manager |
| POST | /visits/:id/missed | `{ reason? }` |

### Tracking (Level 2, opt-in)
| Method | Path | Notes |
|---|---|---|
| POST | /tracking/consent | Sets `user.consentAcceptedAt` → User |
| GET | /tracking/shift/current | `{ shift|null, lastPing, consentAcceptedAt, intervalMin, retentionDays }` |
| POST | /tracking/shift/start | 422 if no consent → Shift |
| POST | /tracking/shift/end | → Shift |
| POST | /tracking/pings | `{ pings: [{ lat, lng, accuracy?, at? }] }` → `{ recorded, pingCount }`; 422 when no active shift (never record outside a shift) |
| GET | /tracking/team | Manager: direct reports; owner: everyone. `[{ user, shift, lastPing, todayPings, visitsToday }]` |
| GET | /tracking/history?userId&date | `{ user, date, pings[], shifts[], visits[], retentionDays, intervalMin }`. Employees may only query themselves (they see exactly what managers see). |

### Notifications & activity
| Method | Path | Notes |
|---|---|---|
| GET | /notifications | Own only. `unread=true`; response adds `unreadCount` |
| POST | /notifications/read | `{ ids[] }` |
| POST | /notifications/read-all | |
| GET | /activity | Owner: company-wide; manager: team actors; employee: only with `entityType&entityId` of a record they can see. Filters `actorId, entityType, action, from, to, q` |

### Dashboard, Action Centre, Reports, Search
| Method | Path | Response |
|---|---|---|
| GET | /dashboard | `{ role, stats { activeLeads, wonLeads, activeProjects, unassignedEnquiries, openTasks, delayedTasks, todayVisits, completedVisits, todayMeetings, proposalsPending, reviewsPending, missedFollowUps, alerts, clients }, funnel[], agenda { meetings[], visits[], tasks[], followUps[] }, workload[], recentActivity[], alerts[], myLeads[], unassignedPreview[] }` (all scoped to the viewer) |
| GET | /action-centre | `{ items: [{ id, type, severity, title, detail, forUserId, forUserName, alsoFor[], entityType, entityId, link, at }], total, counts {type: n} }`. Types: `delayed_task, missed_follow_up, unassigned_lead, unassigned_enquiry, proposal_approval, work_review, upcoming_meeting, stalled_lead, visit_not_started, late_arrival, outside_radius, missed_visit`. Rules are defined in `src/lib/rules.js` and MUST be ported unchanged. |
| GET | /reports/sales?from&to | `{ byStage, funnel, bySource, byWebsite, byCampaign, ageing, lostReasons, totals, rows }` |
| GET | /reports/team?from&to | `{ members[] (workload + performance), taskCompletion }` |
| GET | /reports/projects?from&to | `{ byStatus, taskCompletion, rows }` |
| GET | /reports/visits?from&to | `{ byDay, totals { planned, completed, missed, verified, outsideRadius, avgTimeOnSiteMin, visitsPerLeadWon }, byEmployee, rows }` |
| GET | /search?q | `{ leads[], clients[], projects[], tasks[], visits[] }` each `[{ id, title, subtitle, link }]`, max 6 per group, scoped |

### Settings
| Method | Path | Notes |
|---|---|---|
| GET | /settings | Settings |
| PATCH | /settings | Owner only; partial |
| GET | /settings/permissions | Matrix |
| PATCH | /settings/permissions | Owner only `{ manager, employee }` |
| GET | /company · PATCH /company | Owner edits |
| DELETE | /company | Owner only. `{ confirmation }` must exactly match the active workspace name. Permanently delete the tenant's records, accounts and settings, revoke all of its sessions, and return `{ ok: true }`. The demo implementation also returns deleted `visitIds` for browser queue cleanup. |
| POST | /demo/reset | Mock only — do not implement in production |

## 4. Role scoping (server MUST enforce)

| Data | Owner | Manager | Employee |
|---|---|---|---|
| Users | all | self + direct reports | self (directory endpoint returns names only) |
| Leads | all | leads assigned to team members, **plus all unassigned leads**, plus leads they created | assigned to self |
| Enquiries | all | via lead visibility (so all unassigned) | via own leads |
| Clients | all | owned by team or linked to visible projects/leads/visits | owned by self or linked to own projects/leads/visits |
| Projects | all | managed by them or with a team member | member or manager |
| Tasks | all | in managed projects, assigned to team, or reported by them | assigned to self |
| Meetings | all | organizer/attendee in team | self is organizer/attendee |
| Visits | all | employee in team or assigned by them | own |
| Tracking | everyone | direct reports | self |
| Activity | company | team actors | own record context |
| Reports | company | team | — |
| Notifications | own | own | own |

## 5. Permission matrix (defaults; owner-editable, owner always full)

| Module | Manager | Employee |
|---|---|---|
| dashboard | view | view |
| leads | view, create, edit, delete, assign | view, create, edit |
| enquiries | view, create, assign | view |
| clients | view, create, edit | view |
| invoices | view, create | — |
| quotations | view, create | — |
| projects | view, create, edit, assign | view |
| tasks | view, create, edit, delete, assign | view, create, edit |
| meetings | all | view, create, edit |
| visits | all | view, edit (check-in/out) |
| tracking | view | view (self) |
| employees | view, create (employees only), edit | — |
| action_centre | view | view |
| reports | view | — |
| activity | view | — |
| integrations | — | — |
| permissions | — | — |
| settings | view (profile) | view (profile) |

Additional hard rules independent of the matrix: only managers/owner review proposals and task completions; only the owner edits company settings, permissions, integrations; employees cannot set task status `done`; the owner cannot be deactivated; assignments are restricted to the assigner's team.

## 6. Business rules (shared)

Implemented in `src/lib/rules.js` — port 1:1: delayed task (`status≠done && deadline<now`), on-time completion (`completedAt ≤ deadline`), missed follow-up (`pending && date<now`), stalled lead (active, assigned, no activity for `stalledLeadDays`), lead age, visit not started (`planned && scheduledAt<now<scheduledAt+visitMissedAfterMin`), auto-missed, late arrival (`checkIn.at > scheduledAt + lateArrivalGraceMin`), outside radius (`distance > visitRadiusM`), time on site, upcoming meeting window, duplicate detection, round-robin cursor, project progress weights (todo 0, in_progress 0.5, in_review 0.9, done 1), performance metrics, and the alert builder/visibility.
