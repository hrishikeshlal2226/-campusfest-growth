'use client';
/**
 * Liquid Obsidian UI primitives. Solid surfaces for data, glass for floating chrome.
 */
import { useCallback, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { ChevronDown, CircleAlert, CircleCheck, Info, LoaderCircle, RotateCcw, X } from 'lucide-react';
import type { ToastDetail } from './client';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

/* ───────────── Button ───────────── */

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-solid' | 'dark';
type Size = 'xs' | 'sm' | 'md' | 'icon' | 'icon-sm';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-forest text-ivory hover:bg-forest-hover shadow-[inset_0_1px_0_rgba(255,255,255,.09),0_1px_2px_rgba(23,27,26,.22)]',
  secondary: 'bg-white text-obsidian border border-line hover:border-line-strong hover:bg-paper shadow-[0_1px_1px_rgba(23,27,26,.04)]',
  ghost: 'text-graphite hover:bg-stone/60 hover:text-obsidian',
  danger: 'bg-white text-critical-ink border border-line hover:border-critical/40 hover:bg-critical/[.06]',
  'danger-solid': 'bg-critical text-white hover:bg-critical-ink shadow-[inset_0_1px_0_rgba(255,255,255,.12),0_1px_2px_rgba(23,27,26,.2)]',
  dark: 'bg-white/[.06] text-ivory border border-white/10 hover:bg-white/10',
};
const SIZES: Record<Size, string> = {
  xs: 'h-7 px-2.5 text-xs gap-1 rounded-md',
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-lg',
  md: 'h-9 px-4 text-[13px] gap-2 rounded-lg',
  icon: 'h-9 w-9 rounded-lg',
  'icon-sm': 'h-7 w-7 rounded-md',
};

export function Button({ variant = 'secondary', size = 'sm', loading, icon, children, className, disabled, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant; size?: Size; loading?: boolean; icon?: ReactNode;
}) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'inline-flex items-center justify-center font-medium whitespace-nowrap select-none tracking-[-0.005em]',
        'transition-[background-color,border-color,color,box-shadow,opacity] duration-150 ease-out',
        'disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer',
        VARIANTS[variant], SIZES[size], className,
      )}
    >
      {loading ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
}

/* ───────────── Surfaces ───────────── */

export function Card({ children, className, as: Tag = 'section' }: { children: ReactNode; className?: string; as?: 'section' | 'div' | 'article' }) {
  return <Tag className={cx('relative bg-white rounded-xl border border-line shadow-card', className)}>{children}</Tag>;
}

export function CardHeader({ title, description, action, className }: { title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex items-start justify-between gap-4 px-5 pt-4.5 pb-3', className)}>
      <div className="min-w-0">
        <h2 className="text-[13px] font-semibold text-obsidian tracking-[-0.01em]">{title}</h2>
        {description && <p className="text-xs text-muted mt-0.5">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: ReactNode; title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0">
        {eyebrow && (
          <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-muted">
            <span className="h-px w-5 bg-champagne" aria-hidden />
            {eyebrow}
          </div>
        )}
        <h1 className="mt-2 text-[26px] sm:text-[30px] leading-[1.1] font-semibold tracking-[-0.025em] text-obsidian">{title}</h1>
        {description && <div className="mt-2 text-[13px] text-muted max-w-2xl leading-relaxed">{description}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

/* ───────────── Badge ───────────── */

export type Tone = 'neutral' | 'success' | 'warning' | 'critical' | 'info' | 'forest' | 'champagne' | 'outline';
const TONES: Record<Tone, string> = {
  neutral: 'bg-stone/70 text-graphite',
  success: 'bg-success/[.12] text-success-ink ring-1 ring-inset ring-success/25',
  warning: 'bg-warning/[.14] text-warning-ink ring-1 ring-inset ring-warning/30',
  critical: 'bg-critical/[.12] text-critical-ink ring-1 ring-inset ring-critical/25',
  info: 'bg-info/[.13] text-info-ink ring-1 ring-inset ring-info/25',
  forest: 'bg-forest text-ivory',
  champagne: 'bg-champagne/[.16] text-champagne-deep ring-1 ring-inset ring-champagne/40',
  outline: 'ring-1 ring-inset ring-line-strong text-graphite',
};
const DOTS: Partial<Record<Tone, string>> = {
  success: 'bg-success', warning: 'bg-warning', critical: 'bg-critical', info: 'bg-info', neutral: 'bg-muted', champagne: 'bg-champagne', outline: 'bg-muted',
};

export function Badge({ tone = 'neutral', dot, children, className }: { tone?: Tone; dot?: boolean; children: ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 h-5 px-1.5 rounded-md text-[11px] font-medium leading-none whitespace-nowrap', TONES[tone], className)}>
      {dot && <span className={cx('size-1.5 rounded-full', DOTS[tone] ?? 'bg-current')} aria-hidden />}
      {children}
    </span>
  );
}

export const SIGNAL_TONE: Record<string, Tone> = { scale: 'success', change: 'warning', stop: 'critical', watch: 'neutral' };
export const SEGMENT_TONE: Record<string, Tone> = { warm: 'champagne', cold: 'info' };

/* ───────────── Form controls ───────────── */

const controlBase = 'w-full rounded-lg border border-line bg-white text-[13px] text-obsidian placeholder:text-muted/80 shadow-[inset_0_1px_1px_rgba(23,27,26,.03)] transition-[border-color,box-shadow] duration-150 focus:outline-none focus:border-forest/45 focus:ring-[3px] focus:ring-forest/10 disabled:bg-stone/40 disabled:text-muted';

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(controlBase, 'h-9 px-3 tnum', className)} />;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={2} {...props} className={cx(controlBase, 'px-3 py-2 resize-y min-h-[64px] leading-relaxed', className)} />;
}

export function Select({ className, children, size = 'md', ...props }: Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> & { size?: 'sm' | 'md' }) {
  return (
    <div className={cx('relative', className)}>
      <select {...props} className={cx(controlBase, 'appearance-none cursor-pointer pr-8', size === 'sm' ? 'h-8 pl-2.5 text-xs' : 'h-9 pl-3')}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted" aria-hidden />
    </div>
  );
}

export function Field({ label, hint, required, children, className }: { label: ReactNode; hint?: ReactNode; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="flex items-baseline gap-1.5 mb-1.5 text-xs font-medium text-graphite">
        {label}
        {required && <span className="text-critical" aria-hidden>*</span>}
        {hint && <span className="font-normal text-muted">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

/* ───────────── Segmented control ───────────── */

export function Segmented<T extends string>({ options, value, onChange, label }: { options: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex h-8 items-center rounded-lg bg-stone/70 p-0.5 ring-1 ring-inset ring-line">
      {options.map(o => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cx(
              'h-7 px-3 rounded-md text-xs font-medium transition-[background-color,color,box-shadow] duration-150 cursor-pointer inline-flex items-center gap-1.5',
              active ? 'bg-white text-obsidian shadow-[0_1px_2px_rgba(23,27,26,.1),0_0_0_1px_rgba(23,27,26,.04)]' : 'text-graphite/75 hover:text-obsidian',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ───────────── Progress ───────────── */

export function Progress({ value, tone = 'forest', className }: { value: number; tone?: 'forest' | 'champagne' | 'success'; className?: string }) {
  const w = Math.max(0, Math.min(100, value * 100));
  const fill = tone === 'champagne' ? 'bg-champagne' : tone === 'success' ? 'bg-success' : 'bg-forest';
  return (
    <div className={cx('h-1 rounded-full overflow-hidden', tone === 'champagne' ? 'bg-white/10' : 'bg-stone', className)} role="progressbar" aria-valuenow={Math.round(w)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx('h-full rounded-full transition-[width] duration-500 ease-out', fill)} style={{ width: `${w}%` }} />
    </div>
  );
}

/* ───────────── States ───────────── */

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('animate-pulse rounded-md bg-stone/70', className)} aria-hidden />;
}

export function EmptyState({ icon, title, description, action, className }: { icon?: ReactNode; title: ReactNode; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-col items-center justify-center text-center px-6 py-12', className)}>
      {icon && <div className="mb-3 grid size-10 place-items-center rounded-full bg-stone/70 text-graphite">{icon}</div>}
      <div className="text-sm font-medium text-obsidian">{title}</div>
      {description && <p className="mt-1 text-xs text-muted max-w-sm leading-relaxed">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorBanner({ message, onRetry, className }: { message: string; onRetry?: () => void; className?: string }) {
  return (
    <div role="alert" className={cx('flex items-start gap-3 rounded-xl border border-critical/30 bg-critical/[.06] px-4 py-3', className)}>
      <CircleAlert className="mt-0.5 size-4 shrink-0 text-critical" aria-hidden />
      <div className="min-w-0 flex-1 text-[13px]">
        <div className="font-medium text-critical-ink">Something went wrong</div>
        <div className="text-graphite mt-0.5 break-words">{message}</div>
      </div>
      {onRetry && <Button size="xs" variant="secondary" icon={<RotateCcw className="size-3" />} onClick={onRetry}>Retry</Button>}
    </div>
  );
}

export function InlineError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div role="alert" className="flex items-start gap-2 rounded-lg bg-critical/[.07] px-3 py-2 text-xs text-critical-ink">
      <CircleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
      <span className="break-words">{message}</span>
    </div>
  );
}

/* ───────────── Modal ───────────── */

export function Modal({ open, onClose, title, description, children, footer, size = 'md' }: {
  open: boolean; onClose: () => void; title: ReactNode; description?: ReactNode; children?: ReactNode; footer?: ReactNode; size?: 'sm' | 'md' | 'lg';
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const first = panelRef.current?.querySelector<HTMLElement>('input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])');
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onCloseRef.current(); }
      if (e.key === 'Tab' && panelRef.current) {
        const els = panelRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])');
        if (!els.length) return;
        const firstEl = els[0], lastEl = els[els.length - 1];
        if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus(); }
        else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  const width = size === 'sm' ? 'sm:max-w-md' : size === 'lg' ? 'sm:max-w-3xl' : 'sm:max-w-2xl';
  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-6">
      <div className="absolute inset-0 bg-obsidian/30 animate-fade-in" onClick={onClose} aria-hidden />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cx('glass-strong glass-edge relative w-full rounded-t-2xl sm:rounded-2xl animate-rise-in flex flex-col max-h-[92dvh]', width)}
      >
        <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-4 border-b border-obsidian/[.06]">
          <div className="min-w-0">
            <h2 id={titleId} className="text-[15px] font-semibold tracking-[-0.015em] text-obsidian">{title}</h2>
            {description && <div className="mt-1 text-xs text-muted leading-relaxed">{description}</div>}
          </div>
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close dialog"><X className="size-4" /></Button>
        </div>
        {children && <div className="overflow-y-auto px-6 py-5">{children}</div>}
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 px-6 py-4 border-t border-obsidian/[.06]">{footer}</div>}
      </div>
    </div>
  );
}

/** Promise-based confirmation dialog: `const [confirm, dialog] = useConfirm(); if (await confirm({...})) …` */
export function useConfirm() {
  const [req, setReq] = useState<null | { title: string; description?: ReactNode; confirmLabel?: string; destructive?: boolean; resolve: (v: boolean) => void }>(null);
  const confirm = useCallback((opts: { title: string; description?: ReactNode; confirmLabel?: string; destructive?: boolean }) =>
    new Promise<boolean>(resolve => setReq({ ...opts, resolve })), []);
  const close = (v: boolean) => { req?.resolve(v); setReq(null); };
  const dialog = (
    <Modal
      open={!!req}
      onClose={() => close(false)}
      size="sm"
      title={req?.title ?? ''}
      description={req?.description}
      footer={<>
        <Button variant="secondary" onClick={() => close(false)}>Cancel</Button>
        <Button variant={req?.destructive ? 'danger-solid' : 'primary'} onClick={() => close(true)}>{req?.confirmLabel ?? 'Confirm'}</Button>
      </>}
    />
  );
  return [confirm, dialog] as const;
}

/* ───────────── Toasts ───────────── */

export function Toaster() {
  const [items, setItems] = useState<ToastDetail[]>([]);
  useEffect(() => {
    const onToast = (e: Event) => {
      const t = (e as CustomEvent<ToastDetail>).detail;
      setItems(prev => [...prev.slice(-3), t]);
      setTimeout(() => setItems(prev => prev.filter(x => x.id !== t.id)), t.tone === 'error' ? 6000 : 3200);
    };
    window.addEventListener('gc:toast', onToast);
    return () => window.removeEventListener('gc:toast', onToast);
  }, []);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[70] flex flex-col items-center gap-2 px-4 sm:items-end sm:right-6 sm:left-auto" role="status" aria-live="polite">
      {items.map(t => (
        <div key={t.id} className="glass-dark pointer-events-auto flex max-w-sm items-start gap-2.5 rounded-xl px-3.5 py-2.5 text-[13px] animate-rise-in">
          {t.tone === 'success' && <CircleCheck className="mt-px size-4 shrink-0 text-[#8FBFA3]" aria-hidden />}
          {t.tone === 'error' && <CircleAlert className="mt-px size-4 shrink-0 text-[#E39A93]" aria-hidden />}
          {t.tone === 'info' && <Info className="mt-px size-4 shrink-0 text-champagne" aria-hidden />}
          <span className="text-ivory/95 break-words line-clamp-3" title={t.message}>{t.message}</span>
          <button type="button" onClick={() => setItems(prev => prev.filter(x => x.id !== t.id))} className="ml-1 text-ivory/50 hover:text-ivory cursor-pointer" aria-label="Dismiss notification">
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

/* ───────────── Table helpers ───────────── */

export const th = 'px-3 py-2.5 text-[11px] font-medium uppercase tracking-[0.08em] text-muted whitespace-nowrap';
export const td = 'px-3 py-3 whitespace-nowrap';
