'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
/** Minimal data hook: { data, loading, error, refetch, setData }. Guards against out-of-order responses. */
export function useQuery(fetcher, deps = [], { enabled = true, keepPrevious = true } = {}) {
  const [state, setState] = useState({ data: null, loading: enabled, error: null });
  const seq = useRef(0); const fnRef = useRef(fetcher); fnRef.current = fetcher;
  const run = useCallback(async (silent = false) => {
    if (!enabled) { setState((s) => ({ ...s, loading: false })); return; }
    const id = ++seq.current;
    setState((s) => ({ data: keepPrevious ? s.data : null, loading: !silent, error: null }));
    try { const data = await fnRef.current(); if (id === seq.current) setState((previous) => ({ data: silent && JSON.stringify(previous.data) === JSON.stringify(data) ? previous.data : data, loading: false, error: null })); }
    catch (error) { if (id === seq.current) setState((s) => ({ data: s.data, loading: false, error })); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, keepPrevious, ...deps]);
  useEffect(() => { run(); }, [run]);
  useEffect(() => {
    if (!enabled) return;
    const refresh = () => run(true);
    window.addEventListener('founderos:workspace-updated', refresh);
    return () => window.removeEventListener('founderos:workspace-updated', refresh);
  }, [enabled, run]);
  const setData = useCallback((updater) => setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater })), []);
  return { ...state, refetch: run, setData };
}
/** List hook with server-side pagination/search/sort/filters and row selection for DataTable. */
export function useListQuery(fetcher, { pageSize = 20, sort = 'createdAt', order = 'desc', filters = {}, enabled = true } = {}) {
  const [params, setParams] = useState({ page: 1, pageSize, q: '', sort, order, ...filters });
  const [debouncedQ, setDebouncedQ] = useState('');
  useEffect(() => { const t = setTimeout(() => setDebouncedQ(params.q), 300); return () => clearTimeout(t); }, [params.q]);
  const query = useQuery(() => fetcher({ ...params, q: debouncedQ }), [JSON.stringify({ ...params, q: debouncedQ })], { enabled });
  const [selected, setSelected] = useState([]);
  useEffect(() => {
    const visible = new Set(query.data?.items?.map((row) => row.id) || []);
    setSelected((current) => current.filter((id) => visible.has(id)));
  }, [query.data]);
  return {
    ...query, params, selected, setSelected,
    setQ: (q) => setParams((p) => ({ ...p, q, page: 1 })),
    setPage: (page) => setParams((p) => ({ ...p, page })),
    setSort: (field) => setParams((p) => ({ ...p, sort: field, order: p.sort === field && p.order === 'asc' ? 'desc' : 'asc', page: 1 })),
    setFilter: (key, value) => setParams((p) => ({ ...p, [key]: value, page: 1 })),
    setFilters: (obj) => setParams((p) => ({ ...p, ...obj, page: 1 })),
    rows: query.data?.items || [], total: query.data?.total || 0,
  };
}
export function useDebouncedValue(value, ms = 300) { const [v, setV] = useState(value); useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]); return v; }
