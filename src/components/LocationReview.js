'use client';

import { useEffect, useState } from 'react';
import { api } from '@/services';
import { useQuery } from '@/hooks/useQuery';
import { MapView } from '@/components/MapView';
import { Button, Card, Field, Input, Select } from '@/components/ui';
import { VerificationBadge } from './LocationCheckIn';

export function LocationReview() {
  const [employeeId, setEmployeeId] = useState('');
  const [status, setStatus] = useState('');
  const [before, setBefore] = useState('');
  const [open, setOpen] = useState('');
  const [decision, setDecision] = useState('acknowledged');
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const list = useQuery(() => api.get('/location/audit', { employeeId, status, before }), [employeeId, status, before]);
  const { records = [], members = [] } = list.data || {};
  const refresh = list.refetch;
  useEffect(() => {
    const timer = setInterval(() => { if (document.visibilityState === 'visible') refresh(true); }, 15000);
    return () => clearInterval(timer);
  }, [refresh]);
  const points = records.filter((record) => record.position);

  async function run(task) {
    setBusy(true);
    setMessage('');
    try { await task(); } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  return <div className="space-y-4">
    <Card title="Location verification review">
      <div className="grid gap-3 sm:grid-cols-2">
        <Select aria-label="Filter by team member" placeholder="All team members" value={employeeId} onChange={(event) => { setEmployeeId(event.target.value); setBefore(''); }} options={members.map(({ id, name }) => ({ value: id, label: name }))} />
        <Select aria-label="Filter by verification status" placeholder="All statuses" value={status} onChange={(event) => { setStatus(event.target.value); setBefore(''); }} options={['verified', 'suspicious', 'unverified', 'rejected'].map((value) => ({ value, label: value }))} />
      </div>
      {list.error && <p role="alert" className="mt-3">{list.error.message}</p>}
      {message && <p role="status" className="mt-3">{message}</p>}
      {members.some((member) => member.id === employeeId && member.role === 'employee') && <div className="mt-3 flex flex-wrap items-end gap-2">
        <Field label="Device reset reason"><Input aria-label="Device reset reason" value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} /></Field>
        <Button variant="secondary" disabled={!reason.trim()} loading={busy} onClick={() => run(async () => {
          await api.post('/location/device/reset', { employeeId, reason }); setReason(''); setMessage('Android device reset.'); list.refetch(true);
        })}>Reset Android device</Button>
      </div>}
    </Card>
    {points.length > 0 && <MapView className="h-72" fitKey={points[0]._id} markers={points.map((record) => ({
      id: record._id, lat: record.position.lat, lng: record.position.lng, color: record.status === 'verified' ? '#287954' : '#a55026',
      popup: <span>{record.kind} · {record.status}</span>,
    }))} />}
    <Card>
      {!list.loading && records.length === 0 && <p>No location records match.</p>}
      <ul className="divide-y divide-[var(--divider)]">{records.map((record) => <li key={record._id} className="space-y-2 py-3">
        <div className="flex flex-wrap items-center gap-2 font-semibold">{members.find((member) => member.id === record.employeeId)?.name || 'Former staff'} · {record.kind || record.type}{record.status && <VerificationBadge verification={record} />}{!!record.flags?.length && <span className="text-xs text-[var(--muted)]">Flagged for review</span>}</div>
        <p className="text-xs text-[var(--muted)]">{new Date(record.at).toLocaleString()} · {(record.reasons || []).join(', ')}</p>
        {record.review && <p className="text-xs">Review decision: {record.review.decision} · {record.review.reasons[0]}</p>}
        <div className="flex flex-wrap gap-2">
          {record.type === 'report' && <Button size="sm" variant="secondary" onClick={() => { setOpen(open === record._id ? '' : record._id); setReason(''); }}>Review</Button>}
        </div>
        {open === record._id && <div className="space-y-2">
          <Select aria-label="Review decision" value={decision} onChange={(event) => setDecision(event.target.value)} options={['acknowledged', 'verified', 'suspicious', 'unverified', 'rejected'].map((value) => ({ value, label: value }))} />
          <Input aria-label="Review reason" placeholder="Review reason" value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} />
          <Button size="sm" disabled={!reason.trim()} loading={busy} onClick={() => run(async () => {
            await api.post('/location/audit/' + encodeURIComponent(record._id) + '/review', { decision, reason }); setOpen(''); setReason(''); list.refetch(true);
          })}>Save review</Button>
        </div>}
      </li>)}</ul>
      {records.length === 100 && <Button variant="secondary" onClick={() => setBefore(records.at(-1).at)}>Older records</Button>}
    </Card>
  </div>;
}
