import type { ReactNode } from 'react';
import { ICONS } from './icons';

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');

export interface IconProps { name: string; size?: number; className?: string; strokeWidth?: number }
/** Stroke icon from the bundled Lucide subset. Unknown names render a neutral dot. */
export function Icon({ name, size = 20, className, strokeWidth = 1.75 }: IconProps) {
  const body = ICONS[name] ?? ICONS.circle;
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={cx('shrink-0', className)}
      dangerouslySetInnerHTML={{ __html: body }}
    />
  );
}

export interface Action { label: string; href?: string }

export function Button({ label, href = '#', kind = 'primary', size = 'md', className }: Action & { kind?: 'primary' | 'secondary' | 'ghost' | 'inverse'; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const sizes = { sm: 'h-9 px-4 text-sm', md: 'h-11 px-5 text-[15px]', lg: 'h-13 px-7 text-base' };
  const kinds = {
    primary: 'bg-brand text-on-brand hover:brightness-110',
    secondary: 'border border-line bg-surface text-ink hover:border-ink/40',
    ghost: 'text-ink hover:bg-ink/5',
    inverse: 'bg-ink text-bg hover:opacity-90',
  };
  return (
    <a href={href} className={cx('inline-flex items-center justify-center gap-2 rounded-pill font-medium whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand', sizes[size], kinds[kind], className)}>
      {label}
    </a>
  );
}

export function Container({ children, className, narrow }: { children: ReactNode; className?: string; narrow?: boolean }) {
  return <div className={cx('mx-auto w-full px-5 sm:px-8', narrow ? 'max-w-3xl' : 'max-w-6xl', className)}>{children}</div>;
}

export function SectionHeading({ title, text, align = 'left', className }: { title?: string; text?: string; align?: 'left' | 'center'; className?: string }) {
  if (!title && !text) return null;
  return (
    <div className={cx('max-w-2xl', align === 'center' && 'mx-auto text-center', className)}>
      {title && <h2 className="display text-3xl leading-[1.1] text-balance sm:text-4xl md:text-[2.75rem]">{title}</h2>}
      {text && <p className="mt-4 text-lg leading-relaxed text-muted text-pretty">{text}</p>}
    </div>
  );
}

export type VisualKind = 'orbits' | 'bars' | 'blobs' | 'grid' | 'arcs' | 'stack';
/** Abstract, theme-coloured SVG art used wherever a design needs imagery but no asset was supplied. */
export function Visual({ kind = 'orbits', image, alt = '', className }: { kind?: VisualKind; image?: string; alt?: string; className?: string }) {
  if (image) return <img src={image} alt={alt} className={cx('h-full w-full object-cover', className)} />;
  const common = { viewBox: '0 0 400 300', preserveAspectRatio: 'xMidYMid slice', role: 'img' as const, 'aria-label': alt || 'Abstract illustration', className: cx('h-full w-full', className) };
  switch (kind) {
    case 'bars':
      return (
        <svg {...common}>
          <rect width="400" height="300" fill="var(--color-surface2)" />
          {[70, 120, 95, 160, 135, 205, 180].map((h, i) => (
            <rect key={i} x={40 + i * 48} y={260 - h} width="30" height={h} rx="4" fill={i === 5 ? 'var(--color-accent)' : 'var(--color-brand)'} opacity={i === 5 ? 1 : 0.35 + i * 0.09} />
          ))}
          <path d="M40 150 C120 130 150 90 215 96 S320 40 368 34" fill="none" stroke="var(--color-ink)" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'blobs':
      return (
        <svg {...common}>
          <rect width="400" height="300" fill="var(--color-surface2)" />
          <path d="M92 60c58-34 150-18 172 44s-10 128-78 142S52 216 40 150s-6-56 52-90z" fill="var(--color-brand)" />
          <path d="M250 120c44-22 104-4 118 40s-18 96-66 104-90-28-96-70 0-52 44-74z" fill="var(--color-accent)" opacity="0.9" />
          <circle cx="150" cy="118" r="26" fill="var(--color-bg)" />
        </svg>
      );
    case 'grid':
      return (
        <svg {...common}>
          <rect width="400" height="300" fill="var(--color-surface2)" />
          {Array.from({ length: 48 }, (_, i) => {
            const x = i % 8, y = Math.floor(i / 8), on = (x * 7 + y * 13) % 5 === 0, hot = (x * 3 + y * 5) % 11 === 0;
            return <rect key={i} x={22 + x * 46} y={16 + y * 46} width="36" height="36" rx="6" fill={hot ? 'var(--color-accent)' : 'var(--color-brand)'} opacity={hot ? 1 : on ? 0.85 : 0.14} />;
          })}
        </svg>
      );
    case 'arcs':
      return (
        <svg {...common}>
          <rect width="400" height="300" fill="var(--color-brand)" />
          {[240, 180, 120, 60].map((r, i) => <circle key={r} cx="400" cy="300" r={r} fill={i % 2 ? 'var(--color-accent)' : 'var(--color-on-brand)'} opacity={i % 2 ? 1 : 0.16 + i * 0.05} />)}
          <circle cx="92" cy="84" r="34" fill="var(--color-on-brand)" opacity="0.92" />
        </svg>
      );
    case 'stack':
      return (
        <svg {...common}>
          <rect width="400" height="300" fill="var(--color-surface2)" />
          {[0, 1, 2, 3].map((i) => <rect key={i} x={70 + i * 34} y={44 + i * 36} width="190" height="124" rx="12" fill="var(--color-brand)" opacity={0.2 + i * 0.26} />)}
          <circle cx="330" cy="70" r="22" fill="var(--color-accent)" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <rect width="400" height="300" fill="var(--color-surface2)" />
          {[130, 96, 62].map((r) => <circle key={r} cx="200" cy="150" r={r} fill="none" stroke="var(--color-ink)" strokeOpacity="0.18" strokeWidth="1.5" />)}
          <circle cx="200" cy="150" r="30" fill="var(--color-ink)" />
          <circle cx="292" cy="58" r="13" fill="var(--color-brand)" />
          <circle cx="110" cy="198" r="9" fill="var(--color-accent)" />
          <circle cx="262" cy="150" r="6" fill="var(--color-brand)" />
        </svg>
      );
  }
}

/** Tiny line/area chart. Pure SVG so it renders identically on server and client. */
export function Sparkline({ data, width = 320, height = 120, area = true, className }: { data: number[]; width?: number; height?: number; area?: boolean; className?: string }) {
  const pts = data.length > 1 ? data : [0, 0];
  const min = Math.min(...pts), max = Math.max(...pts), span = max - min || 1;
  const xy = pts.map((v, i) => [(i / (pts.length - 1)) * width, height - 6 - ((v - min) / span) * (height - 12)] as const);
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className={cx('h-full w-full', className)} role="img" aria-label="Trend chart">
      {area && <path d={`${line} L${width} ${height} L0 ${height} Z`} fill="var(--color-brand)" opacity="0.12" />}
      <path d={line} fill="none" stroke="var(--color-brand)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function Avatar({ name, size = 40, className }: { name: string; size?: number; className?: string }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return (
    <span className={cx('inline-flex shrink-0 items-center justify-center rounded-full bg-brand/15 font-semibold text-brand', className)} style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden="true">
      {initials}
    </span>
  );
}

/** Stylised product window used as a hero visual for software products. */
export function AppPreview({ title = 'Overview', className }: { title?: string; className?: string }) {
  const rows = [['Organic search', '48%', 'w-[48%]'], ['Referrals', '27%', 'w-[27%]'], ['Direct', '16%', 'w-[16%]'], ['Email', '9%', 'w-[9%]']];
  return (
    <div className={cx('overflow-hidden rounded-ui-lg border border-line bg-surface shadow-lift', className)} role="img" aria-label={`${title} product preview`}>
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <span className="size-2.5 rounded-full bg-line" /><span className="size-2.5 rounded-full bg-line" /><span className="size-2.5 rounded-full bg-line" />
        <span className="ml-3 text-xs font-medium text-muted">{title}</span>
      </div>
      <div className="grid grid-cols-[auto_1fr]">
        <div className="hidden w-36 flex-col gap-1 border-r border-line p-3 sm:flex">
          {['Overview', 'Reports', 'Audiences', 'Alerts'].map((l, i) => (
            <span key={l} className={cx('rounded-ui-sm px-2.5 py-1.5 text-xs', i === 0 ? 'bg-brand/10 font-semibold text-brand' : 'text-muted')}>{l}</span>
          ))}
        </div>
        <div className="grid gap-3 p-4">
          <div className="grid grid-cols-3 gap-3">
            {[['Revenue', '$84.2k', '+12.4%'], ['Active users', '18,930', '+8.1%'], ['Churn', '1.9%', '-0.4%']].map(([l, v, d]) => (
              <div key={l} className="rounded-ui-sm border border-line p-3">
                <p className="truncate text-[11px] text-muted">{l}</p>
                <p className="mt-1 text-lg font-semibold tracking-tight">{v}</p>
                <p className="text-[11px] font-medium text-success">{d}</p>
              </div>
            ))}
          </div>
          <div className="rounded-ui-sm border border-line p-3">
            <div className="flex items-baseline justify-between"><p className="text-xs font-medium">Weekly revenue</p><p className="text-[11px] text-muted">Last 12 weeks</p></div>
            <div className="mt-2 h-24"><Sparkline data={[22, 26, 24, 31, 30, 38, 36, 44, 41, 52, 49, 61]} /></div>
          </div>
          <div className="grid gap-2 rounded-ui-sm border border-line p-3">
            {rows.map(([l, v, w]) => (
              <div key={l} className="grid grid-cols-[7rem_1fr_2.5rem] items-center gap-3 text-[11px]">
                <span className="truncate text-muted">{l}</span>
                <span className="h-1.5 rounded-full bg-surface2"><span className={cx('block h-full rounded-full bg-brand', w)} /></span>
                <span className="text-right font-medium">{v}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
