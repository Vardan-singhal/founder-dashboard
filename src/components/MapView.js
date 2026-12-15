'use client';
import dynamic from 'next/dynamic';
import { Skeleton } from './ui';
// Leaflet touches `window`, so the real map is loaded client-side only.
export const MapView = dynamic(() => import('./MapViewInner'), { ssr: false, loading: () => <Skeleton className="h-72 w-full rounded-2xl" /> });
