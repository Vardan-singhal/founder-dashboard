import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import './mobile.css';
import { Providers } from '@/components/Providers';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

export const metadata = {
  title: { default: 'Founder OS', template: '%s · Founder OS' },
  description: 'Business management & CRM for small and medium service businesses: leads, enquiries, clients, projects, tasks, meetings and field visit tracking.',
  manifest: '/manifest.json',
  applicationName: 'Founder OS',
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'Founder OS' },
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
  formatDetection: { telephone: true },
};
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={jakarta.variable} suppressHydrationWarning>
      <head><meta name="theme-color" content="#A9C4EC" suppressHydrationWarning /><script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem('founderos_theme');var d=t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);document.querySelectorAll('meta[name=theme-color]').forEach(m=>m.setAttribute('content',d?'#1B2040':'#A9C4EC'))}catch(e){}` }} /></head>
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
