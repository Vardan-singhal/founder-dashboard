import { format, formatDistanceToNowStrict, isToday, isTomorrow, isYesterday, parseISO, isValid } from 'date-fns';

export const cn = (...a) => a.flat().filter(Boolean).join(' ');
export const uid = (p = 'id') => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
export const toDate = (d) => (d instanceof Date ? d : typeof d === 'string' ? parseISO(d) : new Date(d));
export const fmtDate = (d, f = 'dd MMM yyyy') => { if (!d) return '—'; const x = toDate(d); return isValid(x) ? format(x, f) : '—'; };
export const fmtDateTime = (d) => fmtDate(d, 'dd MMM yyyy, h:mm a');
export const fmtTime = (d) => fmtDate(d, 'h:mm a');
export const fmtRelative = (d) => { if (!d) return '—'; const x = toDate(d); if (!isValid(x)) return '—'; const s = formatDistanceToNowStrict(x, { addSuffix: true }); return s; };
export const fmtDay = (d) => { const x = toDate(d); if (isToday(x)) return 'Today'; if (isTomorrow(x)) return 'Tomorrow'; if (isYesterday(x)) return 'Yesterday'; return format(x, 'EEE, dd MMM'); };
export const toInputDate = (d) => (d ? format(toDate(d), 'yyyy-MM-dd') : '');
export const toInputDateTime = (d) => (d ? format(toDate(d), "yyyy-MM-dd'T'HH:mm") : '');
export const initials = (name = '') => name.split(' ').filter(Boolean).slice(0, 2).map((s) => s[0].toUpperCase()).join('');
export const labelOf = (list, value) => list.find((x) => x.value === value)?.label ?? (value ? String(value).replace(/_/g, ' ') : '—');
export const colorOf = (list, value) => list.find((x) => x.value === value)?.color ?? 'slate';
export const titleCase = (s = '') => s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
export const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);
export const sum = (arr, f = (x) => x) => arr.reduce((a, b) => a + (Number(f(b)) || 0), 0);
export const groupBy = (arr, f) => arr.reduce((m, x) => { const k = typeof f === 'function' ? f(x) : x[f]; (m[k] ||= []).push(x); return m; }, {});
export const byId = (arr = []) => Object.fromEntries(arr.map((x) => [x.id, x]));
export const truncate = (s = '', n = 80) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
export const fmtMinutes = (m) => { if (m == null) return '—'; const h = Math.floor(m / 60), r = Math.round(m % 60); return h ? `${h}h ${r}m` : `${r}m`; };
export const fmtDistance = (m) => (m == null ? '—' : m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`);
export const avatarColors = ['#3A2F6B', '#E6E0F5', '#C9DAF3', '#FBD3C0', '#7F9FD6', '#F6B79E', '#A9C4EC', '#E8935A'];

export function downloadCSV(filename, rows, columns) {
  if (!rows?.length) return;
  const cols = columns || Object.keys(rows[0]).map((k) => ({ key: k, header: k }));
  const esc = (v) => { const s = v == null ? '' : String(typeof v === 'object' ? JSON.stringify(v) : v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const csv = [cols.map((c) => esc(c.header)).join(','), ...rows.map((r) => cols.map((c) => esc(typeof c.value === 'function' ? c.value(r) : r[c.key])).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`; a.click(); URL.revokeObjectURL(a.href);
}
export async function copyText(text) { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } }
export function debounce(fn, ms = 300) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
export function readFileAsDataUrl(file, maxW = 1024) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => { const img = new Image(); img.onload = () => { const s = Math.min(1, maxW / img.width); const c = document.createElement('canvas'); c.width = img.width * s; c.height = img.height * s; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); resolve(c.toDataURL('image/jpeg', 0.7)); }; img.onerror = reject; img.src = r.result; };
    r.onerror = reject; r.readAsDataURL(file);
  });
}
