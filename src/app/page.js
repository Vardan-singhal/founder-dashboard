'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
export default function Home() {
  const router = useRouter();
  const { user, loading } = useAuth();
  useEffect(() => { if (!loading) router.replace(user ? '/dashboard' : '/login'); }, [loading, user, router]);
  return <div className="grid min-h-screen place-items-center text-sm text-slate-500">Loading Founder OS…</div>;
}
