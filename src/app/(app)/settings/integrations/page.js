'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Plus, Copy, KeyRound, Send, Trash2, Globe, Code2, Webhook, Check, RefreshCw } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { useListQuery, useQuery } from '@/hooks/useQuery';
import { integrationsService, enquiriesService } from '@/services';
import { API_BASE_URL, USE_MOCK_DATA } from '@/lib/config';
import { copyText, fmtDateTime, fmtRelative } from '@/lib/utils';
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorState, Field, Input, Modal, PageHeader, SkeletonList, Tabs, Textarea, Toggle } from '@/components/ui';
import { DataTable } from '@/components/DataTable';
import { RequireModule } from '@/components/layout/AppShell';

export default function IntegrationsPage() { return <RequireModule module="integrations"><Integrations /></RequireModule>; }
const webhookUrl = () => `${typeof window !== 'undefined' && API_BASE_URL.startsWith('/') ? window.location.origin : ''}${API_BASE_URL}/public/enquiries`;
const snippetFor = (key) => `<!-- Founder OS enquiry form -->
<form id="fos-form" style="max-width:420px;font-family:system-ui">
  <input name="name" placeholder="Your name" required style="display:block;width:100%;margin:6px 0;padding:10px">
  <input name="phone" placeholder="Phone" required style="display:block;width:100%;margin:6px 0;padding:10px">
  <input name="email" type="email" placeholder="Email" style="display:block;width:100%;margin:6px 0;padding:10px">
  <textarea name="message" placeholder="Tell us about your requirement" style="display:block;width:100%;margin:6px 0;padding:10px"></textarea>
  <button type="submit" style="padding:10px 16px;background:#3A2F6B;color:#FFFFFF;border:0;border-radius:999px">Send enquiry</button>
  <p id="fos-status"></p>
</form>
<script>
document.getElementById('fos-form').addEventListener('submit', async function (e) {
  e.preventDefault();
  var data = Object.fromEntries(new FormData(e.target).entries());
  data.pageUrl = location.href; data.campaign = new URLSearchParams(location.search).get('utm_campaign') || '';
  var res = await fetch('${webhookUrl()}', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Website-Key': '${key}' }, body: JSON.stringify(data) });
  document.getElementById('fos-status').textContent = res.ok ? 'Thanks! We will call you shortly.' : 'Something went wrong, please call us.';
  if (res.ok) e.target.reset();
});
</script>`;

function Integrations() {
  const toast = useToast(); const { can } = useAuth();
  const sites = useQuery(() => integrationsService.websites(), []);
  const [sel, setSel] = useState(null); const [modal, setModal] = useState(null); const [secret, setSecret] = useState(null); const [tab, setTab] = useState('snippet');
  useEffect(() => { if (sites.data?.length && !sites.data.some((w) => w.id === sel)) setSel(sites.data[0].id); }, [sites.data, sel]);
  const site = sites.data?.find((w) => w.id === sel);
  const subs = useListQuery((p) => integrationsService.submissions(p), { sort: 'receivedAt', pageSize: 10, filters: { websiteId: '' } });
  useEffect(() => { subs.setFilter('websiteId', sel || ''); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel]);
  const copy = async (t) => { (await copyText(t)) ? toast.success('Copied') : toast.error('Copy failed'); };
  const sendTest = async () => { try { const r = await integrationsService.sendTest(site.id); toast.success(r.duplicate ? 'Test enquiry attached to an existing lead (duplicate)' : 'Test enquiry received → new lead in the inbox', { action: { label: 'Open inbox', onClick: () => (window.location.href = '/enquiries') } }); subs.refetch(true); sites.refetch(true); } catch (e) { toast.error(e); } };
  return <div>
    <PageHeader title="Website integrations" subtitle="Connect your websites and form tools. Every submission becomes a lead and lands in the Unassigned enquiries inbox." actions={<Button icon={Plus} onClick={() => setModal('create')}>Add website</Button>} />
    {sites.error && !sites.data ? <ErrorState error={sites.error} onRetry={sites.refetch} /> : sites.loading && !sites.data ? <SkeletonList /> : !sites.data.length ? <EmptyState icon={Globe} title="No websites connected" description="Add your first website to get a private key, webhook address and embeddable form." action={<Button icon={Plus} onClick={() => setModal('create')}>Add website</Button>} /> : (
      <div className="grid gap-6 lg:grid-cols-3">
        <Card dense padded={false} title="Websites"><ul className="divide-y divide-slate-100 dark:divide-slate-700">{sites.data.map((w) => <li key={w.id}><button onClick={() => setSel(w.id)} className={`flex w-full items-center gap-3 px-4 py-3 text-left ${sel === w.id ? 'bg-indigo-50 dark:bg-indigo-950/40' : ''}`}><Globe className="h-5 w-5 text-indigo-500" /><div className="min-w-0 flex-1"><p className="text-sm font-medium">{w.label}</p><p className="truncate text-xs text-slate-500">{w.domain} · {w.submissionsCount} submissions</p></div>{!w.active && <Badge color="rose">off</Badge>}</button></li>)}</ul></Card>
        {site && <div className="space-y-6 lg:col-span-2">
          <Card title={site.label} subtitle={site.domain} actions={<><Button size="sm" variant="secondary" icon={Send} onClick={sendTest}>Send test enquiry</Button><Button size="sm" variant="ghost" icon={Trash2} className="text-rose-600" onClick={() => setModal('delete')} /></>}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Website key (private)" hint="Shown once when created or regenerated"><div className="flex gap-2"><Input value={site.maskedKey} readOnly className="font-mono" /><Button variant="secondary" icon={KeyRound} onClick={() => setModal('regen')}>Regenerate</Button></div></Field>
              <Field label="Webhook address" hint="POST JSON with header X-Website-Key"><div className="flex gap-2"><Input value={webhookUrl()} readOnly className="font-mono text-xs" /><Button variant="secondary" icon={Copy} onClick={() => copy(webhookUrl())} /></div></Field>
              <Field label="Allowed domains" hint="Comma separated. Requests from other origins are rejected by the backend." className="sm:col-span-2"><div className="flex gap-2"><Input defaultValue={site.allowedDomains.join(', ')} key={site.id} onBlur={async (e) => { const allowedDomains = e.target.value.split(',').map((s) => s.trim()).filter(Boolean); if (allowedDomains.join() !== site.allowedDomains.join()) { try { await integrationsService.updateWebsite(site.id, { allowedDomains }); toast.success('Allowed domains saved'); sites.refetch(true); } catch (err) { toast.error(err); } } }} /></div></Field>
              <Toggle label="Accept submissions" description="Turn off to pause this website without deleting it" checked={site.active} onChange={async (v) => { try { await integrationsService.updateWebsite(site.id, { active: v }); sites.refetch(true); } catch (e) { toast.error(e); } }} />
              <p className="text-xs text-slate-500 sm:col-span-2">Last submission: {site.lastSubmissionAt ? fmtRelative(site.lastSubmissionAt) : 'never'} · Spam protection (rate limiting, honeypot, origin checks) is enforced by the backend — see API_CONTRACT.md.</p>
            </div>
          </Card>
          <Card dense padded={false}>
            <Tabs className="px-4" value={tab} onChange={setTab} tabs={[{ key: 'snippet', label: 'Embed form', icon: Code2 }, { key: 'preview', label: 'Live preview' }, { key: 'webhook', label: 'Webhook & tools', icon: Webhook }, { key: 'log', label: 'Submissions log' }]} />
            <div className="p-4 sm:p-5">
              {tab === 'snippet' && <div className="space-y-3"><p className="text-sm text-slate-600 dark:text-slate-300">Paste this into any HTML page. Replace the masked key with your real key (the full key is shown when you create or regenerate it).</p><div className="relative"><pre className="max-h-80 overflow-auto rounded-xl bg-slate-900 p-4 text-[11px] leading-relaxed text-slate-100">{snippetFor(secret?.id === site.id ? secret.key : 'YOUR_WEBSITE_KEY')}</pre><Button size="sm" variant="secondary" icon={Copy} className="absolute right-3 top-3" onClick={() => copy(snippetFor(secret?.id === site.id ? secret.key : 'YOUR_WEBSITE_KEY'))}>Copy</Button></div></div>}
              {tab === 'preview' && <PreviewForm site={site} secret={secret?.id === site.id ? secret.key : null} onSent={() => { subs.refetch(true); sites.refetch(true); }} />}
              {tab === 'webhook' && <Instructions url={webhookUrl()} />}
              {tab === 'log' && <DataTable columns={[{ key: 'receivedAt', header: 'Received', render: (s) => <span className="text-xs">{fmtDateTime(s.receivedAt)}</span> }, { key: 'payload', header: 'Submitter', mobile: 'title', render: (s) => <div><p className="text-sm font-medium">{s.payload?.name || s.payload?.full_name || '—'}</p><p className="text-xs text-slate-500">{s.payload?.phone || s.payload?.email}</p></div> }, { key: 'source', header: 'Via' }, { key: 'status', header: 'Result', render: (s) => <Badge color={s.status === 'duplicate' ? 'amber' : s.status === 'accepted' ? 'emerald' : 'rose'}>{s.status}</Badge> }, { key: 'leadId', header: 'Lead', render: (s) => (s.leadId ? <Link href={`/leads/${s.leadId}`} className="text-xs text-indigo-600 hover:underline">Open</Link> : '—') }]} rows={subs.rows} loading={subs.loading} error={subs.error} onRetry={subs.refetch} page={subs.params.page} pageSize={subs.params.pageSize} total={subs.total} totalPages={subs.data?.totalPages} onPageChange={subs.setPage} emptyTitle="No submissions yet" emptyDescription="Use “Send test enquiry” to simulate one." />}
            </div>
          </Card>
        </div>}
      </div>
    )}
    <WebsiteModal open={modal === 'create'} onClose={() => setModal(null)} onCreated={(r) => { setSecret({ id: r.website.id, key: r.secretKey }); setModal('secret'); sites.refetch(true); setSel(r.website.id); }} />
    <Modal open={modal === 'secret'} onClose={() => setModal(null)} title="Your website key" description="Copy it now — for security it is shown only once." size="sm" footer={<Button onClick={() => setModal(null)}>Done</Button>}><div className="flex gap-2"><Input readOnly value={secret?.key || ''} className="font-mono" /><Button variant="secondary" icon={Copy} onClick={() => copy(secret?.key)} /></div></Modal>
    <ConfirmDialog open={modal === 'regen'} onClose={() => setModal(null)} title="Regenerate key?" message="The current key stops working immediately. Update your website snippet and webhook tools with the new key." confirmLabel="Regenerate" onConfirm={async () => { try { const r = await integrationsService.regenerateKey(site.id); setSecret({ id: site.id, key: r.secretKey }); setModal('secret'); sites.refetch(true); } catch (e) { toast.error(e); } }} />
    <ConfirmDialog open={modal === 'delete'} onClose={() => setModal(null)} title="Remove website?" message="Submissions from this site will be rejected. Existing leads are kept." confirmLabel="Remove" onConfirm={async () => { try { await integrationsService.removeWebsite(site.id); toast.success('Website removed'); setModal(null); setSel(null); sites.refetch(true); } catch (e) { toast.error(e); } }} />
  </div>;
}
function WebsiteModal({ open, onClose, onCreated }) {
  const toast = useToast(); const [f, setF] = useState({ label: '', domain: '', allowed: '' }); const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setF({ label: '', domain: '', allowed: '' }); }, [open]);
  return <Modal open={open} onClose={onClose} title="Add website" size="sm" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!f.label.trim() || !f.domain.trim()} onClick={async () => { setBusy(true); try { const r = await integrationsService.createWebsite({ label: f.label, domain: f.domain, allowedDomains: f.allowed.split(',').map((s) => s.trim()).filter(Boolean) }); toast.success('Website added'); onCreated(r); } catch (e) { toast.error(e); } finally { setBusy(false); } }}>Create & show key</Button></>}><div className="space-y-3"><Field label="Label" required><Input value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} placeholder="e.g. Main website" /></Field><Field label="Domain" required><Input value={f.domain} onChange={(e) => setF({ ...f, domain: e.target.value })} placeholder="www.yourcompany.in" /></Field><Field label="Additional allowed domains" hint="Comma separated (optional)"><Input value={f.allowed} onChange={(e) => setF({ ...f, allowed: e.target.value })} /></Field></div></Modal>;
}
function PreviewForm({ site, secret, onSent }) {
  const toast = useToast(); const [f, setF] = useState({ name: '', phone: '', email: '', message: '' }); const [busy, setBusy] = useState(false); const [done, setDone] = useState(null);
  const submit = async (e) => { e.preventDefault(); setBusy(true); try { if (!secret && !USE_MOCK_DATA) throw new Error('Create or regenerate the key to test the live form.'); const r = secret ? await enquiriesService.submitPublic(secret, { ...f, pageUrl: `https://${site.domain}/preview`, campaign: 'preview' }) : await integrationsService.sendTest(site.id, { ...f, pageUrl: `https://${site.domain}/preview`, campaign: 'preview' }); setDone(r); setF({ name: '', phone: '', email: '', message: '' }); onSent?.(); toast.success(r.duplicate ? 'Attached to existing lead (duplicate)' : 'Enquiry received → lead created'); } catch (err) { toast.error(err); } finally { setBusy(false); } };
  return <div className="grid gap-6 md:grid-cols-2"><form onSubmit={submit} className="space-y-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-700"><p className="text-sm font-semibold">This is how the embedded form looks and behaves</p><Input required placeholder="Your name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /><Input required placeholder="Phone" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /><Input type="email" placeholder="Email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /><Textarea placeholder="Tell us about your requirement" value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /><Button type="submit" loading={busy}>Send enquiry</Button></form><div className="text-sm text-slate-600 dark:text-slate-300"><p>Submitting the preview posts to the same public intake endpoint your website will use{USE_MOCK_DATA ? ' (handled by the mock engine here)' : ''}. Check the <Link href="/enquiries" className="text-indigo-600 hover:underline">Unassigned enquiries</Link> inbox afterwards.</p>{done && <p className="mt-3 flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"><Check className="h-4 w-4" /> Received (enquiry {done.enquiryId}){done.duplicate ? ' — flagged as duplicate and attached to the existing lead.' : ' — new lead created.'}</p>}<p className="mt-3 text-xs text-slate-500">Tip: submit the same phone number twice to see duplicate handling.</p></div></div>;
}
function Instructions({ url }) {
  const [t, setT] = useState('html');
  const body = { html: `POST ${url}\nHeaders: Content-Type: application/json, X-Website-Key: <your key>\nBody (JSON): { "name", "phone", "email", "message", "pageUrl", "campaign", "tags": [] }\nAny extra fields are stored as the raw submission.`, wordpress: `WPForms / Contact Form 7 / Gravity Forms / Elementor:\n1. Install a "Webhooks" add-on for your form plugin.\n2. Request URL: ${url}\n3. Method: POST · Format: JSON\n4. Headers: X-Website-Key = <your key>\n5. Map fields: name, phone, email, message. Add pageUrl = {page_url} and campaign = {utm_campaign} if available.`, typeform: `Typeform: Connect → Webhooks → Add webhook → URL ${url}?key=<your key>.\nGoogle Forms: use Apps Script onFormSubmit to POST JSON to ${url} with header X-Website-Key, or connect via Zapier/Make "Webhooks → POST".\nField names other than name/phone/email/message are accepted; the backend maps common aliases (full_name, mobile, requirement).`, meta: `Meta (Facebook/Instagram) Lead Ads:\nUse Zapier/Make/Pabbly: Trigger "New Lead" → Action "Webhooks POST" → URL ${url} · Header X-Website-Key: <your key> → map full_name→name, phone_number→phone, email→email, and set campaign to the ad campaign name.` };
  return <div><Tabs className="mb-3" value={t} onChange={setT} tabs={[{ key: 'html', label: 'Custom HTML / any site' }, { key: 'wordpress', label: 'WordPress forms' }, { key: 'typeform', label: 'Typeform / Google Forms' }, { key: 'meta', label: 'Meta lead ads' }]} /><pre className="whitespace-pre-wrap rounded-xl bg-slate-900 p-4 text-xs leading-relaxed text-slate-100">{body[t]}</pre><p className="mt-3 text-xs text-slate-500">Duplicate handling: if the phone or email already exists, the submission is attached to the existing lead as a new interaction and flagged instead of creating a duplicate. Round-robin auto-assignment can be enabled in Settings → Automation.</p></div>;
}
