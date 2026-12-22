import { USE_MOCK_DATA } from '@/lib/config';
import { api } from './http';
// Shift tracking + geocoding. Nominatim is called directly today; the backend may proxy it later (same method signatures).
const NOMINATIM = 'https://nominatim.openstreetmap.org';
export async function locationProof(kind, body = {}, visitId) {
  if (USE_MOCK_DATA) return body;
  const { challenge } = await api.post('/location/challenge', { kind, visitId });
  return { ...body, challenge, reportId: body.reportId || crypto.randomUUID() };
}

export const locationsService = {
  acceptConsent: () => api.post('/tracking/consent', { version: 1 }),
  currentShift: () => api.get('/tracking/shift/current'),
  startShift: async (proof) => api.post('/tracking/shift/start', await locationProof('office-in', proof)),
  endShift: async () => api.post('/tracking/shift/end', await locationProof('shift-out')),
  sendPings: async (pings) => api.post('/tracking/pings', await locationProof('ping', { pings })),
  team: () => api.get('/tracking/team'),
  history: (userId, date) => api.get('/tracking/history', { userId, date }),
  searchAddress: async (q) => {
    if (!q || q.trim().length < 3) return [];
    const res = await fetch(`${NOMINATIM}/search?format=jsonv2&addressdetails=0&limit=6&countrycodes=in&q=${encodeURIComponent(q)}`, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error('Address search unavailable');
    return (await res.json()).map((r) => ({ id: r.place_id, label: r.display_name, lat: Number(r.lat), lng: Number(r.lon) }));
  },
  reverseGeocode: async (lat, lng) => {
    const res = await fetch(`${NOMINATIM}/reverse?format=jsonv2&lat=${lat}&lon=${lng}`, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null; const j = await res.json(); return j.display_name || null;
  },
};
