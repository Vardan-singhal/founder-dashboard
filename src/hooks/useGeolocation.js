'use client';
import { useCallback, useState } from 'react';
/** Reads the device's real browser position once. Returns { getPosition, position, error, busy }. */
export function useGeolocation() {
  const [state, setState] = useState({ position: null, error: null, busy: false });
  const getPosition = useCallback(() => new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) { const e = new Error('Geolocation is not supported on this device'); setState({ position: null, error: e.message, busy: false }); return reject(e); }
    setState((s) => ({ ...s, busy: true, error: null }));
    navigator.geolocation.getCurrentPosition(
      (pos) => { const p = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy) }; setState({ position: p, error: null, busy: false }); resolve(p); },
      (err) => { const msg = err.code === 1 ? 'Location permission denied. Allow location access in your browser settings.' : err.code === 2 ? 'Position unavailable. Move to an open area and retry.' : 'Location request timed out. Retry.'; setState({ position: null, error: msg, busy: false }); reject(new Error(msg)); },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  }), []);
  return { ...state, getPosition };
}
