'use client';
import { useEffect, useRef, useState, Fragment } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { X, ChevronLeft, ChevronRight, Loader2, Inbox, AlertTriangle, Search, ArrowLeft, ArrowRight, Check, Phone, Mail, MessageCircle, Users, StickyNote, MapPin, Globe, GitBranch, Bell, CalendarClock, Layers3, Eye, EyeOff } from 'lucide-react';
import { cn, initials, fmtDateTime, fmtRelative } from '@/lib/utils';

const buttonVariants = {
  primary: 'fo-btn-primary', secondary: 'fo-btn-secondary', ghost: 'fo-btn-ghost',
  danger: 'fo-btn-danger', success: 'fo-btn-success', outline: 'fo-btn-outline',
};
const buttonSizes = { xs: 'fo-btn-xs', sm: 'fo-btn-sm', md: '', lg: 'fo-btn-lg', xl: 'fo-btn-xl' };

export function Button({ variant = 'primary', size = 'md', loading, icon: Icon, arrow, children, className, type = 'button', ...props }) {
  const showArrow = arrow ?? (variant === 'primary' && size !== 'xs' && size !== 'sm' && !Icon && !!children);
  return (
    <button type={type} {...props} disabled={loading || props.disabled} className={cn('fo-btn', buttonVariants[variant], buttonSizes[size], className)}>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : Icon ? <Icon className={size === 'xs' ? 'h-3.5 w-3.5' : 'h-4 w-4'} aria-hidden="true" /> : null}
      {children}
      {!loading && showArrow && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
}

export function IconButton({ icon: Icon, label, className, size = 'md', ...props }) {
  return <button type="button" aria-label={label} title={label} {...props} className={cn('fo-icon-btn', size === 'sm' && 'h-9 w-9', className)}><Icon className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} aria-hidden="true" /></button>;
}

export function IconChip({ icon: Icon, tone = 'blue', className }) {
  return <span className={cn('fo-chip', tone === 'peach' && 'fo-chip-peach', className)}><Icon className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" /></span>;
}

// ---------- Form fields ----------
export function Input({ className, type, ...props }) {
  const [visible, setVisible] = useState(false);
  if (type !== 'password') return <input {...props} type={type} className={cn('fo-input', className)} />;
  const Icon = visible ? EyeOff : Eye;
  const label = visible ? 'Hide password' : 'Show password';
  return <div className="relative w-full">
    <input {...props} type={visible ? 'text' : 'password'} className={cn('fo-input fo-password-input', className)} />
    <button type="button" aria-label={label} title={label} aria-pressed={visible} onClick={() => setVisible(!visible)}
      className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-[14px] text-[var(--muted)] hover:text-[var(--heading)]">
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  </div>;
}
export function Textarea({ className, rows = 3, ...props }) { return <textarea rows={rows} {...props} className={cn('fo-input', className)} />; }
export function Select({ className, options = [], placeholder, children, ...props }) {
  return <select {...props} className={cn('fo-input', className)}>{placeholder !== undefined && <option value="">{placeholder}</option>}{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}{children}</select>;
}
export function Checkbox({ label, className, ...props }) {
  return <label className={cn('inline-flex cursor-pointer items-center gap-2 text-sm text-[var(--text)]', className)}><input type="checkbox" {...props} className="fo-check" />{label}</label>;
}
export function Toggle({ checked, onChange, label, description, disabled }) {
  return (
    <label className={cn('flex cursor-pointer items-start justify-between gap-4', disabled && 'opacity-60')}>
      <span>{label && <span className="block text-sm font-semibold text-[var(--text)]">{label}</span>}{description && <span className="fo-hint mt-0.5 block">{description}</span>}</span>
      <button type="button" role="switch" aria-checked={checked} aria-label={label || 'Toggle'} disabled={disabled} onClick={() => onChange(!checked)} className={cn('relative mt-0.5 h-7 w-12 shrink-0 rounded-full border transition-colors duration-200', checked ? 'border-[var(--primary)] bg-[var(--primary)]' : 'border-[var(--control-border)] bg-[var(--header-tint)]')}>
        <span className={cn('absolute top-1/2 h-5 w-5 -translate-y-1/2 rounded-full bg-white shadow-sm transition-all duration-200', checked ? 'left-[24px]' : 'left-0.5')} style={checked ? { backgroundColor: 'var(--on-primary)' } : undefined} />
      </button>
    </label>
  );
}
export function Field({ label, hint, error, required, children, className }) {
  return <div className={cn('fo-field min-w-0 space-y-1.5', className)}>{label && <label className="fo-label">{label}{required && <span className="text-[var(--danger)]"> *</span>}</label>}{children}{error ? <p className="text-xs font-medium text-[var(--status-text)]">{error}</p> : hint ? <p className="fo-hint">{hint}</p> : null}</div>;
}
export function SearchInput({ value, onChange, placeholder = 'Search…', className, autoFocus }) {
  return <div className={cn('relative min-w-0', className)}><Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" aria-hidden="true" /><input autoFocus={autoFocus} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="fo-input fo-search" /></div>;
}

// ---------- Surfaces ----------
export function Card({ title, subtitle, actions, children, className, bodyClassName, padded = true, icon, eyebrow, dense = false, hover = false }) {
  const cardIcon = icon || (title ? Layers3 : null);
  return (
    <section className={cn(dense ? 'fo-glass-strong' : 'fo-glass', 'fo-card min-w-0', hover && 'fo-lift', className)}>
      {(title || actions || eyebrow) && <header className="fo-card-header flex shrink-0 items-start justify-between gap-4 border-b border-[var(--divider)] px-5 py-4 sm:px-6 sm:py-5">
        <div className="flex min-w-0 items-start gap-3">{cardIcon && <IconChip icon={cardIcon} tone="peach" className="mt-0.5 h-10 w-10 shrink-0" />}<div className="min-w-0">{eyebrow && <p className="fo-eyebrow mb-1">{eyebrow}</p>}{title && <h3 className="text-base font-bold leading-snug text-[var(--heading)] dark:text-[var(--slate-600)]">{title}</h3>}{subtitle && <p className="mt-0.5 text-[13px] leading-relaxed text-[var(--muted)]">{subtitle}</p>}</div></div>
        {actions && <div className="fo-card-actions flex min-w-0 shrink-0 flex-wrap items-center justify-end gap-2">{actions}</div>}
      </header>}
      <div className={cn('min-w-0', padded && 'fo-card-body p-5 sm:p-6', bodyClassName)}>{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, actions, back, badge, eyebrow }) {
  return (
    <div className="fo-glass fo-panel fo-page-header mb-6 flex flex-col gap-4 p-5 lg:flex-row lg:items-start lg:justify-between sm:p-6">
      <div className="min-w-0">{back && <Link href={back} className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--muted)] transition-colors hover:text-[var(--link)]"><ArrowLeft className="h-3.5 w-3.5" />Back</Link>}{eyebrow && <p className="fo-eyebrow mb-1.5">{eyebrow}</p>}<div className="flex flex-wrap items-center gap-2.5"><h1 className="text-[22px] font-bold leading-tight text-[var(--heading)] dark:text-[var(--slate-600)]">{title}</h1>{badge}</div>{subtitle && <div className="mt-1.5 max-w-3xl text-sm leading-relaxed text-[var(--muted)]">{subtitle}</div>}</div>
      {actions && <div className="fo-page-actions flex min-w-0 flex-wrap items-center gap-2 lg:justify-end">{actions}</div>}
    </div>
  );
}

export function HeroPanel({ eyebrow, title, description, children, actions, className }) {
  return (
    <section className={cn('fo-glass fo-panel fo-hero relative overflow-hidden p-6 sm:p-8', className)}>
      <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">{eyebrow && <p className="fo-eyebrow mb-3">{eyebrow}</p>}<h1 className="fo-hero-title">{title}</h1>{description && <p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--muted)] sm:text-base">{description}</p>}{actions && <div className="mt-5 flex flex-wrap gap-2">{actions}</div>}</div>
        {children && <div className="grid w-full shrink-0 grid-cols-2 gap-3 sm:max-w-md sm:grid-cols-2">{children}</div>}
      </div>
    </section>
  );
}

export function StatCard({ label, value, icon: Icon, hint, tone = 'indigo', href, className }) {
  const toneClass = { indigo: 'fo-chip', emerald: 'fo-chip', amber: 'fo-chip fo-chip-peach', rose: 'fo-chip fo-chip-peach', slate: 'fo-chip', violet: 'fo-chip', blue: 'fo-chip', peach: 'fo-chip fo-chip-peach' }[tone] || 'fo-chip';
  const body = <div className={cn('fo-glass fo-card fo-stat fo-lift flex items-center gap-4 p-5', className)}>{Icon && <span className={cn('h-12 w-12 shrink-0', toneClass)}><Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" /></span>}<div className="min-w-0"><p className="text-[13px] font-medium text-[var(--muted)]">{label}</p><p className="tabular mt-1 text-[30px] font-bold leading-none tracking-tight text-[var(--heading)] dark:text-[var(--slate-600)]">{value ?? '—'}</p>{hint && <p className="mt-1.5 truncate text-xs text-[var(--muted)]">{hint}</p>}</div></div>;
  return href ? <Link href={href} className="block rounded-[20px]">{body}</Link> : body;
}

export function Progress({ value = 0, className, tone }) {
  const v = Math.max(0, Math.min(100, value));
  return <div className={cn('h-2 w-full overflow-hidden rounded-full bg-[var(--lavender)] dark:bg-white/10', className)} role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100}><div className={cn('h-full rounded-full transition-all duration-300', !tone && (v >= 100 ? 'bg-[var(--success)]' : 'bg-[var(--blue)]'))} style={{ width: `${v}%`, backgroundColor: tone }} /></div>;
}

// ---------- Badges & avatars ----------
const badgeTones = { slate: '', indigo: 'fo-badge-info', blue: 'fo-badge-info', violet: 'fo-badge-info', emerald: 'fo-badge-success', amber: 'fo-badge-warning', rose: 'fo-badge-danger', success: 'fo-badge-success', warning: 'fo-badge-warning', danger: 'fo-badge-danger', info: 'fo-badge-info', peach: 'fo-badge-warning' };
const stageColors = { new: '#9AA6C4', contacted: '#7F9FD6', proposal: '#E8A98B', negotiation: '#E8935A', won: '#4E9B7E', lost: '#C95B5B' };
export function Badge({ color = 'slate', children, className, dot, style }) {
  return <span style={style} className={cn('fo-badge', badgeTones[color] || '', className)}>{dot && <span className="fo-badge-dot" aria-hidden="true" />}{children}</span>;
}
export function StatusBadge({ list, value, className }) {
  const item = list.find((x) => x.value === value);
  const dotColor = item?.hex || stageColors[value];
  return <span className={cn('fo-badge', badgeTones[item?.color] || '', className)}><span className="fo-badge-dot" style={{ backgroundColor: dotColor || 'var(--blue)' }} aria-hidden="true" />{item?.label || value || '—'}</span>;
}
export function Avatar({ name = '', color, size = 'md', className }) {
  const s = { xs: 'h-6 w-6 text-[10px]', sm: 'h-8 w-8 text-[11px]', md: 'h-10 w-10 text-sm', lg: 'h-14 w-14 text-lg', xl: 'h-20 w-20 text-2xl' }[size];
  const hash = [...name].reduce((a, c) => a + c.charCodeAt(0), 0);
  const darkFill = hash % 2 === 0;
  return <span className={cn('inline-flex shrink-0 items-center justify-center rounded-full border border-white/50 text-xs font-bold', s, darkFill ? 'bg-[var(--primary)] text-[var(--on-primary)]' : 'bg-[var(--lavender)] text-[var(--indigo)] dark:bg-white/12 dark:text-[var(--slate-600)]', className)} aria-hidden="true">{initials(name) || '?'}</span>;
}
export function UserChip({ user, size = 'sm' }) {
  if (!user) return <span className="text-sm text-[var(--muted)]">Unassigned</span>;
  return <span className="inline-flex items-center gap-2 text-sm text-[var(--text)]"><Avatar name={user.name} size={size === 'sm' ? 'xs' : 'sm'} /><span className="truncate">{user.name}</span></span>;
}

// ---------- Overlays ----------
function useLockBody(open) { useEffect(() => { if (!open) return; const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = prev; }; }, [open]); }
function useEsc(open, onClose) { useEffect(() => { if (!open) return; const h = (e) => e.key === 'Escape' && onClose?.(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h); }, [open, onClose]); }
export function Modal({ open, onClose, title, description, children, footer, size = 'md' }) {
  useLockBody(open); useEsc(open, onClose); const [mounted, setMounted] = useState(false); useEffect(() => setMounted(true), []);
  if (!open || !mounted) return null;
  const w = { sm: 'sm:max-w-md', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' }[size];
  return createPortal(
    <div className="fo-dialog-overlay fixed inset-0 z-[90] flex items-end justify-center lg:items-center lg:p-5" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
      <div className="fo-scrim absolute inset-0" onClick={onClose} />
      <div className={cn('fo-modal relative flex max-h-[92vh] w-full flex-col', w)}>
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--divider)] px-5 py-5 sm:px-6"><div><h2 className="text-lg font-bold text-[var(--heading)] dark:text-[var(--slate-600)]">{title}</h2>{description && <p className="mt-1 text-[13px] leading-relaxed text-[var(--muted)]">{description}</p>}</div><IconButton icon={X} label="Close" size="sm" onClick={onClose} /></div>
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">{children}</div>
        {footer && <div className="fo-overlay-footer flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[var(--divider)] px-5 py-4 sm:px-6">{footer}</div>}
      </div>
    </div>, document.body);
}
export function Drawer({ open, onClose, title, subtitle, children, footer, width = 'max-w-xl' }) {
  useLockBody(open); useEsc(open, onClose); const [mounted, setMounted] = useState(false); useEffect(() => setMounted(true), []);
  if (!open || !mounted) return null;
  return createPortal(
    <div className="fo-dialog-overlay fixed inset-0 z-[90]" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
      <div className="fo-scrim absolute inset-0" onClick={onClose} />
      <aside className={cn('fo-drawer absolute inset-y-0 right-0 flex w-full flex-col', width)}>
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--divider)] px-5 py-5 sm:px-6"><div className="min-w-0"><h2 className="truncate text-lg font-bold text-[var(--heading)] dark:text-[var(--slate-600)]">{title}</h2>{subtitle && <div className="mt-1 text-[13px] text-[var(--muted)]">{subtitle}</div>}</div><IconButton icon={X} label="Close" size="sm" onClick={onClose} /></div>
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">{children}</div>
        {footer && <div className="fo-overlay-footer flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[var(--divider)] px-5 py-4 sm:px-6">{footer}</div>}
      </aside>
    </div>, document.body);
}
export function ConfirmDialog({ open, onClose, onConfirm, title = 'Are you sure?', message, confirmLabel = 'Confirm', danger = true, loading, confirmDisabled, children }) {
  return <Modal open={open} onClose={onClose} title={title} size="sm" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant={danger ? 'danger' : 'primary'} loading={loading} disabled={confirmDisabled} onClick={onConfirm}>{confirmLabel}</Button></>}><div className="flex gap-3"><div className={cn('fo-chip h-10 w-10 shrink-0', danger ? 'fo-chip-peach' : '')}><AlertTriangle className="h-5 w-5" /></div><div className="min-w-0 flex-1 pt-1 text-sm leading-relaxed text-[var(--muted)]">{message}{children}</div></div></Modal>;
}
export function Dropdown({ trigger, items = [], align = 'right' }) {
  const [open, setOpen] = useState(false); const ref = useRef(null);
  useEffect(() => { if (!open) return; const h = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); }; const k = (e) => e.key === 'Escape' && setOpen(false); document.addEventListener('mousedown', h); document.addEventListener('keydown', k); return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); }; }, [open]);
  return (
    <div className="relative" ref={ref}>
      <div onClick={() => setOpen((o) => !o)}>{trigger}</div>
      {open && <div className={cn('fo-dropdown absolute z-50 mt-3 min-w-[200px] overflow-hidden p-1.5', align === 'right' ? 'right-0' : 'left-0')}>
        {items.filter(Boolean).map((it, i) => it.divider ? <div key={i} className="my-1.5 border-t border-[var(--divider)]" /> : <button key={i} type="button" disabled={it.disabled} onClick={() => { setOpen(false); it.onClick?.(); }} className={cn('flex min-h-10 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm transition-colors hover:bg-[var(--hover)] disabled:opacity-50', it.danger ? 'font-semibold text-[var(--status-text)]' : 'text-[var(--text)]')}>{it.icon && <it.icon className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.8} />}{it.label}</button>)}
      </div>}
    </div>
  );
}

// ---------- Navigation ----------
export function Tabs({ tabs, value, onChange, className }) {
  return <div role="tablist" className={cn('fo-tabs flex w-full gap-1 overflow-x-auto rounded-full border border-[var(--glass-border)] bg-[var(--glass-soft)] p-1', className)}>{tabs.map((t) => <button key={t.key} type="button" role="tab" aria-selected={value === t.key} onClick={() => onChange(t.key)} className={cn('flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-all duration-200', value === t.key ? 'bg-white text-[var(--indigo)] shadow-sm dark:bg-white/12 dark:text-[var(--slate-600)]' : 'text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]')}>{t.icon && <t.icon className="h-4 w-4" strokeWidth={1.8} />}{t.label}{t.count != null && <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold', value === t.key ? 'bg-[var(--lavender)] text-[var(--indigo)] dark:bg-white/10 dark:text-[var(--slate-600)]' : 'bg-[var(--header-tint)] text-[var(--muted)]')}>{t.count}</span>}</button>)}</div>;
}
export function Segmented({ options, value, onChange, className }) {
  return <div className={cn('fo-segmented inline-flex max-w-full rounded-full border border-[var(--glass-border)] bg-[var(--glass-soft)] p-1', className)}>{options.map((o) => <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)} className={cn('flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-all duration-200', value === o.value ? 'bg-white text-[var(--indigo)] shadow-sm dark:bg-white/12 dark:text-[var(--slate-600)]' : 'text-[var(--muted)] hover:text-[var(--text)]')}>{o.icon && <o.icon className="h-4 w-4" strokeWidth={1.8} />}<span className={o.hideLabel ? 'sr-only sm:not-sr-only' : ''}>{o.label}</span></button>)}</div>;
}
export function Pagination({ page, totalPages, total, pageSize, onChange }) {
  if (!total) return null; const from = (page - 1) * pageSize + 1, to = Math.min(total, page * pageSize);
  return <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[var(--muted)]"><span className="tabular">Showing {from}–{to} of {total}</span><div className="flex items-center gap-1"><IconButton icon={ChevronLeft} label="Previous page" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)} className="disabled:opacity-40" /><span className="tabular px-2 text-xs font-semibold">Page {page} / {totalPages}</span><IconButton icon={ChevronRight} label="Next page" size="sm" disabled={page >= totalPages} onClick={() => onChange(page + 1)} className="disabled:opacity-40" /></div></div>;
}

// ---------- States ----------
export function Spinner({ className }) { return <Loader2 className={cn('h-5 w-5 animate-spin text-[var(--link)]', className)} />; }
export function Skeleton({ className }) { return <div aria-hidden="true" className={cn('fo-skeleton', className)} />; }
export function SkeletonList({ rows = 5, className }) { return <div className={cn('space-y-4', className)}>{Array.from({ length: rows }).map((_, i) => <div key={i} className="flex items-center gap-3"><Skeleton className="h-10 w-10 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-3 w-2/3" /><Skeleton className="h-3 w-1/3" /></div></div>)}</div>; }
export function SkeletonCards({ count = 4 }) { return <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: count }).map((_, i) => <Skeleton key={i} className="h-28 rounded-[20px]" />)}</div>; }
export function EmptyState({ icon: Icon = Inbox, title = 'Nothing here yet', description, action, className }) {
  return <div className={cn('fo-empty flex flex-col items-center justify-center px-6 py-10 text-center', className)}>{Icon && <span className="fo-chip mb-3 h-9 w-9"><Icon className="h-[18px] w-[18px]" strokeWidth={1.8} /></span>}<h3 className="text-sm font-bold text-[var(--heading)] dark:text-[var(--slate-600)]">{title}</h3>{description && <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-[var(--muted)]">{description}</p>}{action && <div className="mt-4">{action}</div>}</div>;
}
export function ErrorState({ error, onRetry, className }) {
  return <div className={cn('fo-empty flex flex-col items-center justify-center border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_14%,transparent)] px-6 py-10 text-center', className)}><span className="fo-chip fo-chip-peach mb-3"><AlertTriangle className="h-5 w-5" /></span><h3 className="text-sm font-bold text-[var(--heading)] dark:text-[var(--slate-600)]">Could not load data</h3><p className="mt-1 text-sm text-[var(--muted)]">{error?.message || 'Unexpected error'}</p>{onRetry && <Button variant="secondary" size="sm" className="mt-4" onClick={() => onRetry()}>Retry</Button>}</div>;
}
export function QueryState({ loading, error, onRetry, empty, emptyProps, skeleton, children }) { if (loading) return skeleton || <SkeletonList />; if (error) return <ErrorState error={error} onRetry={onRetry} />; if (empty) return <EmptyState {...emptyProps} />; return children; }

// ---------- Timeline ----------
const kindIcons = { call: Phone, email: Mail, whatsapp: MessageCircle, meeting: Users, note: StickyNote, visit: MapPin, enquiry: Globe, stage: GitBranch, follow_up: Bell, comment: MessageCircle, update: StickyNote, review: Check, default: CalendarClock };
export function Timeline({ items = [], userName = () => '', emptyText = 'No activity yet' }) {
  if (!items.length) return <p className="py-6 text-center text-[13px] text-[var(--muted)]">{emptyText}</p>;
  return <ol className="relative space-y-5 border-l border-[var(--divider)] pl-7">{items.map((it) => { const Icon = kindIcons[it.kind] || kindIcons.default; return <li key={it.id} className="relative"><span className="absolute -left-[35px] flex h-6 w-6 items-center justify-center rounded-full border border-[var(--glass-border)] bg-[var(--glass-strong)] text-[var(--muted)] shadow-sm"><Icon className="h-3 w-3" strokeWidth={1.8} /></span><div className="flex flex-wrap items-baseline justify-between gap-x-3"><p className="text-sm font-semibold text-[var(--heading)] dark:text-[var(--slate-600)]">{it.link ? <Link href={it.link} className="transition-colors hover:text-[var(--link)]">{it.title}</Link> : it.title}</p><time className="text-[11px] text-[var(--muted)]" title={fmtDateTime(it.at)}>{fmtRelative(it.at)}</time></div>{it.detail && <p className="mt-1 text-[13px] leading-relaxed text-[var(--muted)]">{it.detail}</p>}<p className="mt-1 text-[11px] text-[var(--muted)]">{it.by ? userName(it.by) : it.kind === 'enquiry' ? 'Website' : 'System'}{it.meta?.duplicate && <Badge color="warning" className="ml-2">Duplicate</Badge>}</p></li>; })}</ol>;
}
export function DescriptionList({ items, className }) {
  return <dl className={cn('fo-description-list grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2', className)}>{items.filter(Boolean).map(([k, v]) => <div key={k}><dt className="text-[11px] font-bold uppercase tracking-[.07em] text-[var(--muted)]">{k}</dt><dd className="mt-1 break-words text-sm leading-relaxed text-[var(--text)]">{v ?? '—'}</dd></div>)}</dl>;
}

/** Shared Recharts tooltip: a small, solid glass panel with readable labels. */
export function ChartTooltip({ active, payload, label, suffix = '' }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="fo-chart-tooltip min-w-[130px] p-3">
      {label && <p className="mb-1.5 text-[11px] font-bold text-[var(--muted)]">{label}</p>}
      {payload.map((entry, i) => <div key={i} className="flex items-center justify-between gap-4 py-0.5 text-[12px]"><span className="inline-flex items-center gap-1.5 text-[var(--muted)]"><span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color || entry.payload?.fill || 'var(--blue)' }} />{entry.name || entry.dataKey}</span><span className="font-bold tabular text-[var(--text)]">{entry.value}{suffix}</span></div>)}
    </div>
  );
}
