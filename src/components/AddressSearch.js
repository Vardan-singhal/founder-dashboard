'use client';
import { useEffect, useState } from 'react';
import { LocateFixed, MapPin, Search } from 'lucide-react';
import { locationsService } from '@/services';
import { useDebouncedValue } from '@/hooks/useQuery';
import { useGeolocation } from '@/hooks/useGeolocation';
import { Button, Field, Input } from './ui';
import { MapView } from './MapView';

/** value: { address, lat, lng, placeName } ; onChange(next). Uses Nominatim (OpenStreetMap) for search + a draggable pin. */
export function AddressSearch({ value, onChange }) {
  const [q, setQ] = useState(''); const dq = useDebouncedValue(q, 450); const [results, setResults] = useState([]); const [busy, setBusy] = useState(false); const [err, setErr] = useState(null);
  const geo = useGeolocation();
  useEffect(() => { let on = true; if (dq.trim().length < 3) { setResults([]); return; } setBusy(true); setErr(null); locationsService.searchAddress(dq).then((r) => on && setResults(r)).catch(() => on && setErr('Address search unavailable right now. Drop the pin on the map or type coordinates.')).finally(() => on && setBusy(false)); return () => { on = false; }; }, [dq]);
  const set = (patch) => onChange({ ...value, ...patch });
  const pick = (r) => { set({ address: r.label, lat: r.lat, lng: r.lng, placeName: r.label.split(',')[0] }); setResults([]); setQ(''); };
  const hasPin = value?.lat != null && value?.lng != null;
  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search address or landmark (OpenStreetMap)" className="fo-input-icon" />
        {(results.length > 0 || busy) && <ul className="absolute z-30 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-800">{busy && <li className="px-3 py-2 text-xs text-slate-500">Searching…</li>}{results.map((r) => <li key={r.id}><button type="button" onClick={() => pick(r)} className="flex w-full items-start gap-2 px-3 py-2 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-700"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" /><span>{r.label}</span></button></li>)}</ul>}
      </div>
      {err && <p className="text-xs text-amber-600">{err}</p>}
      <div className="flex flex-wrap items-center gap-2"><Button size="sm" variant="secondary" icon={LocateFixed} loading={geo.busy} onClick={async () => { try { const p = await geo.getPosition(); const label = await locationsService.reverseGeocode(p.lat, p.lng).catch(() => null); set({ lat: p.lat, lng: p.lng, address: label || value?.address || `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}` }); } catch (e) { setErr(e.message); } }}>Use my location</Button><span className="text-xs text-slate-500">or click / drag the pin on the map</span></div>
      <MapView className="h-56" center={hasPin ? { lat: value.lat, lng: value.lng } : undefined} zoom={hasPin ? 15 : 12} fitKey={`${value?.lat}-${value?.lng}`} draggable={hasPin ? { lat: value.lat, lng: value.lng, onChange: (p) => set(p) } : null} onClick={(p) => set({ lat: p.lat, lng: p.lng, address: value?.address || `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}` })} circles={hasPin ? [{ lat: value.lat, lng: value.lng, radius: 150 }] : []} />
      <Field label="Address" required><Input value={value?.address || ''} onChange={(e) => set({ address: e.target.value })} placeholder="Full address shown to the employee" /></Field>
      <div className="grid grid-cols-2 gap-3"><Field label="Latitude" required><Input type="number" step="any" value={value?.lat ?? ''} onChange={(e) => set({ lat: e.target.value === '' ? null : Number(e.target.value) })} /></Field><Field label="Longitude" required><Input type="number" step="any" value={value?.lng ?? ''} onChange={(e) => set({ lng: e.target.value === '' ? null : Number(e.target.value) })} /></Field></div>
    </div>
  );
}
