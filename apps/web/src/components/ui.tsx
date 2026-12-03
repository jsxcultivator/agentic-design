'use client';

import {
  forwardRef,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { AlertTriangle, Check, Copy, Loader2, X } from 'lucide-react';
import type { ApiError } from '@/lib/api';
import { isHex, toHex6 } from '@/lib/format';

/**
 * Fields that save on blur lose the edit if they are unmounted first (for example the user clicks
 * the canvas, which deselects the element and removes the panel before blur fires). Pass the
 * pending commit here on every render; it runs if the field goes away while still dirty.
 */
export function useCommitOnUnmount(pending: (() => void) | null) {
  const ref = useRef(pending);
  useEffect(() => {
    ref.current = pending;
  });
  useEffect(() => () => ref.current?.(), []);
}

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

// ---------- buttons ----------
type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-ink text-white hover:bg-ink-2 disabled:bg-line-strong disabled:text-white',
  secondary: 'bg-panel text-ink border border-line-strong hover:bg-subtle disabled:text-muted disabled:bg-subtle',
  ghost: 'text-ink-2 hover:bg-ink/6 disabled:text-line-strong disabled:hover:bg-transparent',
  danger: 'bg-panel text-danger border border-danger/40 hover:bg-danger-soft disabled:opacity-50',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  busy?: boolean;
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', busy = false, icon, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || busy}
      className={cx(
        'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors',
        size === 'sm' ? 'h-7 px-2.5 text-[12.5px]' : 'h-8.5 px-3.5 text-[13px]',
        VARIANTS[variant],
        className,
      )}
      {...rest}
    >
      {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
});

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  active?: boolean;
  size?: 'sm' | 'md';
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, active = false, size = 'md', className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      aria-pressed={active || undefined}
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-md transition-colors',
        size === 'sm' ? 'size-6' : 'size-8',
        active ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-ink/7',
        'disabled:text-line-strong disabled:hover:bg-transparent',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
});

// ---------- form controls ----------
const CONTROL =
  'rounded-md border border-line-strong bg-panel px-2.5 text-[13px] text-ink placeholder:text-muted/70 ' +
  'hover:border-muted focus:border-accent focus:outline-2 focus:outline-accent/25 focus:outline-offset-0 disabled:bg-subtle disabled:text-muted';

/**
 * Compose a form control's classes. A caller's own height or width utility replaces the default one,
 * so two competing utilities never depend on stylesheet order.
 */
function control(defaultHeight: string, className?: string): string {
  const custom = className ?? '';
  const classes = custom.split(' ');
  const height = classes.some((c) => c.startsWith('h-')) ? '' : defaultHeight;
  const width = classes.some((c) => c.startsWith('w-')) ? '' : 'w-full';
  return cx(CONTROL, height, width, custom);
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...rest },
  ref,
) {
  return <input ref={ref} className={control('h-8.5', className)} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { className, ...rest },
  ref,
) {
  return <textarea ref={ref} className={cx(control('', className), 'py-2 leading-snug')} {...rest} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, children, ...rest },
  ref,
) {
  return (
    <select ref={ref} className={cx(control('h-8.5', className), 'pr-7')} {...rest}>
      {children}
    </select>
  );
});

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1 block text-[12.5px] font-medium text-ink-2">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[12px] text-muted">{hint}</span> : null}
    </label>
  );
}

/**
 * Text input that keeps a local draft and commits on blur or Enter. Used by the
 * editors so each keystroke does not become a saved design version.
 */
export function CommitInput({
  value,
  onCommit,
  className,
  numeric = false,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: string;
  onCommit: (value: string) => void;
  numeric?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft !== null && draft !== value) onCommit(draft);
    setDraft(null);
  };
  useCommitOnUnmount(draft !== null && draft !== value ? () => onCommit(draft) : null);
  return (
    <input
      className={cx(control('h-7.5', className), numeric && 'tabular-nums')}
      inputMode={numeric ? 'decimal' : undefined}
      value={draft ?? value}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          (e.target as HTMLInputElement).blur();
        } else if (e.key === 'Escape') {
          setDraft(null);
          queueMicrotask(() => (e.target as HTMLInputElement).blur());
        }
      }}
      {...rest}
    />
  );
}

/** Numeric field with a short inline label, e.g. `X 120`. */
export function NumberField({
  label,
  value,
  onCommit,
  min,
  max,
  disabled,
  title,
}: {
  label: string;
  value: number | undefined;
  onCommit: (value: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
  title?: string;
}) {
  const id = useId();
  const shown = value === undefined || Number.isNaN(value) ? '' : String(Math.round(value * 100) / 100);
  return (
    <div className="relative" title={title}>
      <label htmlFor={id} className="pointer-events-none absolute top-1/2 left-2 -translate-y-1/2 text-[11.5px] text-muted">
        {label}
      </label>
      <CommitInput
        id={id}
        numeric
        disabled={disabled}
        value={shown}
        style={{ paddingLeft: `${Math.max(22, 12 + label.length * 7)}px` }}
        onCommit={(raw) => {
          let n = Number.parseFloat(raw.replace(',', '.'));
          if (!Number.isFinite(n)) return;
          if (min !== undefined) n = Math.max(min, n);
          if (max !== undefined) n = Math.min(max, n);
          onCommit(n);
        }}
      />
    </div>
  );
}

export function ColorField({
  value,
  onCommit,
  label,
  disabled,
}: {
  value: string | undefined;
  onCommit: (hex: string) => void;
  label: string;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const current = draft ?? value ?? '';
  return (
    <div className="flex items-center gap-1.5">
      <span className="checker relative size-7.5 shrink-0 overflow-hidden rounded-md border border-line-strong">
        <span className="absolute inset-0" style={{ background: isHex(current) ? current : 'transparent' }} />
        <input
          type="color"
          aria-label={label}
          disabled={disabled}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
          value={toHex6(current, '#ffffff')}
          onChange={(e) => {
            const hex = e.target.value.toUpperCase();
            setDraft(hex);
            // The native picker fires continuously while dragging; commit once it settles.
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => {
              onCommit(hex);
              setDraft(null);
            }, 350);
          }}
        />
      </span>
      <CommitInput
        aria-label={`${label} hex value`}
        disabled={disabled}
        value={current}
        placeholder="#000000"
        spellCheck={false}
        className="font-mono text-[12px] uppercase"
        onCommit={(raw) => {
          const hex = raw.trim().startsWith('#') ? raw.trim() : `#${raw.trim()}`;
          if (isHex(hex)) onCommit(hex.toUpperCase());
        }}
      />
    </div>
  );
}

// ---------- feedback ----------
export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cx('size-4 animate-spin text-muted', className)} aria-label="Loading" />;
}

export function LoadingBlock({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-[13px] text-muted" role="status">
      <Spinner /> {label}
    </div>
  );
}

export function ErrorNote({
  error,
  onRetry,
  className,
  compact = false,
}: {
  error: ApiError | null | undefined;
  onRetry?: () => void;
  className?: string;
  compact?: boolean;
}) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className={cx(
        'flex items-start gap-2.5 rounded-md border border-danger/30 bg-danger-soft text-danger',
        compact ? 'px-2.5 py-2 text-[12.5px]' : 'px-3.5 py-3 text-[13px]',
        className,
      )}
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-medium break-words">{error.message}</p>
        {error.hint ? <p className="mt-0.5 break-words text-danger/85">{error.hint}</p> : null}
        {!compact && error.code ? (
          <p className="mt-1 font-mono text-[11px] text-danger/70">
            {error.code}
            {error.status ? ` (HTTP ${error.status})` : ''}
          </p>
        ) : null}
      </div>
      {onRetry ? (
        <button type="button" onClick={onRetry} className="shrink-0 rounded px-1.5 py-0.5 font-medium underline underline-offset-2">
          Try again
        </button>
      ) : null}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-6 py-16 text-center">
      {icon ? <div className="mb-4 flex size-11 items-center justify-center rounded-full bg-ink/6 text-ink-2">{icon}</div> : null}
      <h3 className="font-display text-[17px] font-semibold text-ink">{title}</h3>
      {children ? <p className="mt-1.5 text-[13.5px] text-muted">{children}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

const TONES = {
  neutral: 'bg-ink/7 text-ink-2',
  accent: 'bg-accent-soft text-accent',
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
} as const;

export function Badge({ tone = 'neutral', children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return (
    <span className={cx('inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11.5px] font-medium whitespace-nowrap', TONES[tone])}>
      {children}
    </span>
  );
}

export function ProgressBar({ value, indeterminate = false, tone = 'accent' }: { value: number; indeterminate?: boolean; tone?: 'accent' | 'ok' | 'danger' | 'muted' }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  const fill = tone === 'ok' ? 'bg-ok' : tone === 'danger' ? 'bg-danger' : tone === 'muted' ? 'bg-line-strong' : 'bg-accent';
  return (
    <div
      className="h-1.5 w-full overflow-hidden rounded-full bg-ink/8"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={indeterminate ? undefined : pct}
    >
      {indeterminate ? (
        <div className={cx('indeterminate h-full w-2/5 rounded-full', fill)} />
      ) : (
        <div className={cx('h-full rounded-full transition-[width] duration-300', fill)} style={{ width: `${pct}%` }} />
      )}
    </div>
  );
}

// ---------- overlays ----------
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  width = 'max-w-lg',
  dismissable = true,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
  dismissable?: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const focusable = panel?.querySelector<HTMLElement>('[data-autofocus], input:not([type=hidden]), textarea, select');
    (focusable ?? panel)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissable) {
        e.stopPropagation();
        closeRef.current();
      }
      if (e.key === 'Tab' && panel) {
        const items = Array.from(
          panel.querySelectorAll<HTMLElement>('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'),
        );
        if (!items.length) return;
        const first = items[0]!;
        const last = items[items.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      previous?.focus?.();
    };
  }, [open, dismissable]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/45 p-4 pt-[8vh]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && dismissable) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cx('w-full rounded-xl bg-panel shadow-[0_24px_70px_-12px_rgba(21,23,28,0.45)] outline-none', width)}
      >
        <div className="flex items-start gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="font-display text-[17px] font-semibold">
              {title}
            </h2>
            {description ? <p className="mt-0.5 text-[13px] text-muted">{description}</p> : null}
          </div>
          {dismissable ? (
            <IconButton label="Close" onClick={onClose} className="-mt-1 -mr-2">
              <X className="size-4" />
            </IconButton>
          ) : null}
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer ? <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3.5">{footer}</div> : null}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  onConfirm,
  onClose,
  busy,
  error,
  confirmDisabled,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  confirmDisabled?: boolean;
  onConfirm: () => void;
  onClose: () => void;
  busy?: boolean;
  error?: ApiError | null;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      width="max-w-md"
      footer={
        <>
          <Button onClick={onClose} data-autofocus>
            Cancel
          </Button>
          <Button variant="danger" busy={busy} disabled={confirmDisabled} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="text-[13.5px] text-ink-2">{children}</div>
      <ErrorNote error={error} compact className="mt-3" />
    </Dialog>
  );
}

/** Button with a popover panel that closes on outside click or Escape. */
export function Popover({
  trigger,
  children,
  align = 'left',
  width = 'w-64',
  open: controlled,
  onOpenChange,
}: {
  trigger: (props: { open: boolean; toggle: () => void }) => ReactNode;
  children: ReactNode | ((close: () => void) => ReactNode);
  align?: 'left' | 'right';
  width?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [inner, setInner] = useState(false);
  const open = controlled ?? inner;
  const rootRef = useRef<HTMLDivElement>(null);
  const changeRef = useRef(onOpenChange);
  useEffect(() => {
    changeRef.current = onOpenChange;
  });
  const setOpen = (next: boolean) => {
    setInner(next);
    changeRef.current?.(next);
  };

  useEffect(() => {
    if (!open) return;
    const close = () => {
      setInner(false);
      changeRef.current?.(false);
    };
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      {trigger({ open, toggle: () => setOpen(!open) })}
      {open ? (
        <div
          className={cx(
            'absolute top-full z-40 mt-1.5 rounded-lg border border-line bg-panel p-1.5 shadow-[0_12px_32px_-8px_rgba(21,23,28,0.28)]',
            align === 'right' ? 'right-0' : 'left-0',
            width,
          )}
        >
          {typeof children === 'function' ? children(() => setOpen(false)) : children}
        </div>
      ) : null}
    </div>
  );
}

export function MenuItem({
  children,
  icon,
  danger,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon?: ReactNode; danger?: boolean }) {
  return (
    <button
      type="button"
      className={cx(
        'flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] disabled:opacity-50',
        danger ? 'text-danger hover:bg-danger-soft' : 'text-ink hover:bg-ink/6',
      )}
      {...rest}
    >
      {icon ? <span className="flex size-4 shrink-0 items-center justify-center text-muted">{icon}</span> : null}
      <span className="min-w-0 flex-1">{children}</span>
    </button>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  size = 'md',
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: ReactNode; title?: string }[];
  label: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-md bg-ink/7 p-0.5">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            title={opt.title}
            onClick={() => onChange(opt.value)}
            className={cx(
              'inline-flex items-center justify-center gap-1.5 rounded-[5px] font-medium transition-colors',
              size === 'sm' ? 'h-6 min-w-7 px-2 text-[12px]' : 'h-7 px-3 text-[12.5px]',
              active ? 'bg-panel text-ink shadow-[0_1px_2px_rgba(21,23,28,0.16)]' : 'text-muted hover:text-ink',
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function CopyButton({ text, label = 'Copy', className }: { text: string | (() => string); label?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const copy = async () => {
    const value = typeof text === 'function' ? text() : text;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setFailed(false);
    } catch {
      // Clipboard API can be blocked (insecure origin, permissions); fall back to a hidden textarea.
      const area = document.createElement('textarea');
      area.value = value;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      setCopied(ok);
      setFailed(!ok);
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setCopied(false);
      setFailed(false);
    }, 1800);
  };
  return (
    <Button size="sm" onClick={copy} className={className} icon={copied ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />}>
      {failed ? 'Copy failed' : copied ? 'Copied' : label}
    </Button>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-6">
      <div className="min-w-0">
        <h1 className="font-display text-[26px] leading-tight font-semibold tracking-[-0.01em]">{title}</h1>
        {description ? <p className="mt-1 max-w-[68ch] text-[13.5px] text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export function Page({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="thin-scroll h-full overflow-y-auto">
      <div className={cx('mx-auto px-6 py-7 lg:px-9', wide ? 'max-w-[1500px]' : 'max-w-[1120px]')}>{children}</div>
    </div>
  );
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-2.5 flex items-baseline justify-between gap-4">
      <h2 className="font-display text-[15px] font-semibold">{children}</h2>
      {aside ? <div className="text-[12.5px] text-muted">{aside}</div> : null}
    </div>
  );
}
