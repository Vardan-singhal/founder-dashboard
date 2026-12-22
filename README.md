# Founder OS — Business Management & CRM (frontend)

A production-grade, mobile-first PWA for owners of small and medium service businesses: website enquiry intake, sales pipeline, clients, projects & tasks, meetings/calendar, a sales-team field visit tracker with GPS-verified check-ins (offline-capable), opt-in shift tracking, rule-based Action Centre, reports and role-based permissions.

**Stack:** Next.js (App Router, JavaScript only) · Tailwind CSS v4 · React context (no Redux) · Recharts · @hello-pangea/dnd (Kanban) · date-fns · lucide-react · Leaflet + react-leaflet with OpenStreetMap tiles and Nominatim search · Web manifest + service worker (installable).

> The app ships with a complete **in-browser mock engine** so it runs with realistic demo data today, and switches to the real backend later purely by configuration.

## 1. Setup

Use Node.js 20.19 or later.

```bash
npm install
cp .env.example .env     # defaults to mock mode
npm run dev              # http://localhost:3000
npm run build && npm start
```

Demo accounts (mock mode, password `password123`):

| Role | Email |
|---|---|
| Owner | rohan@nexorainteriors.in |
| Manager (sales) | priya@nexorainteriors.in |
| Manager (delivery) | amit@nexorainteriors.in |
| Employee (sales, active shift) | sneha@nexorainteriors.in |
| Employee (sales) | karan@nexorainteriors.in, arjun@nexorainteriors.in |
| Employee (site/design) | vikram@nexorainteriors.in, neha@nexorainteriors.in |

A **development-only role switcher** ("Dev: view as") sits in the top bar whenever mock mode is on (`NEXT_PUBLIC_ENABLE_ROLE_SWITCHER`), so every role can be exercised without logging out.

### MongoDB and Gmail SMTP

In your local `.env`, fill in `MONGODB_URI` with your MongoDB connection string and set `MONGODB_DB` to the database name. For a standard local MongoDB instance, use `mongodb://127.0.0.1:27017`. For Atlas, use the connection string from Atlas with your database user's credentials. Restart Next.js after changing `.env`. With the app running, `GET /api/health` pings MongoDB and returns HTTP 200 on success or HTTP 503 when the connection is unavailable.

If Node.js fails the SRV lookup for a `mongodb+srv://` connection string, you can set `MONGODB_DNS_SERVERS` to the IP address of a working DNS resolver on your network. Use commas between multiple addresses. The override applies to DNS queries in the CRM's Node.js process. Update the setting if you switch networks and the configured resolver is no longer reachable.

Set `SMTP_USER` to the Gmail sender and put its Gmail app password in `SMTP_APP_PASSWORD`. The example uses `smtp.gmail.com` on port 465 with TLS. Gmail requires 2-Step Verification for app passwords. Keep the connection string and app password in the ignored `.env` file or your deployment's server environment. [Google app password instructions](https://support.google.com/accounts/answer/185833)

```bash
npm run smtp:verify                       # Check SMTP authentication without sending
npm run smtp:test                         # Send a test to SMTP_USER
npm run smtp:test -- recipient@example.com # Send a test to a chosen address
```

The server mailer supports text messages and PDF attachments. The test command reports when the SMTP server accepts the message. Check the receiving mailbox to confirm delivery. The invoice and quotation screens generate PDFs in the browser and use browser-local templates.

After generating an invoice or quotation, choose **Download** or **Share**. Email sends the generated PDF to the selected client's email in live mode and accepts files up to 4 MiB. WhatsApp uses the device's file-sharing menu when available. The web fallback opens WhatsApp with a draft message so you can attach the downloaded PDF manually.

## 2. Folder structure

```
docs/API_CONTRACT.md          ← endpoints, entities, statuses, permission matrix (backend spec)
public/manifest.json, sw.js, offline.html, icons/
src/app/
  layout.js, page.js, globals.css
  (auth)/login, (auth)/register
  (app)/layout.js             ← auth guard + AppShell
  (app)/dashboard, leads, leads/[id], enquiries, clients, clients/[id], projects, projects/[id],
       tasks, meetings, visits, visits/[id], tracking, employees, employees/[id], action-centre,
       reports, notifications, activity, search, settings, settings/integrations, settings/permissions
  api/health                  ← MongoDB connectivity check
src/db/index.ts               ← shared MongoDB client for server code
src/server/mail.mjs           ← server-side SMTP mailer
src/lib/config.js             ← USE_MOCK_DATA, API_BASE_URL and friends
src/lib/constants.js          ← stages, statuses, modules, actions
src/lib/rules.js              ← shared business rules + Action Centre alert builder
src/lib/utils.js
src/services/                 ← THE data access layer: http.js + one module per entity
src/mock/                     ← engine.js (storage/routing/delay/errors), seed.js, handlers.*.js
src/context/                  ← Auth (roles, can()), Theme, Toast, AppState (notifications, offline queue, shift tracking)
src/hooks/                    ← useQuery / useListQuery, useGeolocation
src/components/               ← ui.js kit, DataTable, KanbanBoard, MapView, AddressSearch, layout/AppShell,
                                 leads/, tasks/, projects/, clients/, visits/, employees/, pickers.js
```

## 3. How mock mode works

- `src/services/http.js` is the only transport. When `NEXT_PUBLIC_USE_MOCK_DATA=true` it routes every call to `src/mock` instead of `fetch`. Screens never import mock data.
- The engine behaves like a server: routes are registered by method + path (`route('POST', '/leads/:id/won', handler)`), the bearer token (`mock:<userId>`) identifies the user, data is persisted in `localStorage` (`founderos_db_v1`), lists support `page/pageSize/q/sort/order` + filters, each request waits 200–700 ms, and ~4 % of GET requests fail with a 503 so loading/error/retry states are real. Tune with `NEXT_PUBLIC_MOCK_ERROR_RATE`, `NEXT_PUBLIC_MOCK_MIN_DELAY`, `NEXT_PUBLIC_MOCK_MAX_DELAY`.
- Role scoping, permission checks (403), validation (422), duplicates (409), notifications and the activity log are all enforced inside the mock handlers exactly as specified for the backend, so the UI is tested against realistic behaviour.
- Seed: one Indian service business in Pune (Nexora Interiors & Facility Services) with 1 owner, 2 managers, 5 employees, 44 leads across all stages, 13 website enquiries (5 unassigned, 1 duplicate), 12 clients, 8 projects, 32 tasks, 10 meetings, 16 visits with real coordinates, an active shift with 42 location pings, notifications and activity. All timestamps are relative to first load. **Settings → Data → Reset demo data** re-seeds.
- Offline: when the browser is offline (or the network fails) check-ins/check-outs are queued in `localStorage` and replayed when the connection returns (visible "pending sync" badge in the top bar and on the visit). In mock mode, toggling DevTools → Network → Offline exercises this path.

## 4. Deploying the live CRM

1. Set `MONGODB_URI` and `MONGODB_DB` in the server environment. For Vercel, configure them for each environment where the live CRM runs.
2. Set these frontend variables before building or deploying:

   ```
   NEXT_PUBLIC_USE_MOCK_DATA=false
   NEXT_PUBLIC_API_BASE_URL=/api/v1
   NEXT_PUBLIC_ENABLE_ROLE_SWITCHER=false
   ```

3. Create the owner through `/register`, then add managers and employees from Employees. Demo accounts and records are scoped to browser storage and are separate from live accounts.
4. Check `/api/health`, create a lead, and sign in as the assigned manager from a second browser session to verify persistence and role access.

The built-in API uses an HTTP-only session cookie. An owner can reset a staff password from the employee profile. MongoDB uses the `crm_workspaces`, `crm_sessions`, and `crm_rate_limits` collections. Each workspace is stored as one document with a 14 MiB application limit and revision-checked writes. Larger workspaces or sustained attachment use require a storage model with separate record and file collections.

In live mode, creating staff sends a welcome email through the configured SMTP account. Staff sign in with their email address and a temporary password, set a new password, then sign in again. Temporary passwords expire after 24 hours. Use **Resend invitation** on the staff profile to replace an expired or undelivered invitation. Set the optional server variable `CRM_PUBLIC_URL` if emails should use a specific public hostname.

Owners can create, rename and delete empty departments in **Departments**, and select a department when adding or editing staff. Existing staff without a department are grouped by their reporting manager, with General for unassigned staff. Staff directories and meeting attendee choices are limited to the viewer's department and the owner. Owners can invite staff from any department. Reporting assignments and employee management retain their role-based permissions.

## 5. PWA

Founder OS is installable on supported mobile and desktop browsers. Use **Install app** in the sidebar, or the browser's install/add-to-home-screen option. On iPhone and iPad, add the site to the Home Screen from Safari and open the installed app to enable Web Push.

For live Web Push, configure a stable `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` (a contact mailto URL) in the server environment. Keep the private key server-side and use the same key pair across deployments. Enable the live MongoDB backend, build the app, and open **Notifications → Enable push notifications** while signed in. The test button sends a notification through the browser's push service. Subscriptions are scoped to the signed-in account and session; signing out disables delivery to that session. Browser/OS permissions and network availability govern delivery.

`public/manifest.json` (standalone, icons 192/512/maskable, shortcuts), `public/sw.js` (static asset cache, online navigation with `offline.html` fallback, authenticated pages and API calls never cached), registered in production from `src/components/Providers.js`. The Install app button offers installation when available and otherwise shows browser-specific instructions. Shift tracking and the offline queue work only while the app is open — this is stated on the consent and shift screens.

## 6. Testing checklist per role

**Owner (rohan@…)**
- [ ] Dashboard shows active leads, projects, funnel, unassigned enquiries, agenda, team workload, alerts, activity.
- [ ] Employees: add a manager, add an employee under a manager, deactivate/activate (bulk too), open a profile and see the performance overview.
- [ ] Settings → Integrations: add a website (key shown once), copy snippet/webhook, "Send test enquiry" → appears in Enquiries inbox; submit the live preview twice with the same phone → second one flagged duplicate; regenerate key; submissions log updates.
- [ ] Settings → Automation: enable round-robin for selected employees → new test enquiry is auto-assigned; change radius/interval/retention/stalled days.
- [ ] Settings → Permissions: remove "reports view" from Manager → switch role to Priya → Reports disappears from the sidebar and `/reports` shows "No access".
- [ ] Reports: switch tabs, change date range, export CSVs. Activity: company-wide trail with filters.
- [ ] Shift tracking → Team live view shows everyone; select Sneha → path + visits.
- [ ] Settings → Data → Reset demo data.

**Manager (priya@… sales / amit@… delivery)**
- [ ] Enquiries → Unassigned inbox: assign one from the drawer, bulk-assign several.
- [ ] Leads: Kanban drag New → Contacted; drop into Won → client + project created (toast link); drop into Lost with "revisit later".
- [ ] Lead detail: approve / send back a pending proposal (seeded on two leads), reassign, schedule a meeting and plan a visit from the action buttons.
- [ ] Tasks → "Awaiting my review": confirm delivery or send back with comment; Projects → add a client change request → new CR task appears.
- [ ] Visits: assign a visit with address search + pin; Live map / List / Routes for today; late + outside-radius visits are flagged; Action Centre lists them.
- [ ] Only team data is visible (Priya sees sales team; Amit sees delivery team). Integrations and Permissions are hidden.

**Employee (sneha@… / karan@…)**
- [ ] Dashboard shows my leads, my tasks, visits today and missed follow-ups only.
- [ ] Lead detail: log interaction (New auto-moves to Contacted), add follow-up, mark done, request proposal approval; cannot approve it.
- [ ] Tasks: post an update, mark complete → goes to review (cannot drag to Done).
- [ ] Visits → My day plan: open a planned visit → "On my way" → "I've arrived" (allow location; or use the dev "Simulate" buttons if blocked) → verified/outside-radius result → Check out with note + photo. Go offline (DevTools) and check in → "pending sync" badge → go online → synced toast.
- [ ] Shift tracking: consent screen on first use, Start shift → "Tracking on" pill in the top bar, map shows my own positions ("what my manager sees"), End shift stops it.
- [ ] Sidebar hides Enquiries inbox tab, Employees, Reports, Activity, Integrations, Permissions; global search returns only own records.

**Cross-cutting**
- [ ] Dark mode toggle persists; sidebar collapse persists; mobile bottom nav and drawers work at 375 px wide.
- [ ] Every list: search, filters, sort, pagination, multi-select with bulk delete/assign; loading skeletons, error state with Retry (random 503s), empty states, confirmation dialogs, toasts.
- [ ] Notifications bell count updates after actions; mark read / mark all read.

## 7. Scripts
`npm run dev`, `npm run build`, `npm start`, `npm run lint`, `npm run typecheck`, `npm run smtp:verify`, `npm run smtp:test`.

## 8. Visual system — dusk sky

The interface uses a static powder-blue → lavender → peach background, floating frosted-glass panels, a collapsible icon dock, pill controls, Plus Jakarta Sans, and deep indigo primary actions. Dark mode switches to the dusk gradient with peach primary buttons. All colours are centralised in `src/app/globals.css`; legacy Tailwind palette utilities are remapped to the same tokens so older screens stay consistent.

Accessibility and performance safeguards are built in: indigo/muted text colours were chosen for WCAG AA on glass surfaces, status colour is carried by dots and 14% tints while text remains high-contrast, dense tables/forms use 90% opaque surfaces, and `prefers-reduced-transparency` / `prefers-reduced-motion` provide solid, static fallbacks. Mobile screens disable stacked card blur to keep scrolling smooth while retaining the glass fill.
