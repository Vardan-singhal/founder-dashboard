'use client';
import { useEffect, useState } from 'react';
import { ShieldCheck, Save } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { settingsService } from '@/services';
import { MODULES, ACTIONS } from '@/lib/constants';
import { titleCase } from '@/lib/utils';
import { Button, Card, PageHeader, Tabs } from '@/components/ui';
import { RequireModule } from '@/components/layout/AppShell';

export default function PermissionsPage() { return <RequireModule module="permissions"><Permissions /></RequireModule>; }
function Permissions() {
  const { permissions, setPermissions } = useAuth(); const toast = useToast(); const [role, setRole] = useState('manager'); const [m, setM] = useState(permissions); const [busy, setBusy] = useState(false);
  useEffect(() => { setM(permissions); }, [permissions]);
  if (!m) return null;
  const toggle = (mod, act) => setM({ ...m, [role]: { ...m[role], [mod]: { ...m[role][mod], [act]: !m[role][mod]?.[act] } } });
  const setRow = (mod, val) => setM({ ...m, [role]: { ...m[role], [mod]: Object.fromEntries(ACTIONS.map((a) => [a, val])) } });
  const dirty = JSON.stringify(m) !== JSON.stringify(permissions);
  return <div>
    <PageHeader title="Role permissions" subtitle="Choose which modules and actions each role may use. The owner always has full access." actions={<Button icon={Save} loading={busy} disabled={!dirty} onClick={async () => { setBusy(true); try { const r = await settingsService.updatePermissions({ manager: m.manager, employee: m.employee }); setPermissions(r); toast.success('Permissions saved'); } catch (e) { toast.error(e); } finally { setBusy(false); } }}>Save changes</Button>} />
    <Tabs className="mb-4" value={role} onChange={setRole} tabs={[{ key: 'manager', label: 'Manager' }, { key: 'employee', label: 'Employee' }]} />
    <Card dense padded={false}><div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-900/50"><tr><th className="px-4 py-3 text-left">Module</th>{ACTIONS.map((a) => <th key={a} className="px-3 py-3 text-center">{titleCase(a)}</th>)}<th className="px-3 py-3 text-right">Quick</th></tr></thead>
      <tbody className="divide-y divide-slate-100 dark:divide-slate-700">{MODULES.map((mod) => <tr key={mod.key}><td className="px-4 py-2 font-medium">{mod.label}</td>{ACTIONS.map((a) => <td key={a} className="px-3 py-2 text-center"><input type="checkbox" checked={!!m[role]?.[mod.key]?.[a]} onChange={() => toggle(mod.key, a)} className="h-4 w-4 rounded border-slate-300 text-indigo-600" aria-label={`${mod.label} ${a}`} /></td>)}<td className="px-3 py-2 text-right text-xs"><button className="text-indigo-600 hover:underline" onClick={() => setRow(mod.key, true)}>All</button> · <button className="text-slate-500 hover:underline" onClick={() => setRow(mod.key, false)}>None</button></td></tr>)}</tbody></table></div></Card>
    <p className="mt-4 flex items-start gap-2 text-xs text-slate-500"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />Frontend guards only shape the experience. The backend must enforce the same matrix and company data isolation on every endpoint.</p>
  </div>;
}
