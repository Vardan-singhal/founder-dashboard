import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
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
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Founder OS' },
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
  formatDetection: { telephone: true },
};
export const viewport = { themeColor: '#A9C4EC', width: 'device-width', initialScale: 1, maximumScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={jakarta.variable} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem('founderos_theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}` }} /></head>
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
