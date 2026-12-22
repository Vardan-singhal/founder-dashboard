import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, Globe, MapPin, Users } from 'lucide-react';
import { APP_NAME, USE_MOCK_DATA } from '@/lib/config';

export default function AuthLayout({ children }) {
  return (
    <div className="fo-auth-page min-h-dvh px-4 py-6 sm:px-8 sm:py-10">
      <div className="mx-auto grid min-h-[calc(100dvh-48px)] max-w-[1440px] auth-shell overflow-hidden rounded-[32px] border border-white/60 bg-white/55 shadow-[0_8px_30px_rgba(80,70,140,0.12)] backdrop-blur-[20px] dark:border-white/14 dark:bg-white/8 lg:grid-cols-[1.05fr_.95fr]">
        <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#3A2F6B] p-10 text-white lg:flex xl:p-14">
          <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#A9C4EC]/20" />
          <div className="absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-[#F6B79E]/20" />
          <div className="relative mb-8">
            <ArkaLogo className="w-52 xl:w-60" />
            <p className="mt-3 text-base font-semibold">{APP_NAME}</p>
          </div>
          <div className="relative max-w-lg">
            <p className="mb-5 text-[11px] font-bold uppercase tracking-[.16em] text-[#FBD3C0]">Your entire service business</p>
            <h1 className="text-[44px] font-bold leading-[1.08] tracking-[-.045em] xl:text-[52px]">A calmer way to run<br />every moving part.</h1>
            <p className="mt-5 max-w-md text-[15px] leading-7 text-white/72">From the first website enquiry to the final field visit, keep your team, work and customers in one clear view.</p>
            <ul className="mt-8 space-y-3 text-sm text-white/80">
              {[
                [Globe, 'Website enquiries flow straight into your pipeline'],
                [Users, 'Managers and employees see exactly what matters'],
                [MapPin, 'GPS-verified visits, even when the signal drops'],
              ].map(([Icon, text]) => <li key={text} className="flex items-center gap-3"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10"><Icon className="h-4 w-4 text-[#FBD3C0]" strokeWidth={1.8} /></span>{text}</li>)}
            </ul>
          </div>
          <div className="relative mt-8 flex items-center justify-between text-xs text-white/55">
            <span>Built for small and medium service teams</span>
            {USE_MOCK_DATA && <Link href="/login" className="inline-flex items-center gap-1.5 font-semibold text-white hover:text-[#FBD3C0]">Explore the demo <ArrowRight className="h-3.5 w-3.5" /></Link>}
          </div>
        </aside>
        <main className="flex min-w-0 items-center justify-center px-4 py-7 sm:px-10 sm:py-10 xl:px-16">
          <div className="w-full max-w-md">
            <div className="mb-6 flex items-center gap-3 lg:hidden">
              <ArkaLogo className="w-32 shrink-0" />
              <p className="min-w-0 text-sm font-bold text-[var(--heading)] dark:text-[var(--slate-600)] sm:text-base">{APP_NAME}</p>
            </div>
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

function ArkaLogo({ className }) {
  return (
    <div className={`max-w-full rounded-2xl bg-white p-3 shadow-sm ${className}`}>
      <Image src="/icons/arka-logo.png" alt="Arka Technovation Private Limited" width={436} height={239} className="block h-auto w-full" unoptimized />
    </div>
  );
}
