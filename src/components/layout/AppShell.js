'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard, Zap, Users, Globe, Building2, FolderKanban, CheckSquare, CalendarDays,
  MapPin, Radar, UserCog, BarChart3, History, Settings, Plug, ShieldCheck, Bell, Sun, Moon,
  LogOut, WifiOff, CloudUpload, X, Download, MoreHorizontal,
  UserCircle, Search, PanelLeftClose, PanelLeftOpen, ArrowUpRight, ReceiptText, ClipboardList,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useAppState } from '@/context/AppStateContext';
import { searchService } from '@/services';
import { ENABLE_ROLE_SWITCHER, STORAGE_KEYS, APP_NAME } from '@/lib/config';
import { cn, fmtRelative } from '@/lib/utils';
import { Avatar, Badge, Button, Dropdown, EmptyState, IconButton } from '@/components/ui';
import { useDebouncedValue } from '@/hooks/useQuery';

export const NAV = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, module: 'dashboard' },
  { href: '/action-centre', label: 'Action centre', icon: Zap, module: 'action_centre' },
  { href: '/leads', label: 'Leads & sales', icon: Users, module: 'leads' },
  { href: '/enquiries', label: 'Website enquiries', icon: Globe, module: 'enquiries' },
  { href: '/clients', label: 'Clients', icon: Building2, module: 'clients' },
  { href: '/projects', label: 'Projects', icon: FolderKanban, module: 'projects' },
  { href: '/tasks', label: 'Tasks', icon: CheckSquare, module: 'tasks' },
  { href: '/meetings', label: 'Meetings', icon: CalendarDays, module: 'meetings' },
  { href: '/visits', label: 'Field visits', icon: MapPin, module: 'visits' },
  { href: '/tracking', label: 'Shift tracking', icon: Radar, module: 'tracking' },
  { href: '/employees', label: 'Employees', icon: UserCog, module: 'employees' },
  { href: '/reports', label: 'Reports', icon: BarChart3, module: 'reports' },
  { href: '/activity', label: 'Activity', icon: History, module: 'activity' },
  { href: '/invoices', label: 'Invoices', icon: ReceiptText, module: 'invoices' },
  { href: '/quotations', label: 'Quotations', icon: ClipboardList, module: 'quotations' },
  { href: '/settings', label: 'Settings', icon: Settings, module: 'settings', group: 'Admin' },
  { href: '/settings/integrations', label: 'Integrations', icon: Plug, module: 'integrations', group: 'Admin' },
  { href: '/settings/permissions', label: 'Permissions', icon: ShieldCheck, module: 'permissions', group: 'Admin' },
  { href: '/departments', label: 'Departments', icon: Building2, module: 'departments' },
];

export function RequireModule({ module, action = 'view', children }) {
  const { can } = useAuth();
  if (!can(module, action)) return <EmptyState icon={ShieldCheck} title="This area is not available" description="Your role does not have permission to view this module. The owner can update access in Permissions." action={<Link href="/dashboard"><Button variant="secondary">Back to dashboard</Button></Link>} />;
  return children;
}

function isActive(pathname, href) {
  if (href === '/settings') return pathname === '/settings';
  return pathname === href || pathname.startsWith(`${href}/`);
}

function DockLink({ item, active, collapsed, onNavigate, showTooltip = true }) {
  return (
    <Link href={item.href} onClick={onNavigate} title={collapsed ? item.label : undefined} aria-label={item.label} className={cn('fo-dock-item', active && 'is-active')}>
      <item.icon className="h-5 w-5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
      {!collapsed && <span className="truncate">{item.label}</span>}
      {collapsed && showTooltip && <span className="fo-dock-tooltip">{item.label}</span>}
    </Link>
  );
}

function DockContent({ collapsed, setCollapsed, onNavigate, mobile = false }) {
  const pathname = usePathname();
  const { can, company, directory, user, switchUser } = useAuth();
  const { theme, toggle } = useTheme();
  const items = NAV.filter((n) => can(n.module, 'view')).map((n) => user?.role === 'owner' && n.module === 'tracking' ? { ...n, label: 'Team locations' } : n);
  const main = items.filter((n) => !n.group);
  const admin = items.filter((n) => n.group);
  const labels = !collapsed || mobile;

  return (
    <div className="flex h-full flex-col">
      <div className={cn('flex items-center gap-3 px-3 py-4', labels ? 'justify-start' : 'justify-center')}>
        <Link href="/dashboard" onClick={onNavigate} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--primary)] text-xl font-bold text-[var(--on-primary)] shadow-sm" aria-label="Founder OS dashboard">F</Link>
        {labels && <div className="min-w-0"><p className="truncate text-sm font-bold text-[var(--heading)] dark:text-[var(--slate-600)]">{APP_NAME}</p><p className="truncate text-[10px] text-[var(--muted)]">{company?.name}</p></div>}
        {mobile && <IconButton icon={X} label="Close navigation" size="sm" className="ml-auto" onClick={onNavigate} />}
      </div>
      <nav className="scrollbar-thin min-h-0 flex-1 space-y-1 overflow-y-auto px-2.5 py-2" aria-label="Primary navigation">
        {main.map((item) => <DockLink key={item.href} item={item} active={isActive(pathname, item.href)} collapsed={!labels} onNavigate={onNavigate} showTooltip={!mobile} />)}
        {admin.length > 0 && <div className="my-3 border-t border-[var(--divider)]" />}
        {admin.map((item) => <DockLink key={item.href} item={item} active={isActive(pathname, item.href)} collapsed={!labels} onNavigate={onNavigate} showTooltip={!mobile} />)}
      </nav>
      <div className="space-y-1 border-t border-[var(--divider)] p-2.5">
        {mobile && ENABLE_ROLE_SWITCHER && <label className="block px-3 pb-2"><span className="fo-topbar-label">Preview role</span><select value={user?.id || ''} onChange={(e) => switchUser(e.target.value)} className="mt-1 h-9 w-full rounded-[12px] border border-[var(--control-border)] bg-[var(--input)] px-2 text-xs font-semibold text-[var(--text)] outline-none">{[...directory].filter((u) => u.status === 'active').map((u) => <option key={u.id} value={u.id}>{u.name} · {u.role}</option>)}</select></label>}
        <InstallButton collapsed={!labels} />
        <button type="button" onClick={toggle} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} title={labels ? undefined : `Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} className={cn('fo-dock-item w-full', !labels && 'justify-center px-0')}>
          {theme === 'dark' ? <Sun className="h-5 w-5 shrink-0" strokeWidth={1.8} /> : <Moon className="h-5 w-5 shrink-0" strokeWidth={1.8} />}
          {labels && <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>}
          {!labels && <span className="fo-dock-tooltip">{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>}
        </button>
        {!mobile && <button type="button" onClick={() => setCollapsed(!collapsed)} className={cn('fo-dock-item w-full', !labels && 'justify-center px-0')} title={labels ? 'Collapse navigation' : 'Expand navigation'}>
          {collapsed ? <PanelLeftOpen className="h-5 w-5 shrink-0" strokeWidth={1.8} /> : <PanelLeftClose className="h-5 w-5 shrink-0" strokeWidth={1.8} />}
          {labels && <span>Collapse</span>}
          {!labels && <span className="fo-dock-tooltip">Expand navigation</span>}
        </button>}
      </div>
    </div>
  );
}

function Sidebar({ collapsed, setCollapsed, mobileOpen, setMobileOpen }) {
  return (
    <>
      <aside className={cn('fo-dock fixed bottom-5 left-5 top-5 z-50 hidden transition-[width] duration-200 lg:block', collapsed ? 'w-[72px]' : 'w-[232px]')}>
        <DockContent collapsed={collapsed} setCollapsed={setCollapsed} onNavigate={() => {}} />
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-[80] lg:hidden">
          <div className="fo-scrim absolute inset-0" onClick={() => setMobileOpen(false)} />
          <aside className="fo-dock fo-mobile-sidebar absolute w-[280px]"><DockContent collapsed={false} setCollapsed={setCollapsed} onNavigate={() => setMobileOpen(false)} mobile /></aside>
        </div>
      )}
    </>
  );
}

function InstallButton({ collapsed }) {
  const [prompt, setPrompt] = useState(null);
  const [installed, setInstalled] = useState(false);
  const [instructions, setInstructions] = useState(false);
  useEffect(() => {
    const h = () => {
      setPrompt(window.founderInstallPrompt || null);
      setInstalled(matchMedia('(display-mode: standalone)').matches || navigator.standalone === true);
    };
    h();
    window.addEventListener('founderos:install-available', h);
    return () => window.removeEventListener('founderos:install-available', h);
  }, []);
  if (installed) return null;
  return (
    <div>
    <button type="button" onClick={async () => {
      if (!prompt) { setInstructions((value) => !value); return; }
      await prompt.prompt();
      await prompt.userChoice;
      window.founderInstallPrompt = null;
      window.dispatchEvent(new Event('founderos:install-available'));
    }} className={cn('fo-dock-item w-full text-[var(--link)]', collapsed && 'justify-center px-0')} title="Install app">
      <Download className="h-5 w-5 shrink-0" strokeWidth={1.8} />{!collapsed && <span>Install app</span>}{collapsed && <span className="fo-dock-tooltip">Install app</span>}
    </button>
    {instructions && <p className="px-3 py-2 text-xs text-[var(--muted)]">Use your browser menu to install or add Founder OS to your home screen. On iPhone or iPad, use Safari’s Share menu and Add to Home Screen.</p>}
    </div>
  );
}

function GlobalSearch({ onNavigate, mobile = false }) {
  const [q, setQ] = useState('');
  const dq = useDebouncedValue(q, 300);
  const [res, setRes] = useState(null);
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const ref = useRef(null);

  useEffect(() => {
    let on = true;
    if (dq.trim().length < 2) { setRes(null); return; }
    searchService.search(dq).then((r) => on && setRes(r)).catch(() => on && setRes(null));
    return () => { on = false; };
  }, [dq]);
  useEffect(() => {
    const h = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const groups = res ? Object.entries(res).filter(([, v]) => v.length) : [];
  const go = (href) => { setOpen(false); setQ(''); onNavigate?.(); router.push(href); };

  return (
    <div ref={ref} className={cn('fo-topbar-segment fo-global-search relative min-w-0 flex-1', mobile && 'w-full')}>
      <label className="fo-topbar-label" htmlFor="global-search">Search workspace</label>
      <div className="relative mt-0.5">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[var(--muted)]" strokeWidth={1.8} />
        <input id="global-search" value={q} onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onKeyDown={(e) => { if (e.key === 'Enter' && q.trim()) go(`/search?q=${encodeURIComponent(q.trim())}`); }} aria-label="Search workspace" placeholder="Search workspace" autoComplete="off" className="h-9 w-full rounded-full bg-transparent pl-10 pr-3 text-[13px] font-medium text-[var(--text)] outline-none placeholder:text-[var(--muted)] focus:bg-[var(--hover)]" />
      </div>
      {open && q.trim().length >= 2 && (
        <div className="fo-dropdown absolute left-0 right-0 top-[calc(100%+14px)] z-[70] max-h-[420px] overflow-y-auto p-2 sm:min-w-[520px]">
          {!res ? <p className="px-3 py-4 text-xs text-[var(--muted)]">Searching your workspace…</p> : !groups.length ? <p className="px-3 py-4 text-xs text-[var(--muted)]">No matches. Press Enter for full search.</p> : groups.map(([k, items]) => (
            <div key={k} className="mb-2 last:mb-0">
              <p className="fo-eyebrow px-3 py-1.5 text-[9px]">{k}</p>
              {items.map((it) => <button key={it.id} onClick={() => go(it.link)} className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-[var(--hover)]"><span className="min-w-0"><span className="block truncate text-[13px] font-semibold text-[var(--heading)] dark:text-[var(--slate-600)]">{it.title}</span><span className="block truncate text-[11px] text-[var(--muted)]">{it.subtitle}</span></span><ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--accent)]" /></button>)}
            </div>
          ))}
          <button onClick={() => go(`/search?q=${encodeURIComponent(q.trim())}`)} className="mt-1 w-full rounded-xl border-t border-[var(--divider)] px-3 py-2.5 text-left text-xs font-bold text-[var(--link)]">See all results for “{q}”</button>
        </div>
      )}
    </div>
  );
}

function QuickView() {
  const router = useRouter();
  const pathname = usePathname();
  const value = pathname.startsWith('/visits') ? 'day' : pathname.startsWith('/tasks') ? 'tasks' : pathname.startsWith('/action-centre') ? 'actions' : 'dashboard';
  return (
    <label className="fo-topbar-segment hidden w-[164px] shrink-0 xl:block">
      <span className="fo-topbar-label">Quick view</span>
      <select value={value} onChange={(e) => router.push({ day: '/visits', tasks: '/tasks?due=today', actions: '/action-centre', dashboard: '/dashboard' }[e.target.value])} className="mt-1 h-8 w-full bg-transparent text-[13px] font-semibold text-[var(--text)] outline-none">
        <option value="dashboard">Overview</option><option value="day">My day plan</option><option value="tasks">Tasks due today</option><option value="actions">Action centre</option>
      </select>
    </label>
  );
}

function RoleSwitcher() {
  const { directory, user, switchUser } = useAuth();
  if (!ENABLE_ROLE_SWITCHER) return null;
  const order = { owner: 0, manager: 1, employee: 2 };
  return (
    <label className="fo-topbar-segment hidden w-[188px] shrink-0 xl:block" title="Development-only role preview">
      <span className="fo-topbar-label">Preview role</span>
      <select value={user?.id || ''} onChange={(e) => switchUser(e.target.value)} className="mt-1 h-8 w-full bg-transparent text-[12px] font-semibold text-[var(--text)] outline-none">
        {[...directory].filter((u) => u.status === 'active').sort((a, b) => order[a.role] - order[b.role]).map((u) => <option key={u.id} value={u.id}>{u.name} · {u.role}</option>)}
      </select>
    </label>
  );
}

function NotificationBell() {
  const { notifications } = useAppState();
  const router = useRouter();
  return (
    <div className="fo-topbar-segment flex shrink-0 items-center gap-3 py-2">
      <div className="hidden lg:block"><span className="fo-topbar-label">Inbox</span><span className="mt-0.5 block text-[12px] font-semibold text-[var(--text)]">{notifications.unreadCount ? `${notifications.unreadCount} unread` : 'All clear'}</span></div>
      <Dropdown align="right" trigger={<button className="relative flex h-11 w-11 items-center justify-center rounded-full text-[var(--muted)] transition-colors hover:bg-[var(--hover)] hover:text-[var(--heading)]" aria-label={`Notifications${notifications.unreadCount ? `, ${notifications.unreadCount} unread` : ''}`}><Bell className="h-5 w-5" strokeWidth={1.8} />{notifications.unreadCount > 0 && <span aria-hidden="true" className="pointer-events-none absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[var(--solid-strong)] bg-[var(--primary)] px-1 text-[10px] font-bold leading-none tabular-nums text-[var(--on-primary)]">{notifications.unreadCount}</span>}</button>}
        items={[
          ...(notifications.items.length ? notifications.items.slice(0, 6).map((n) => ({ label: <span className="block max-w-[280px]"><span className="block truncate text-[13px] font-semibold">{n.title}</span><span className="block truncate text-[11px] text-[var(--muted)]">{n.body}</span><span className="text-[10px] text-[var(--muted)]">{fmtRelative(n.createdAt)}</span></span>, onClick: async () => { await notifications.markRead([n.id]); if (n.link) router.push(n.link); } })) : [{ label: 'No unread notifications', disabled: true }]),
          { divider: true },
          { label: 'Mark all as read', onClick: () => notifications.markAllRead() },
          { label: 'View all notifications', icon: Bell, onClick: () => router.push('/notifications') },
        ]} />
    </div>
  );
}

function ProfileControl() {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const router = useRouter();
  return (
    <div className="fo-topbar-segment flex shrink-0 items-center gap-3 py-2">
      <div className="hidden min-w-0 xl:block"><span className="fo-topbar-label">Signed in as</span><span className="mt-0.5 block max-w-[132px] truncate text-[12px] font-semibold capitalize text-[var(--text)]">{user?.name} · {user?.role}</span></div>
      <Dropdown align="right" trigger={<button className="flex h-11 w-11 items-center justify-center gap-2 rounded-full p-0.5 transition-colors hover:bg-[var(--hover)]" aria-label="Open profile menu"><Avatar name={user?.name} size="sm" /></button>}
        items={[
          { label: 'My profile', icon: UserCircle, onClick: () => router.push('/settings') },
          { label: 'Notifications', icon: Bell, onClick: () => router.push('/notifications') },
          { label: theme === 'dark' ? 'Light mode' : 'Dark mode', icon: theme === 'dark' ? Sun : Moon, onClick: toggle },
          { divider: true },
          { label: 'Sign out', icon: LogOut, danger: true, onClick: async () => { await logout(); router.push('/login'); } },
        ]} />
    </div>
  );
}

function StatusIndicators({ className }) {
  const { offline, tracking } = useAppState();
  if (!offline.pending && offline.online && !tracking.active) return null;
  return (
    <div className={cn("shrink-0 items-center gap-2", className)}>
      {!offline.online && <Badge color="danger"><WifiOff className="h-3 w-3" />Offline</Badge>}
      {offline.pending > 0 && <button onClick={offline.sync} className="fo-badge fo-badge-warning" title="Queued field actions waiting to sync"><CloudUpload className="h-3.5 w-3.5" />{offline.pending} pending sync</button>}
      {tracking.active && <Link href="/tracking" className="fo-badge fo-badge-success" title="Shift tracking is on"><span className="h-1.5 w-1.5 rounded-full bg-[var(--success)]" />Tracking on</Link>}
    </div>
  );
}

function Topbar({ setMobileOpen }) {
  return (
    <header className="fo-topbar fixed z-40 flex h-[76px] items-center gap-1 px-3 sm:px-4">
      <IconButton icon={MoreHorizontal} label="Open navigation" className="shrink-0 lg:hidden" onClick={() => setMobileOpen(true)} />
      <GlobalSearch onNavigate={() => {}} />
      <QuickView />
      <RoleSwitcher />
      <StatusIndicators className="hidden lg:flex" />
      <NotificationBell />
      <ProfileControl />
    </header>
  );
}

function BottomNav({ setMobileOpen }) {
  const pathname = usePathname();
  const { can, isEmployee } = useAuth();
  const items = [
    NAV[0],
    isEmployee ? NAV[8] : NAV[2],
    NAV[6],
    isEmployee ? NAV[9] : NAV[8],
  ].filter((n) => can(n.module));
  return (
    <nav className="fo-mobile-dock fixed z-40 flex items-center justify-around px-1.5 lg:hidden" aria-label="Mobile navigation">
      {items.map((n) => {
        const active = isActive(pathname, n.href);
        return <Link key={n.href} href={n.href} aria-label={n.label} className={cn('flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-2xl py-1 text-[10px] font-semibold', active && 'is-active')}><span className={cn('fo-mobile-icon flex h-9 w-9 items-center justify-center rounded-full transition-colors', active && 'text-[var(--on-primary)]')}><n.icon className="h-[18px] w-[18px]" strokeWidth={1.8} /></span><span className="max-w-full px-0.5 text-center leading-tight">{n.label.split(' ')[0]}</span></Link>;
      })}
      <button type="button" onClick={() => setMobileOpen(true)} className="flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-2xl py-1 text-[10px] font-semibold"><span className="flex h-9 w-9 items-center justify-center"><MoreHorizontal className="h-[18px] w-[18px]" /></span>More</button>
    </nav>
  );
}

export function AppShell({ children }) {
  const [collapsed, setCollapsedState] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => { setCollapsedState(localStorage.getItem(STORAGE_KEYS.sidebar) !== '0'); }, []);
  const setCollapsed = (v) => { setCollapsedState(v); localStorage.setItem(STORAGE_KEYS.sidebar, v ? '1' : '0'); };

  return (
    <div className="min-h-dvh" style={{ '--dock-offset': collapsed ? '108px' : '268px' }}>
      <Sidebar collapsed={collapsed} setCollapsed={setCollapsed} mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />
      <div className="flex min-h-dvh min-w-0 flex-col transition-[padding] duration-200 lg:pl-[var(--dock-offset)]">
        <Topbar setMobileOpen={setMobileOpen} />
        <main className="fo-app-main min-w-0 flex-1 px-3 pb-28 pt-[100px] sm:px-6 sm:pt-[108px] lg:pb-10"><StatusIndicators className="mb-3 flex flex-wrap lg:hidden" />{children}</main>
      </div>
      <BottomNav setMobileOpen={setMobileOpen} />
    </div>
  );
}
