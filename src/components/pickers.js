'use client';
import { useEffect, useState } from 'react';
import { leadsService, clientsService, projectsService } from '@/services';
import { useAuth } from '@/context/AuthContext';
import { Select } from './ui';

function useOptions(loader, deps = []) { const [opts, setOpts] = useState([]); useEffect(() => { let on = true; loader().then((o) => on && setOpts(o)).catch(() => on && setOpts([])); return () => { on = false; }; // eslint-disable-next-line react-hooks/exhaustive-deps
}, deps); return opts; }
export function LeadSelect({ value, onChange, activeOnly = true, placeholder = 'Select lead', ...rest }) {
  const opts = useOptions(() => leadsService.list({ pageSize: 300, sort: 'name', order: 'asc', ...(activeOnly ? { active: 'true' } : {}) }).then((r) => r.items.map((l) => ({ value: l.id, label: `${l.name}${l.company ? ` · ${l.company}` : ''}` }))));
  return <Select value={value || ''} onChange={(e) => onChange(e.target.value || null)} options={opts} placeholder={placeholder} {...rest} />;
}
export function ClientSelect({ value, onChange, placeholder = 'Select client', ...rest }) {
  const opts = useOptions(() => clientsService.list({ pageSize: 300, sort: 'company', order: 'asc' }).then((r) => r.items.map((c) => ({ value: c.id, label: `${c.company || c.name}${c.company ? ` · ${c.name}` : ''}` }))));
  return <Select value={value || ''} onChange={(e) => onChange(e.target.value || null)} options={opts} placeholder={placeholder} {...rest} />;
}
export function ProjectSelect({ value, onChange, placeholder = 'Select project', ...rest }) {
  const opts = useOptions(() => projectsService.list({ pageSize: 300, sort: 'name', order: 'asc' }).then((r) => r.items.map((p) => ({ value: p.id, label: p.name }))));
  return <Select value={value || ''} onChange={(e) => onChange(e.target.value || null)} options={opts} placeholder={placeholder} {...rest} />;
}
/** Users the current viewer may assign to (scoped by role). roles: optional filter e.g. ['employee'] */
export function UserSelect({ value, onChange, roles, placeholder = 'Select person', includeSelf = true, ...rest }) {
  const { assignableUsers, user } = useAuth();
  const opts = assignableUsers().filter((u) => (!roles || roles.includes(u.role)) && (includeSelf || u.id !== user.id)).map((u) => ({ value: u.id, label: `${u.name} · ${u.designation || u.role}` }));
  return <Select value={value || ''} onChange={(e) => onChange(e.target.value || null)} options={opts} placeholder={placeholder} {...rest} />;
}
export function UserMultiSelect({ value = [], onChange, roles, meeting = false, departmentId }) {
  const { assignableUsers, meetingAttendees } = useAuth(); const list = (meeting ? meetingAttendees(departmentId) : assignableUsers()).filter((u) => !roles || roles.includes(u.role));
  return <div className="flex flex-wrap gap-2">{list.map((u) => { const on = value.includes(u.id); return <button type="button" key={u.id} aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== u.id) : [...value, u.id])} className={`max-w-full rounded-full border px-3 py-2 text-left text-xs font-medium break-words transition ${on ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]' : 'border-[var(--control-border)] text-[var(--text)] hover:border-indigo-400'}`}>{u.name}{meeting && u.role === 'owner' ? ' (Owner)' : ''}</button>; })}{!list.length && <span className="text-xs text-slate-500">No team members available</span>}</div>;
}
