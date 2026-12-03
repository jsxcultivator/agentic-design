import type { ReactNode } from 'react';
import { Avatar, Icon, Sparkline, Visual, type VisualKind, cx } from './primitives';

export type Platform = 'ios' | 'android';
export interface TabItem { label: string; icon: string; active?: boolean }

// ---------------------------------------------------------------- Screen shell
export interface MobileScreenProps { platform?: Platform; tabs?: TabItem[]; children?: ReactNode; padded?: boolean }
/** One phone screen (390x844 design frame): status bar, scrollable content, optional tab bar. */
export function MobileScreen({ platform = 'ios', tabs = [], children, padded = true }: MobileScreenProps) {
  return (
    <div className="relative mx-auto flex h-[844px] w-full max-w-[430px] flex-col overflow-hidden bg-bg font-sans text-ink antialiased">
      <div className={cx('flex shrink-0 items-center justify-between px-7 text-[15px] font-semibold', platform === 'ios' ? 'h-12 pt-2' : 'h-9 text-[13px]')} aria-hidden="true">
        <span>9:41</span>
        <span className="flex items-center gap-1.5"><Icon name="signal" size={16} /><Icon name="wifi" size={16} /><Icon name="battery-full" size={20} /></span>
      </div>
      <div className={cx('flex min-h-0 flex-1 flex-col gap-5 overflow-hidden pb-5', padded && 'px-5')}>{children}</div>
      {tabs.length > 0 && (
        <nav aria-label="Tabs" className={cx('grid shrink-0 border-t border-line bg-surface px-2', platform === 'ios' ? 'pb-6 pt-2' : 'py-2.5')} style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
          {tabs.map((t) => (
            <a key={t.label} href="#" aria-current={t.active ? 'page' : undefined} className={cx('flex flex-col items-center gap-1 text-[11px] font-medium', t.active ? 'text-brand' : 'text-muted')}>
              <span className={cx('flex h-8 items-center justify-center', platform === 'android' && 'w-16 rounded-full', platform === 'android' && t.active && 'bg-brand/15')}><Icon name={t.icon} size={22} /></span>
              {t.label}
            </a>
          ))}
        </nav>
      )}
      {platform === 'ios' && <div className="pointer-events-none absolute inset-x-0 bottom-2 mx-auto h-1 w-32 rounded-full bg-ink/80" aria-hidden="true" />}
    </div>
  );
}

// ---------------------------------------------------------------- Header
export interface MHeaderProps { platform?: Platform; title: string; subtitle?: string; back?: boolean; action?: string; large?: boolean; avatar?: string }
export function MHeader({ platform = 'ios', title, subtitle, back, action, large, avatar }: MHeaderProps) {
  if (large) {
    return (
      <header className="flex items-center justify-between gap-4 pt-2">
        <div className="min-w-0">{subtitle && <p className="text-sm text-muted">{subtitle}</p>}<h1 className="display truncate text-[28px] leading-tight">{title}</h1></div>
        {avatar ? <Avatar name={avatar} size={44} /> : action && <button type="button" aria-label={action} className="flex size-11 items-center justify-center rounded-full bg-surface2"><Icon name={action} /></button>}
      </header>
    );
  }
  return (
    <header className="grid h-11 grid-cols-[2.75rem_1fr_2.75rem] items-center">
      {back ? <button type="button" aria-label="Back" className="flex size-11 items-center justify-center rounded-full bg-surface2"><Icon name={platform === 'ios' ? 'chevron-left' : 'arrow-left'} /></button> : <span />}
      <h1 className={cx('truncate text-[17px] font-semibold', platform === 'ios' ? 'text-center' : 'pl-2')}>{title}</h1>
      {action ? <button type="button" aria-label={action} className="flex size-11 items-center justify-center rounded-full bg-surface2"><Icon name={action} /></button> : <span />}
    </header>
  );
}

function PrimaryButton({ label, kind = 'primary' }: { label: string; kind?: 'primary' | 'secondary' | 'text' }) {
  return (
    <button type="button" className={cx('h-14 w-full rounded-pill text-[17px] font-semibold', kind === 'primary' ? 'bg-brand text-on-brand' : kind === 'secondary' ? 'border border-line bg-surface' : 'h-11 text-brand')}>
      {label}
    </button>
  );
}
export interface MButtonProps { label: string; kind?: 'primary' | 'secondary' | 'text' }
export function MButton(props: MButtonProps) { return <div className="mt-auto"><PrimaryButton {...props} /></div>; }

// ---------------------------------------------------------------- Onboarding
export interface MOnboardingProps { visual?: VisualKind; image?: string; title: string; text: string; step?: number; steps?: number; primary: string; secondary?: string }
export function MOnboarding({ visual = 'arcs', image, title, text, step = 1, steps = 3, primary, secondary }: MOnboardingProps) {
  return (
    <div className="flex flex-1 flex-col">
      <div className="mx-auto aspect-square w-full overflow-hidden rounded-ui-lg"><Visual kind={visual} image={image} alt="" /></div>
      <div className="mt-8 flex gap-1.5" role="img" aria-label={`Step ${step} of ${steps}`}>
        {Array.from({ length: steps }, (_, i) => <span key={i} className={cx('h-1.5 rounded-full', i + 1 === step ? 'w-8 bg-brand' : 'w-1.5 bg-line')} />)}
      </div>
      <h1 className="display mt-6 text-[32px] leading-[1.1] text-balance">{title}</h1>
      <p className="mt-3 text-[17px] leading-relaxed text-muted">{text}</p>
      <div className="mt-auto grid gap-2 pt-6"><PrimaryButton label={primary} />{secondary && <PrimaryButton label={secondary} kind="text" />}</div>
    </div>
  );
}

// ---------------------------------------------------------------- Forms
export interface MField { label: string; placeholder?: string; value?: string; type?: 'text' | 'email' | 'password' | 'tel'; icon?: string }
export interface MFormProps { title?: string; text?: string; fields: MField[]; primary: string; link?: string; alternatives?: string[]; footnote?: string; footnoteAction?: string }
export function MForm({ title, text, fields, primary, link, alternatives = [], footnote, footnoteAction }: MFormProps) {
  return (
    <form className="flex flex-1 flex-col">
      {title && <h1 className="display mt-4 text-[32px] leading-[1.1]">{title}</h1>}
      {text && <p className="mt-2 text-[17px] leading-relaxed text-muted">{text}</p>}
      <div className="mt-7 grid gap-4">
        {fields.map((f) => (
          <label key={f.label} className="grid gap-1.5 text-sm font-medium">
            {f.label}
            <span className="flex h-14 items-center gap-3 rounded-ui border border-line bg-surface px-4 focus-within:border-brand">
              {f.icon && <Icon name={f.icon} size={20} className="text-muted" />}
              <input type={f.type ?? 'text'} placeholder={f.placeholder} defaultValue={f.value} className="w-full bg-transparent text-[17px] font-normal outline-none placeholder:text-muted" />
              {f.type === 'password' && <Icon name="eye-off" size={20} className="text-muted" />}
            </span>
          </label>
        ))}
      </div>
      {link && <a href="#" className="-mb-2 flex min-h-11 items-center self-end text-sm font-medium text-brand">{link}</a>}
      <div className="mt-7 grid gap-3">
        <PrimaryButton label={primary} />
        {alternatives.map((a) => <PrimaryButton key={a} label={a} kind="secondary" />)}
      </div>
      {footnote && <p className="mt-auto pt-6 text-center text-[15px] text-muted">{footnote} {footnoteAction && <a href="#" className="font-semibold text-brand">{footnoteAction}</a>}</p>}
    </form>
  );
}

// ---------------------------------------------------------------- Money
export interface MBalanceProps { label: string; amount: string; delta?: string; note?: string; actions?: { label: string; icon: string }[] }
export function MBalance({ label, amount, delta, note, actions = [] }: MBalanceProps) {
  return (
    <section className="relative shrink-0 overflow-hidden rounded-ui-lg bg-brand p-6 text-on-brand">
      <div className="absolute -right-10 -top-14 size-44 rounded-full bg-on-brand/10" aria-hidden="true" />
      <div className="absolute -bottom-20 right-16 size-40 rounded-full bg-accent/35" aria-hidden="true" />
      <div className="relative">
        <p className="text-sm font-medium">{label}</p>
        <p className="mt-1.5 text-[38px] font-semibold leading-none tracking-tight tabular-nums">{amount}</p>
        {(delta || note) && <p className="mt-3 text-sm"><span className="font-semibold">{delta}</span> <span>{note}</span></p>}
        {actions.length > 0 && (
          <div className="mt-6 grid gap-2" style={{ gridTemplateColumns: `repeat(${actions.length}, minmax(0, 1fr))` }}>
            {actions.map((a) => <button key={a.label} type="button" className="flex h-12 items-center justify-center gap-2 rounded-pill bg-on-brand/15 text-sm font-semibold"><Icon name={a.icon} size={18} />{a.label}</button>)}
          </div>
        )}
      </div>
    </section>
  );
}

export interface MQuickActionsProps { items: { label: string; icon: string }[] }
export function MQuickActions({ items }: MQuickActionsProps) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(4, items.length)}, minmax(0, 1fr))` }}>
      {items.map((a) => (
        <button key={a.label} type="button" className="flex flex-col items-center gap-2 text-xs font-medium">
          <span className="flex size-14 items-center justify-center rounded-ui bg-surface2 text-brand"><Icon name={a.icon} size={22} /></span>{a.label}
        </button>
      ))}
    </div>
  );
}

export interface MListItem { title: string; subtitle?: string; value?: string; tone?: 'positive' | 'negative' | 'neutral'; icon?: string; avatar?: boolean; meta?: string }
export interface MListProps { title?: string; action?: string; items: MListItem[]; card?: boolean }
export function MList({ title, action, items, card }: MListProps) {
  return (
    <section>
      {title && <div className="mb-2 flex items-center justify-between"><h2 className="text-[17px] font-semibold">{title}</h2>{action && <a href="#" className="-my-3 flex min-h-11 items-center text-sm font-medium text-brand">{action}</a>}</div>}
      <ul className={cx('divide-y divide-line', card && 'rounded-ui border border-line bg-surface px-4')}>
        {items.map((it) => (
          <li key={it.title + (it.subtitle ?? '')} className="flex min-h-16 items-center gap-3.5 py-3">
            {it.avatar ? <Avatar name={it.title} size={44} /> : it.icon && <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface2 text-ink"><Icon name={it.icon} size={20} /></span>}
            <div className="min-w-0 flex-1"><p className="truncate text-[15px] font-medium">{it.title}</p>{it.subtitle && <p className="truncate text-sm text-muted">{it.subtitle}</p>}</div>
            <div className="shrink-0 text-right">
              {it.value && <p className={cx('text-[15px] font-semibold tabular-nums', it.tone === 'positive' && 'text-success', it.tone === 'negative' && 'text-ink')}>{it.value}</p>}
              {it.meta && <p className="text-xs text-muted">{it.meta}</p>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export interface MCardProps { issuer: string; number: string; holder: string; expires: string; network?: string; tone?: 'brand' | 'ink' }
export function MCard({ issuer, number, holder, expires, network = 'VISA', tone = 'ink' }: MCardProps) {
  return (
    <section aria-label={`${issuer} card ending ${number.slice(-4)}`} className={cx('relative flex aspect-[1.586] shrink-0 flex-col justify-between overflow-hidden rounded-ui-lg p-6 shadow-lift', tone === 'brand' ? 'bg-brand text-on-brand' : 'bg-ink text-bg')}>
      <div className="absolute -right-16 -top-16 size-56 rounded-full border-[28px] border-current opacity-10" aria-hidden="true" />
      <div className="flex items-center justify-between"><span className="display text-xl">{issuer}</span><Icon name="wifi" className="rotate-90 opacity-80" /></div>
      <p className="font-mono text-[19px] tracking-[0.14em]">{number}</p>
      <div className="flex items-end justify-between text-xs">
        <div><p className="opacity-65">Card holder</p><p className="mt-0.5 text-sm font-semibold">{holder}</p></div>
        <div><p className="opacity-65">Expires</p><p className="mt-0.5 text-sm font-semibold">{expires}</p></div>
        <span className="text-lg font-bold italic tracking-tight">{network}</span>
      </div>
    </section>
  );
}

export interface MChartProps { title: string; value: string; note?: string; data: number[]; labels?: string[] }
export function MChart({ title, value, note, data, labels = [] }: MChartProps) {
  return (
    <section className="rounded-ui-lg border border-line bg-surface p-5">
      <p className="text-sm text-muted">{title}</p>
      <p className="mt-1 text-[28px] font-semibold leading-tight tracking-tight tabular-nums">{value}</p>
      {note && <p className="text-sm font-medium text-success">{note}</p>}
      <div className="mt-3 h-28"><Sparkline data={data} height={112} /></div>
      {labels.length > 0 && <div className="mt-2 flex justify-between text-xs text-muted">{labels.map((l) => <span key={l}>{l}</span>)}</div>}
    </section>
  );
}

export interface MDetailProps { icon?: string; amount?: string; title?: string; status?: string; rows: { label: string; value: string }[] }
export function MDetail({ icon = 'receipt', amount, title, status, rows }: MDetailProps) {
  return (
    <section>
      <div className="flex flex-col items-center pt-2 text-center">
        <span className="flex size-16 items-center justify-center rounded-full bg-surface2"><Icon name={icon} size={28} /></span>
        {amount && <p className="mt-4 text-[38px] font-semibold leading-none tracking-tight tabular-nums">{amount}</p>}
        {title && <p className="mt-2 text-[17px] text-muted">{title}</p>}
        {status && <span className="mt-3 rounded-pill bg-success/12 px-3 py-1 text-sm font-medium text-success">{status}</span>}
      </div>
      <dl className="mt-7 divide-y divide-line rounded-ui border border-line bg-surface px-4">
        {rows.map((r) => <div key={r.label} className="flex min-h-13 items-center justify-between gap-4 py-3 text-[15px]"><dt className="text-muted">{r.label}</dt><dd className="text-right font-medium">{r.value}</dd></div>)}
      </dl>
    </section>
  );
}

export interface MKeypadProps { recipient?: { name: string; detail: string }; label: string; amount: string; note?: string; primary: string }
export function MKeypad({ recipient, label, amount, note, primary }: MKeypadProps) {
  return (
    <div className="flex flex-1 flex-col">
      {recipient && (
        <div className="flex items-center gap-3 rounded-ui border border-line bg-surface p-3.5">
          <Avatar name={recipient.name} size={44} />
          <div className="min-w-0 flex-1"><p className="truncate font-semibold">{recipient.name}</p><p className="truncate text-sm text-muted">{recipient.detail}</p></div>
          <Icon name="chevron-right" className="text-muted" />
        </div>
      )}
      <div className="py-7 text-center">
        <p className="text-sm text-muted">{label}</p>
        <p className="mt-2 text-[52px] font-semibold leading-none tracking-tight tabular-nums">{amount}</p>
        {note && <p className="mt-3 text-sm text-muted">{note}</p>}
      </div>
      <div className="grid grid-cols-3 gap-y-1 text-center text-2xl font-medium" role="group" aria-label="Number pad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'].map((k) => (
          <button key={k} type="button" aria-label={k === 'del' ? 'Delete' : k} className="flex h-14 items-center justify-center rounded-ui active:bg-surface2">{k === 'del' ? <Icon name="arrow-left" /> : k}</button>
        ))}
      </div>
      <div className="mt-auto pt-4"><PrimaryButton label={primary} /></div>
    </div>
  );
}

// ---------------------------------------------------------------- Profile / settings
export interface MProfileProps { name: string; detail?: string; stats?: { label: string; value: string }[]; action?: string }
export function MProfile({ name, detail, stats = [], action }: MProfileProps) {
  return (
    <section className="flex flex-col items-center text-center">
      <Avatar name={name} size={88} />
      <h1 className="display mt-4 text-2xl">{name}</h1>
      {detail && <p className="mt-1 text-[15px] text-muted">{detail}</p>}
      {action && <button type="button" className="mt-4 h-11 rounded-pill border border-line bg-surface px-6 text-sm font-semibold">{action}</button>}
      {stats.length > 0 && (
        <dl className="mt-6 grid w-full divide-x divide-line rounded-ui border border-line bg-surface py-4" style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }}>
          {stats.map((s) => <div key={s.label}><dd className="text-xl font-semibold tabular-nums">{s.value}</dd><dt className="mt-0.5 text-xs text-muted">{s.label}</dt></div>)}
        </dl>
      )}
    </section>
  );
}

export interface MSettingsItem { label: string; icon?: string; value?: string; toggle?: boolean; danger?: boolean }
export interface MSettingsProps { groups: { title?: string; items: MSettingsItem[] }[] }
export function MSettings({ groups }: MSettingsProps) {
  return (
    <div className="grid gap-5">
      {groups.map((g, gi) => (
        <section key={g.title ?? gi}>
          {g.title && <h2 className="mb-2 px-1 text-sm font-medium text-muted">{g.title}</h2>}
          <ul className="divide-y divide-line rounded-ui border border-line bg-surface">
            {g.items.map((it) => (
              <li key={it.label} className={cx('flex min-h-14 items-center gap-3.5 px-4 text-[16px]', it.danger && 'text-danger')}>
                {it.icon && <Icon name={it.icon} size={20} className={it.danger ? '' : 'text-muted'} />}
                <span className="flex-1">{it.label}</span>
                {it.value && <span className="text-[15px] text-muted">{it.value}</span>}
                {it.toggle !== undefined
                  ? <span role="switch" aria-checked={it.toggle} aria-label={it.label} className={cx('flex h-7 w-12 items-center rounded-full p-0.5', it.toggle ? 'justify-end bg-brand' : 'bg-line')}><span className="size-6 rounded-full bg-white shadow-soft" /></span>
                  : !it.danger && <Icon name="chevron-right" size={18} className="text-muted" />}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- Commerce / social / misc
export interface MSearchProps { placeholder: string; filter?: boolean }
export function MSearch({ placeholder, filter }: MSearchProps) {
  return (
    <div className="flex gap-2">
      <label className="flex h-12 flex-1 items-center gap-3 rounded-pill bg-surface2 px-4 text-muted">
        <Icon name="search" size={20} /><span className="sr-only">Search</span>
        <input type="search" placeholder={placeholder} className="w-full bg-transparent text-[16px] text-ink outline-none placeholder:text-muted" />
      </label>
      {filter && <button type="button" aria-label="Filters" className="flex size-12 items-center justify-center rounded-full bg-ink text-bg"><Icon name="sliders-horizontal" size={20} /></button>}
    </div>
  );
}

export interface MChipsProps { options: string[]; active?: number }
export function MChips({ options, active = 0 }: MChipsProps) {
  return (
    <div className="-mx-5 flex shrink-0 gap-2 overflow-hidden px-5" role="tablist">
      {options.map((o, i) => <button key={o} type="button" role="tab" aria-selected={i === active} className={cx('h-10 shrink-0 rounded-pill px-4 text-sm font-medium', i === active ? 'bg-ink text-bg' : 'border border-line bg-surface')}>{o}</button>)}
    </div>
  );
}

export interface MProductsProps { title?: string; action?: string; items: { name: string; price: string; meta?: string; tag?: string; visual?: VisualKind; image?: string }[] }
export function MProducts({ title, action, items }: MProductsProps) {
  return (
    <section>
      {title && <div className="mb-3 flex items-baseline justify-between"><h2 className="text-[17px] font-semibold">{title}</h2>{action && <a href="#" className="text-sm font-medium text-brand">{action}</a>}</div>}
      <div className="grid grid-cols-2 gap-x-3.5 gap-y-5">
        {items.map((p, i) => (
          <a key={p.name} href="#" className="block">
            <div className="relative aspect-[4/5] overflow-hidden rounded-ui bg-surface2">
              <Visual kind={p.visual ?? (['blobs', 'arcs', 'stack', 'orbits'] as const)[i % 4]} image={p.image} alt={p.name} />
              {p.tag && <span className="absolute left-2.5 top-2.5 rounded-pill bg-bg px-2.5 py-1 text-[11px] font-semibold">{p.tag}</span>}
              <span className="absolute bottom-2.5 right-2.5 flex size-9 items-center justify-center rounded-full bg-bg"><Icon name="heart" size={17} /></span>
            </div>
            <p className="mt-2.5 truncate text-[15px] font-medium">{p.name}</p>
            <p className="text-sm text-muted">{p.meta}</p>
            <p className="mt-0.5 text-[15px] font-semibold">{p.price}</p>
          </a>
        ))}
      </div>
    </section>
  );
}

export interface MFeedProps { items: { name: string; time: string; text: string; likes: string; comments: string; visual?: VisualKind; image?: string }[] }
export function MFeed({ items }: MFeedProps) {
  return (
    <div className="grid gap-5">
      {items.map((p) => (
        <article key={p.name + p.time}>
          <div className="flex items-center gap-3"><Avatar name={p.name} size={40} /><div className="flex-1"><p className="text-[15px] font-semibold">{p.name}</p><p className="text-xs text-muted">{p.time}</p></div><Icon name="ellipsis" className="text-muted" /></div>
          <p className="mt-3 text-[15px] leading-relaxed">{p.text}</p>
          {(p.visual || p.image) && <div className="mt-3 aspect-[16/10] overflow-hidden rounded-ui"><Visual kind={p.visual} image={p.image} alt="" /></div>}
          <div className="mt-3 flex items-center gap-5 text-sm text-muted">
            <span className="flex items-center gap-1.5"><Icon name="heart" size={18} />{p.likes}</span>
            <span className="flex items-center gap-1.5"><Icon name="message-circle" size={18} />{p.comments}</span>
            <Icon name="share-2" size={18} className="ml-auto" />
          </div>
        </article>
      ))}
    </div>
  );
}

export interface MStatsProps { items: { label: string; value: string; unit?: string; icon?: string; progress?: number }[] }
export function MStats({ items }: MStatsProps) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {items.map((s) => (
        <section key={s.label} className="rounded-ui-lg border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-sm text-muted"><h2>{s.label}</h2>{s.icon && <Icon name={s.icon} size={18} className="text-brand" />}</div>
          <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{s.value}{s.unit && <span className="ml-1 text-sm font-normal text-muted">{s.unit}</span>}</p>
          {s.progress !== undefined && <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface2"><div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, s.progress)}%` }} /></div>}
        </section>
      ))}
    </div>
  );
}

export interface MBannerProps { title: string; text?: string; action?: string; icon?: string; tone?: 'accent' | 'surface' }
export function MBanner({ title, text, action, icon = 'sparkles', tone = 'surface' }: MBannerProps) {
  return (
    <section className={cx('flex items-center gap-4 rounded-ui-lg p-4', tone === 'accent' ? 'bg-accent text-on-accent' : 'bg-surface2')}>
      <span className={cx('flex size-11 shrink-0 items-center justify-center rounded-full', tone === 'accent' ? 'bg-on-accent/15' : 'bg-bg text-brand')}><Icon name={icon} /></span>
      <div className="min-w-0 flex-1"><p className="text-[15px] font-semibold">{title}</p>{text && <p className={cx('text-sm', tone === 'accent' ? 'opacity-85' : 'text-muted')}>{text}</p>}</div>
      {action && <a href="#" className="shrink-0 text-sm font-semibold underline underline-offset-4">{action}</a>}
    </section>
  );
}
