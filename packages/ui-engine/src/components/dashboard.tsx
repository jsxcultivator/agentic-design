import type { ReactNode } from 'react';
import { Avatar, Icon, Sparkline, cx } from './primitives';

// ---------------------------------------------------------------- Shell
export interface DashboardNavItem { label: string; icon?: string; active?: boolean; badge?: string }
export interface DashboardShellProps {
  brand: string;
  nav: DashboardNavItem[];
  secondaryNav?: DashboardNavItem[];
  title: string;
  subtitle?: string;
  user?: { name: string; role?: string };
  actions?: { label: string; icon?: string; primary?: boolean }[];
  searchPlaceholder?: string;
  children?: ReactNode;
}
function NavList({ items }: { items: DashboardNavItem[] }) {
  return (
    <ul className="grid gap-0.5">
      {items.map((n) => (
        <li key={n.label}>
          <a href="#" aria-current={n.active ? 'page' : undefined} className={cx('flex min-h-11 items-center gap-3 rounded-ui-sm px-3 py-2 text-sm transition', n.active ? 'bg-brand/10 font-semibold text-brand' : 'text-muted hover:bg-surface2 hover:text-ink')}>
            {n.icon && <Icon name={n.icon} size={18} />}
            <span className="flex-1 truncate">{n.label}</span>
            {n.badge && <span className="rounded-pill bg-surface2 px-2 py-0.5 text-[11px] font-semibold text-ink">{n.badge}</span>}
          </a>
        </li>
      ))}
    </ul>
  );
}
/** Application frame: fixed sidebar on desktop, compact top bar with a disclosure menu on small screens. */
export function DashboardShell({ brand, nav, secondaryNav = [], title, subtitle, user, actions = [], searchPlaceholder = 'Search', children }: DashboardShellProps) {
  return (
    <div className="min-h-screen bg-bg text-ink lg:grid lg:grid-cols-[15.5rem_1fr]">
      <aside className="hidden border-r border-line bg-surface lg:flex lg:flex-col">
        <div className="flex h-16 items-center gap-2.5 px-5">
          <span className="flex size-8 items-center justify-center rounded-ui-sm bg-brand text-sm font-bold text-on-brand">{brand.charAt(0)}</span>
          <span className="display text-lg">{brand}</span>
        </div>
        <nav aria-label="Main" className="flex-1 px-3 py-2"><NavList items={nav} /></nav>
        {secondaryNav.length > 0 && <nav aria-label="Secondary" className="border-t border-line px-3 py-3"><NavList items={secondaryNav} /></nav>}
        {user && (
          <div className="flex items-center gap-3 border-t border-line p-4">
            <Avatar name={user.name} size={36} />
            <div className="min-w-0"><p className="truncate text-sm font-semibold">{user.name}</p>{user.role && <p className="truncate text-xs text-muted">{user.role}</p>}</div>
          </div>
        )}
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-bg/90 px-4 backdrop-blur sm:px-8">
          <details className="group relative lg:hidden">
            <summary className="flex size-10 cursor-pointer list-none items-center justify-center rounded-ui-sm border border-line [&::-webkit-details-marker]:hidden" aria-label="Open navigation"><Icon name="menu" /></summary>
            <div className="absolute left-0 top-12 z-30 w-64 rounded-ui border border-line bg-surface p-3 shadow-lift"><NavList items={[...nav, ...secondaryNav]} /></div>
          </details>
          <label className="hidden h-10 max-w-sm flex-1 items-center gap-2.5 rounded-ui-sm border border-line bg-surface px-3 text-sm text-muted sm:flex">
            <Icon name="search" size={16} /><span className="sr-only">Search</span>
            <input type="search" placeholder={searchPlaceholder} className="w-full bg-transparent text-ink outline-none placeholder:text-muted" />
          </label>
          <div className="ml-auto flex items-center gap-2">
            <button type="button" aria-label="Notifications" className="relative flex size-10 items-center justify-center rounded-ui-sm border border-line bg-surface text-muted">
              <Icon name="bell" size={18} /><span className="absolute right-2.5 top-2.5 size-2 rounded-full bg-accent" />
            </button>
            {user && <Avatar name={user.name} size={36} className="lg:hidden" />}
          </div>
        </header>
        <main className="px-4 py-6 sm:px-8 sm:py-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="display text-2xl sm:text-3xl">{title}</h1>
              {subtitle && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
            </div>
            {actions.length > 0 && (
              <div className="flex gap-2">
                {actions.map((a) => (
                  <button key={a.label} type="button" className={cx('inline-flex h-10 items-center gap-2 rounded-ui-sm px-4 text-sm font-medium', a.primary ? 'bg-brand text-on-brand' : 'border border-line bg-surface')}>
                    {a.icon && <Icon name={a.icon} size={16} />}{a.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="mt-6 grid grid-cols-12 gap-4 sm:gap-5">{children}</div>
        </main>
      </div>
    </div>
  );
}

const SPAN: Record<number, string> = { 3: 'col-span-12 sm:col-span-6 xl:col-span-3', 4: 'col-span-12 lg:col-span-4', 5: 'col-span-12 lg:col-span-5', 6: 'col-span-12 lg:col-span-6', 7: 'col-span-12 lg:col-span-7', 8: 'col-span-12 lg:col-span-8', 12: 'col-span-12' };
/** Grid cell helper: `span` is out of 12 columns on large screens; cells stack on small screens. */
export function Cell({ span = 12, children }: { span?: number; children?: ReactNode }) {
  return <div className={SPAN[span] ?? SPAN[12]}>{children}</div>;
}
function Card({ title, subtitle, action, children, className }: { title?: string; subtitle?: string; action?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cx('h-full rounded-ui border border-line bg-surface p-5 shadow-soft', className)}>
      {(title || action) && (
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>{title && <h2 className="font-semibold">{title}</h2>}{subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}</div>
          {action && <a href="#" className="-my-2.5 flex min-h-11 items-center text-sm font-medium text-brand">{action}</a>}
        </div>
      )}
      {children}
    </section>
  );
}

// ---------------------------------------------------------------- KPI cards
export interface KpiItem { label: string; value: string; delta?: string; trend?: 'up' | 'down' | 'flat'; spark?: number[]; icon?: string }
export interface KpiCardsProps { items: KpiItem[] }
export function KpiCards({ items }: KpiCardsProps) {
  return (
    <div className={cx('grid gap-4 sm:grid-cols-2 sm:gap-5', items.length >= 4 ? 'xl:grid-cols-4' : 'xl:grid-cols-3')}>
      {items.map((k) => (
        <section key={k.label} className="rounded-ui border border-line bg-surface p-5 shadow-soft">
          <div className="flex items-center justify-between text-sm text-muted"><h2>{k.label}</h2>{k.icon && <Icon name={k.icon} size={18} />}</div>
          <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{k.value}</p>
          <div className="mt-3 flex items-end justify-between gap-4">
            {k.delta && (
              <p className={cx('flex items-center gap-1 text-sm font-medium', k.trend === 'down' ? 'text-danger' : k.trend === 'flat' ? 'text-muted' : 'text-success')}>
                <Icon name={k.trend === 'down' ? 'trending-down' : 'trending-up'} size={16} />{k.delta}
              </p>
            )}
            {k.spark && <div className="h-9 w-24"><Sparkline data={k.spark} height={36} width={96} area={false} /></div>}
          </div>
        </section>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- Charts
export interface ChartCardProps { title: string; subtitle?: string; kind?: 'line' | 'bar'; labels: string[]; series: { name: string; data: number[] }[]; unit?: string }
const SERIES = ['var(--color-brand)', 'var(--color-accent)', 'var(--color-muted)'];
export function ChartCard({ title, subtitle, kind = 'line', labels, series, unit = '' }: ChartCardProps) {
  const W = 640, H = 260, pl = 44, pr = 10, pt = 10, pb = 28;
  const all = series.flatMap((s) => s.data);
  const max = Math.max(1, ...all), step = niceStep(max / 4), top = Math.ceil(max / step) * step;
  const x = (i: number, n: number) => pl + (n <= 1 ? 0 : (i / (n - 1)) * (W - pl - pr));
  const y = (v: number) => pt + (1 - v / top) * (H - pt - pb);
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const n = labels.length, band = (W - pl - pr) / Math.max(1, n);
  return (
    <Card title={title} subtitle={subtitle}>
      <div className="mb-3 flex flex-wrap gap-4 text-xs text-muted">
        {series.map((s, i) => <span key={s.name} className="flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: SERIES[i % 3] }} />{s.name}</span>)}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${title} chart`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pl} x2={W - pr} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeWidth="1" />
            <text x={pl - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--color-muted)">{fmt(t)}{unit}</text>
          </g>
        ))}
        {labels.map((l, i) => (n <= 8 || i % Math.ceil(n / 8) === 0) && (
          <text key={l + i} x={kind === 'bar' ? pl + band * (i + 0.5) : x(i, n)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--color-muted)">{l}</text>
        ))}
        {kind === 'bar'
          ? series.map((s, si) => s.data.map((v, i) => {
            const bw = Math.min(28, (band * 0.7) / series.length);
            const bx = pl + band * (i + 0.5) - (bw * series.length) / 2 + si * bw;
            return <rect key={`${si}-${i}`} x={bx + 1} y={y(v)} width={bw - 2} height={Math.max(0, H - pb - y(v))} rx="3" fill={SERIES[si % 3]} />;
          }))
          : series.map((s, si) => {
            const d = s.data.map((v, i) => `${i ? 'L' : 'M'}${x(i, s.data.length).toFixed(1)} ${y(v).toFixed(1)}`).join(' ');
            return (
              <g key={s.name}>
                {si === 0 && <path d={`${d} L${x(s.data.length - 1, s.data.length)} ${H - pb} L${pl} ${H - pb} Z`} fill={SERIES[0]} opacity="0.1" />}
                <path d={d} fill="none" stroke={SERIES[si % 3]} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={si > 0 ? '5 5' : undefined} />
              </g>
            );
          })}
      </svg>
    </Card>
  );
}
function niceStep(raw: number) { const p = 10 ** Math.floor(Math.log10(Math.max(raw, 1e-9))); const f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }
function fmt(v: number) { return v >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${+(v / 1e3).toFixed(1)}k` : String(+v.toFixed(1)); }

export interface DonutCardProps { title: string; subtitle?: string; total?: string; totalLabel?: string; segments: { label: string; value: number }[] }
export function DonutCard({ title, subtitle, total, totalLabel, segments }: DonutCardProps) {
  const sum = segments.reduce((s, x) => s + x.value, 0) || 1;
  const C = 2 * Math.PI * 42;
  const shades = ['var(--color-brand)', 'var(--color-accent)', 'var(--color-brand-300)', 'var(--color-brand-800)', 'var(--color-line)'];
  let offset = 0;
  return (
    <Card title={title} subtitle={subtitle}>
      <div className="flex flex-wrap items-center gap-6">
        <div className="relative size-40 shrink-0">
          <svg viewBox="0 0 100 100" className="size-full -rotate-90" role="img" aria-label={`${title} breakdown`}>
            {segments.map((s, i) => {
              const len = (s.value / sum) * C;
              const el = <circle key={s.label} cx="50" cy="50" r="42" fill="none" stroke={shades[i % shades.length]} strokeWidth="12" strokeDasharray={`${Math.max(0, len - 1.5)} ${C}`} strokeDashoffset={-offset} />;
              offset += len;
              return el;
            })}
          </svg>
          {total && <div className="absolute inset-0 flex flex-col items-center justify-center"><span className="text-2xl font-semibold tracking-tight">{total}</span>{totalLabel && <span className="text-xs text-muted">{totalLabel}</span>}</div>}
        </div>
        <ul className="grid min-w-40 flex-1 gap-2.5 text-sm">
          {segments.map((s, i) => (
            <li key={s.label} className="flex items-center gap-2.5">
              <span className="size-2.5 rounded-full" style={{ background: shades[i % shades.length] }} />
              <span className="flex-1 text-muted">{s.label}</span>
              <span className="font-medium tabular-nums">{Math.round((s.value / sum) * 100)}%</span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------- Table / lists
export interface DataTableProps {
  title: string; subtitle?: string; action?: string;
  columns: { key: string; label: string; align?: 'left' | 'right'; kind?: 'text' | 'status' | 'user' | 'strong' }[];
  rows: Record<string, string>[];
}
const STATUS: Record<string, string> = { paid: 'bg-success/12 text-success', active: 'bg-success/12 text-success', completed: 'bg-success/12 text-success', healthy: 'bg-success/12 text-success', pending: 'bg-warning/15 text-warning', trial: 'bg-warning/15 text-warning', review: 'bg-warning/15 text-warning', failed: 'bg-danger/12 text-danger', overdue: 'bg-danger/12 text-danger', churned: 'bg-danger/12 text-danger', 'at risk': 'bg-danger/12 text-danger' };
export function DataTable({ title, subtitle, action, columns, rows }: DataTableProps) {
  return (
    <Card title={title} subtitle={subtitle} action={action} className="overflow-hidden">
      <div className="-mx-5 -mb-5 overflow-x-auto">
        <table className="w-full min-w-[34rem] text-sm">
          <thead>
            <tr className="border-y border-line bg-surface2/60 text-left text-xs text-muted">
              {columns.map((c) => <th key={c.key} scope="col" className={cx('px-5 py-2.5 font-medium', c.align === 'right' && 'text-right')}>{c.label}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r, i) => (
              <tr key={i}>
                {columns.map((c) => (
                  <td key={c.key} className={cx('px-5 py-3.5', c.align === 'right' && 'text-right tabular-nums', c.kind === 'strong' && 'font-semibold')}>
                    {c.kind === 'status' ? <span className={cx('rounded-pill px-2.5 py-1 text-xs font-medium capitalize', STATUS[(r[c.key] ?? '').toLowerCase()] ?? 'bg-surface2 text-muted')}>{r[c.key]}</span>
                      : c.kind === 'user' ? <span className="flex items-center gap-3"><Avatar name={r[c.key] ?? '?'} size={28} /><span className="font-medium">{r[c.key]}</span></span>
                        : r[c.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export interface ActivityListProps { title: string; action?: string; items: { title: string; text?: string; time?: string; icon?: string }[] }
export function ActivityList({ title, action, items }: ActivityListProps) {
  return (
    <Card title={title} action={action}>
      <ul className="grid gap-4">
        {items.map((a) => (
          <li key={a.title + a.time} className="flex gap-3">
            <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-surface2 text-muted"><Icon name={a.icon ?? 'activity'} size={16} /></span>
            <div className="min-w-0 flex-1"><p className="text-sm font-medium">{a.title}</p>{a.text && <p className="truncate text-sm text-muted">{a.text}</p>}</div>
            {a.time && <time className="shrink-0 text-xs text-muted">{a.time}</time>}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export interface ProgressListProps { title: string; subtitle?: string; items: { label: string; value: number; display?: string }[] }
export function ProgressList({ title, subtitle, items }: ProgressListProps) {
  return (
    <Card title={title} subtitle={subtitle}>
      <ul className="grid gap-4">
        {items.map((p) => (
          <li key={p.label}>
            <div className="flex justify-between text-sm"><span>{p.label}</span><span className="font-medium tabular-nums">{p.display ?? `${p.value}%`}</span></div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface2" role="progressbar" aria-valuenow={p.value} aria-valuemin={0} aria-valuemax={100} aria-label={p.label}>
              <div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, Math.max(0, p.value))}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
