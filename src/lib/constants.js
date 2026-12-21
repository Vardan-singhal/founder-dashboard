export const ROLES = [
  { value: 'owner', label: 'Owner' },
  { value: 'manager', label: 'Manager' },
  { value: 'employee', label: 'Employee' },
];
export const LEAD_STAGES = [
  { value: 'new', label: 'New', color: 'slate' },
  { value: 'contacted', label: 'Contacted', color: 'blue' },
  { value: 'proposal', label: 'Proposal', color: 'violet' },
  { value: 'negotiation', label: 'Negotiation', color: 'amber' },
  { value: 'won', label: 'Won', color: 'emerald' },
  { value: 'lost', label: 'Lost', color: 'rose' },
];
export const ACTIVE_STAGES = ['new', 'contacted', 'proposal', 'negotiation'];
export const LEAD_SOURCES = [
  { value: 'website', label: 'Website' }, { value: 'referral', label: 'Referral' }, { value: 'cold_call', label: 'Cold call' },
  { value: 'social', label: 'Social media' }, { value: 'walk_in', label: 'Walk-in' }, { value: 'event', label: 'Event / Expo' }, { value: 'other', label: 'Other' },
];
export const LOST_REASONS = ['Budget too high', 'Chose competitor', 'No response', 'Not the right fit', 'Timing not right', 'Other'];
export const TASK_STATUSES = [
  { value: 'todo', label: 'To do', color: 'slate' }, { value: 'in_progress', label: 'In progress', color: 'blue' },
  { value: 'in_review', label: 'In review', color: 'amber' }, { value: 'done', label: 'Done', color: 'emerald' },
];
export const PRIORITIES = [
  { value: 'low', label: 'Low', color: 'slate' }, { value: 'medium', label: 'Medium', color: 'blue' },
  { value: 'high', label: 'High', color: 'amber' }, { value: 'urgent', label: 'Urgent', color: 'rose' },
];
export const PROJECT_STATUSES = [
  { value: 'planning', label: 'Planning', color: 'slate' }, { value: 'active', label: 'Active', color: 'blue' }, { value: 'on_hold', label: 'On hold', color: 'amber' },
  { value: 'review', label: 'Client review', color: 'violet' }, { value: 'completed', label: 'Completed', color: 'emerald' }, { value: 'cancelled', label: 'Cancelled', color: 'rose' },
];
export const VISIT_STATUSES = [
  { value: 'planned', label: 'Planned', color: 'slate', hex: '#9AA6C4' }, { value: 'on_the_way', label: 'On the way', color: 'blue', hex: '#7F9FD6' },
  { value: 'arrived', label: 'Arrived', color: 'amber', hex: '#D49A3A' }, { value: 'completed', label: 'Completed', color: 'emerald', hex: '#4E9B7E' },
  { value: 'missed', label: 'Missed', color: 'rose', hex: '#C95B5B' },
];
export const MEETING_STATUSES = [
  { value: 'scheduled', label: 'Scheduled', color: 'blue' }, { value: 'completed', label: 'Completed', color: 'emerald' }, { value: 'cancelled', label: 'Cancelled', color: 'rose' },
];
export const MEETING_MODES = [{ value: 'in_person', label: 'In person' }, { value: 'call', label: 'Phone call' }, { value: 'online', label: 'Online' }];
export const INTERACTION_TYPES = [
  { value: 'call', label: 'Call' }, { value: 'email', label: 'Email' }, { value: 'whatsapp', label: 'WhatsApp' }, { value: 'meeting', label: 'Meeting' },
  { value: 'note', label: 'Note' }, { value: 'visit', label: 'Visit' }, { value: 'enquiry', label: 'Website enquiry' },
];
export const USER_STATUSES = [{ value: 'active', label: 'Active', color: 'emerald' }, { value: 'inactive', label: 'Inactive', color: 'slate' }];
export const REVIEW_STATUSES = [
  { value: 'none', label: '—', color: 'slate' }, { value: 'pending', label: 'Awaiting review', color: 'amber' },
  { value: 'approved', label: 'Approved', color: 'emerald' }, { value: 'sent_back', label: 'Sent back', color: 'rose' },
];
export const ENQUIRY_STATUSES = [
  { value: 'new_lead', label: 'New lead', color: 'blue' }, { value: 'attached_duplicate', label: 'Duplicate (attached)', color: 'amber' }, { value: 'manual', label: 'Manual entry', color: 'slate' },
];
// Modules used by the sidebar and the permission matrix. Keep in sync with docs/API_CONTRACT.md.
export const MODULES = [
  { key: 'dashboard', label: 'Dashboard' }, { key: 'leads', label: 'Leads & Sales' }, { key: 'enquiries', label: 'Website enquiries' },
  { key: 'clients', label: 'Clients' }, { key: 'invoices', label: 'Invoices' }, { key: 'quotations', label: 'Quotations' }, { key: 'projects', label: 'Projects' }, { key: 'tasks', label: 'Tasks' }, { key: 'meetings', label: 'Meetings & Calendar' },
  { key: 'visits', label: 'Field visits' }, { key: 'tracking', label: 'Shift tracking' }, { key: 'employees', label: 'Employees' },
  { key: 'action_centre', label: 'Action centre' }, { key: 'reports', label: 'Reports' }, { key: 'activity', label: 'Activity history' },
  { key: 'integrations', label: 'Integrations' }, { key: 'permissions', label: 'Permissions' }, { key: 'settings', label: 'Settings' },
];
export const ACTIONS = ['view', 'create', 'edit', 'delete', 'assign'];
export const ALERT_TYPES = {
  delayed_task: { label: 'Delayed task', color: 'rose' }, missed_follow_up: { label: 'Missed follow-up', color: 'rose' },
  unassigned_lead: { label: 'Unassigned lead', color: 'amber' }, unassigned_enquiry: { label: 'Unassigned enquiry', color: 'amber' },
  proposal_approval: { label: 'Proposal awaiting approval', color: 'violet' }, work_review: { label: 'Work awaiting review', color: 'violet' },
  upcoming_meeting: { label: 'Upcoming meeting', color: 'blue' }, stalled_lead: { label: 'Stalled lead', color: 'amber' },
  visit_not_started: { label: 'Visit not started', color: 'amber' }, late_arrival: { label: 'Late arrival', color: 'amber' },
  outside_radius: { label: 'Check-in outside radius', color: 'rose' }, missed_visit: { label: 'Missed visit', color: 'rose' },
};
export const DEFAULT_SETTINGS = {
  visitRadiusM: 150, trackingIntervalMin: 5, retentionDays: 60, stalledLeadDays: 7, lateArrivalGraceMin: 15, visitMissedAfterMin: 120, upcomingMeetingWindowMin: 120,
  assignment: { mode: 'manual', userIds: [], cursor: 0 },
};
