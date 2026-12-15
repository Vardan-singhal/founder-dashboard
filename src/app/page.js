'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getToken } from '@/services';
export default function Home() {
  const router = useRouter();
  useEffect(() => { router.replace(getToken() ? '/dashboard' : '/login'); }, [router]);
  return <div className="grid min-h-screen place-items-center text-sm text-slate-500">Loading Founder OS…</div>;
}
