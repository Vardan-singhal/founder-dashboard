'use client';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { User, Lock, Building2, Sliders, Database, RotateCcw, Trash2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { authService, settingsService, setToken } from '@/services';
import { discardVisitQueue } from '@/services/offlineQueue';
import { USE_MOCK_DATA, API_BASE_URL, STORAGE_KEYS } from '@/lib/config';
import { Button, Card, ConfirmDialog, Field, Input, Tabs, Toggle, PageHeader, Badge } from '@/components/ui';
import { UserMultiSelect } from '@/components/pickers';

export default function SettingsPage() { return <Suspense fallback={null}><Settings /></Suspense>; }
function Settings() {
  const { isOwner } = useAuth(); const sp = useSearchParams(); const [tab, setTab] = useState(sp.get('tab') || 'profile');
  const tabs = [{ key: 'profile', label: 'Profile', icon: User }, { key: 'security', label: 'Security', icon: Lock }, isOwner && { key: 'company', label: 'Company', icon: Building2 }, isOwner && { key: 'automation', label: 'Automation & tracking', icon: Sliders }, isOwner && { key: 'data', label: 'Data', icon: Database }].filter(Boolean);
  return <div><PageHeader title="Settings" subtitle="Your profile, security and company configuration." /><Tabs className="mb-5" value={tab} onChange={setTab} tabs={tabs} />
    {tab === 'profile' && <Profile />}{tab === 'security' && <Security />}{tab === 'company' && isOwner && <Company />}{tab === 'automation' && isOwner && <Automation />}{tab === 'data' && isOwner && <DataTab />}
  </div>;
}
function Profile() {
  const { user, setUser, departmentName } = useAuth(); const toast = useToast(); const [f, setF] = useState({ name: user.name, phone: user.phone || '', designation: user.designation || '' }); const [busy, setBusy] = useState(false);
  return <Card title="My profile" className="max-w-2xl"><div className="grid gap-4 sm:grid-cols-2"><Field label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><Field label="Email"><Input value={user.email} disabled /></Field><Field label="Phone"><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field><Field label="Designation"><Input value={f.designation} onChange={(e) => setF({ ...f, designation: e.target.value })} /></Field><Field label="Role"><Input value={user.role} disabled className="capitalize" /></Field><Field label="Department"><Input value={user.role === 'owner' ? 'All departments' : departmentName(user.departmentId)} disabled /></Field></div><Button className="mt-4" loading={busy} onClick={async () => { setBusy(true); try { setUser(await authService.updateProfile(f)); toast.success('Profile updated'); } catch (e) { toast.error(e); } finally { setBusy(false); } }}>Save profile</Button></Card>;
}
function Security() {
  const toast = useToast(); const [f, setF] = useState({ current: '', next: '', confirm: '' }); const [busy, setBusy] = useState(false);
  return <Card title="Change password" className="max-w-md"><div className="space-y-4"><Field label="Current password"><Input type="password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} /></Field><Field label="New password" hint="At least 8 characters"><Input type="password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} /></Field><Field label="Confirm new password"><Input type="password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} /></Field><Button loading={busy} disabled={!f.current || f.next.length < 8 || f.next !== f.confirm} onClick={async () => { setBusy(true); try { await authService.changePassword(f.current, f.next); toast.success('Password changed'); setF({ current: '', next: '', confirm: '' }); } catch (e) { toast.error(e); } finally { setBusy(false); } }}>Update password</Button></div></Card>;
}
function Company() {
  const { company, refresh } = useAuth(); const toast = useToast(); const [f, setF] = useState({ name: company.name, industry: company.industry || '', city: company.city || '', address: company.address || '', phone: company.phone || '', email: company.email || '', website: company.website || '' }); const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return <Card title="Company profile" className="max-w-2xl"><div className="grid gap-4 sm:grid-cols-2"><Field label="Company name" className="sm:col-span-2"><Input value={f.name} onChange={set('name')} /></Field><Field label="Industry"><Input value={f.industry} onChange={set('industry')} /></Field><Field label="City"><Input value={f.city} onChange={set('city')} /></Field><Field label="Address" className="sm:col-span-2"><Input value={f.address} onChange={set('address')} /></Field><Field label="Phone"><Input value={f.phone} onChange={set('phone')} /></Field><Field label="Email"><Input value={f.email} onChange={set('email')} /></Field><Field label="Website" className="sm:col-span-2"><Input value={f.website} onChange={set('website')} /></Field></div><Button className="mt-4" loading={busy} onClick={async () => { setBusy(true); try { await settingsService.updateCompany(f); await refresh(); toast.success('Company updated'); } catch (e) { toast.error(e); } finally { setBusy(false); } }}>Save</Button></Card>;
}
function Automation() {
  const { settings, setSettings } = useAuth(); const toast = useToast(); const [f, setF] = useState(settings); const [busy, setBusy] = useState(false);
  useEffect(() => { setF(settings); }, [settings]);
  const num = (k) => (e) => setF({ ...f, [k]: Number(e.target.value) });
  const save = async () => { setBusy(true); try { const s = await settingsService.update(f); setSettings(s); toast.success('Settings saved'); } catch (e) { toast.error(e); } finally { setBusy(false); } };
  if (!f) return null;
  return <div className="grid gap-6 lg:grid-cols-2">
    <Card title="Website enquiry assignment" subtitle="Manual is the default. Round-robin rotates new enquiries across the chosen sales employees.">
      <Toggle label="Round-robin auto-assignment" description="New website enquiries are assigned automatically in turn" checked={f.assignment?.mode === 'round_robin'} onChange={(v) => setF({ ...f, assignment: { ...f.assignment, mode: v ? 'round_robin' : 'manual' } })} />
      <div className="mt-4"><p className="mb-2 text-sm font-medium">Sales employees in rotation</p><UserMultiSelect value={f.assignment?.userIds || []} onChange={(ids) => setF({ ...f, assignment: { ...f.assignment, userIds: ids } })} roles={['employee', 'manager']} /></div>
    </Card>
    <Card title="Field visits & shift tracking" subtitle="Applies to all employees">
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Check-in verification radius (m)" hint="Default 150 m"><Input type="number" min={25} value={f.visitRadiusM} onChange={num('visitRadiusM')} /></Field><Field label="Tracking interval (minutes)" hint="Default 5 minutes"><Input type="number" min={1} value={f.trackingIntervalMin} onChange={num('trackingIntervalMin')} /></Field><Field label="Location retention (days)" hint="Default 60 days"><Input type="number" min={1} value={f.retentionDays} onChange={num('retentionDays')} /></Field><Field label="Late arrival grace (minutes)"><Input type="number" min={0} value={f.lateArrivalGraceMin} onChange={num('lateArrivalGraceMin')} /></Field><Field label="Auto-mark visit missed after (minutes)"><Input type="number" min={15} value={f.visitMissedAfterMin} onChange={num('visitMissedAfterMin')} /></Field></div>
    </Card>
    <Card title="Action Centre rules">
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Stalled lead after (days without activity)" hint="Default 7"><Input type="number" min={1} value={f.stalledLeadDays} onChange={num('stalledLeadDays')} /></Field><Field label="Upcoming meeting window (minutes)"><Input type="number" min={15} value={f.upcomingMeetingWindowMin} onChange={num('upcomingMeetingWindowMin')} /></Field></div>
    </Card>
    <div className="lg:col-span-2"><Button loading={busy} onClick={save}>Save settings</Button></div>
  </div>;
}
function DataTab() {
  const toast = useToast(); const { refresh } = useAuth(); const [confirm, setConfirm] = useState(false); const [busy, setBusy] = useState(false);
  return <div className="grid gap-6 lg:grid-cols-2">
    <Card title="Environment"><dl className="space-y-2 text-sm"><div className="flex justify-between"><dt className="text-slate-500">Data mode</dt><dd><Badge color={USE_MOCK_DATA ? 'amber' : 'emerald'}>{USE_MOCK_DATA ? 'Mock engine (browser storage)' : 'Live backend'}</Badge></dd></div><div className="flex justify-between"><dt className="text-slate-500">API base URL</dt><dd className="font-mono text-xs">{API_BASE_URL}</dd></div></dl><p className="mt-3 text-xs text-slate-500">Switch by setting NEXT_PUBLIC_USE_MOCK_DATA=false and NEXT_PUBLIC_API_BASE_URL in .env — no screen changes needed.</p></Card>
    {USE_MOCK_DATA && <Card title="Demo data" subtitle="Restore the seeded demo company (leads, clients, projects, visits…)"><Button variant="danger" icon={RotateCcw} onClick={() => setConfirm(true)}>Reset demo data</Button><ConfirmDialog open={confirm} onClose={() => setConfirm(false)} loading={busy} title="Reset demo data?" message="All changes made in this browser will be discarded and the demo dataset re-seeded relative to the current time." confirmLabel="Reset" onConfirm={async () => { setBusy(true); try { await settingsService.resetDemo(); localStorage.removeItem('founderos_offline_queue'); toast.success('Demo data reset'); setConfirm(false); await refresh(); window.location.href = '/dashboard'; } catch (e) { toast.error(e); } finally { setBusy(false); } }} /></Card>}
    <DeleteWorkspace />
  </div>;
}

function DeleteWorkspace() {
  const { company, refresh } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (busy || confirmation !== company.name) return;
    setBusy(true);
    try {
      const result = await settingsService.deleteCompany(confirmation);
      setToken(null);
      try {
        localStorage.removeItem(STORAGE_KEYS.shift);
        if (result.visitIds?.length) discardVisitQueue(result.visitIds);
        const { deleteWorkspaceTemplates } = await import('@/lib/invoices');
        await deleteWorkspaceTemplates(company.id);
      } catch {
        toast.error('The workspace was deleted, but this browser could not clear all local workspace files.');
      }
      toast.success('Workspace deleted');
      await refresh();
      router.replace('/login');
    } catch (error) {
      toast.error(error);
    } finally {
      setBusy(false);
    }
  }

  return <Card title="Delete workspace" subtitle="Permanently delete this workspace, its records, and every account in it.">
    <Button variant="danger" icon={Trash2} onClick={() => { setConfirmation(''); setOpen(true); }}>Delete workspace</Button>
    <ConfirmDialog open={open} onClose={() => { if (!busy) setOpen(false); }} title="Permanently delete this workspace?"
      message="Everyone in this workspace, including you, will lose access. This action cannot be undone."
      confirmLabel="Delete workspace" confirmDisabled={confirmation !== company.name} loading={busy} onConfirm={remove}>
      <div className="mt-4">
        <Field label="Type the workspace name" hint={company.name}>
          <Input aria-label="Type the workspace name" autoComplete="off" disabled={busy} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
        </Field>
      </div>
    </ConfirmDialog>
  </Card>;
}
