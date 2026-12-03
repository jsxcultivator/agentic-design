import { type Action, AppPreview, Avatar, Button, Container, Icon, SectionHeading, Visual, type VisualKind, cx } from './primitives';

// ---------------------------------------------------------------- Nav
export interface NavProps { brand: string; links?: Action[]; cta?: Action; secondaryCta?: Action }
export function Nav({ brand, links = [], cta, secondaryCta }: NavProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-line/70 bg-bg/85 backdrop-blur">
      <Container className="flex h-16 items-center justify-between gap-6">
        <a href="#" className="display flex min-h-11 items-center text-xl">{brand}</a>
        <nav aria-label="Primary" className="hidden items-center gap-8 md:flex">
          {links.map((l) => <a key={l.label} href={l.href ?? '#'} className="text-sm text-muted transition hover:text-ink">{l.label}</a>)}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          {secondaryCta && <Button {...secondaryCta} kind="ghost" size="sm" />}
          {cta && <Button {...cta} size="sm" />}
        </div>
        <details className="group relative md:hidden">
          <summary className="flex size-10 cursor-pointer list-none items-center justify-center rounded-ui-sm border border-line [&::-webkit-details-marker]:hidden" aria-label="Open menu">
            <Icon name="menu" className="group-open:hidden" /><Icon name="x" className="hidden group-open:block" />
          </summary>
          <div className="absolute right-0 top-12 grid w-64 gap-1 rounded-ui border border-line bg-surface p-3 shadow-lift">
            {links.map((l) => <a key={l.label} href={l.href ?? '#'} className="flex min-h-11 items-center rounded-ui-sm px-3 text-sm hover:bg-surface2">{l.label}</a>)}
            {cta && <Button {...cta} className="mt-2" />}
          </div>
        </details>
      </Container>
    </header>
  );
}

// ---------------------------------------------------------------- Hero
export interface HeroProps {
  variant?: 'split' | 'centered' | 'editorial';
  headline: string;
  text?: string;
  note?: string;
  primary?: Action;
  secondary?: Action;
  /** Short proof points shown under the buttons. */
  proof?: string[];
  stats?: { value: string; label: string }[];
  visual?: 'app' | VisualKind;
  image?: string;
  previewTitle?: string;
}
function HeroVisual({ visual = 'app', image, previewTitle }: Pick<HeroProps, 'visual' | 'image' | 'previewTitle'>) {
  if (image || visual !== 'app') return <div className="aspect-[4/3] overflow-hidden rounded-ui-lg border border-line shadow-lift"><Visual kind={visual === 'app' ? 'orbits' : visual} image={image} /></div>;
  return <AppPreview title={previewTitle} />;
}
export function Hero({ variant = 'split', headline, text, note, primary, secondary, proof = [], stats = [], visual, image, previewTitle }: HeroProps) {
  const buttons = (primary || secondary) && (
    <div className={cx('mt-8 flex flex-wrap items-center gap-3', variant === 'centered' && 'justify-center')}>
      {primary && <Button {...primary} size="lg" />}
      {secondary && <Button {...secondary} kind="secondary" size="lg" />}
    </div>
  );
  const proofRow = proof.length > 0 && (
    <ul className={cx('mt-7 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted', variant === 'centered' && 'justify-center')}>
      {proof.map((p) => <li key={p} className="flex items-center gap-2"><Icon name="check" size={16} className="text-brand" />{p}</li>)}
    </ul>
  );
  if (variant === 'centered') {
    return (
      <section className="overflow-hidden pt-16 sm:pt-24">
        <Container className="text-center">
          {note && <p className="mx-auto mb-6 w-fit rounded-pill border border-line bg-surface px-4 py-1.5 text-sm text-muted">{note}</p>}
          <h1 className="display mx-auto max-w-4xl text-[2.6rem] leading-[1.04] text-balance sm:text-6xl lg:text-7xl">{headline}</h1>
          {text && <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-muted text-pretty sm:text-xl">{text}</p>}
          {buttons}{proofRow}
          <div className="relative mx-auto mt-14 max-w-5xl sm:mt-20">
            <div className="absolute -inset-x-10 -top-10 bottom-0 -z-10 rounded-[3rem] bg-brand/10 blur-3xl" aria-hidden="true" />
            <div className="-mb-24 sm:-mb-40"><HeroVisual visual={visual} image={image} previewTitle={previewTitle} /></div>
          </div>
        </Container>
        <div className="border-t border-line" />
      </section>
    );
  }
  if (variant === 'editorial') {
    return (
      <section className="pt-14 pb-16 sm:pt-24 sm:pb-24">
        <Container>
          {note && <p className="mb-8 text-sm font-medium text-brand">{note}</p>}
          <h1 className="display max-w-5xl text-[2.75rem] leading-[1.02] text-balance sm:text-7xl lg:text-[5.5rem]">{headline}</h1>
          <div className="mt-10 grid gap-10 border-t border-line pt-10 md:grid-cols-[1.1fr_1fr] md:gap-16">
            <div>
              {text && <p className="max-w-xl text-lg leading-relaxed text-muted text-pretty sm:text-xl">{text}</p>}
              {buttons}{proofRow}
            </div>
            {stats.length > 0 ? (
              <dl className="grid grid-cols-2 gap-x-8 gap-y-8">
                {stats.map((s) => <div key={s.label}><dt className="text-sm text-muted">{s.label}</dt><dd className="display mt-1 text-4xl sm:text-5xl">{s.value}</dd></div>)}
              </dl>
            ) : <HeroVisual visual={visual} image={image} previewTitle={previewTitle} />}
          </div>
        </Container>
      </section>
    );
  }
  return (
    <section className="overflow-hidden py-14 sm:py-20 lg:py-28">
      <Container className="grid items-center gap-12 lg:grid-cols-[1fr_1.05fr] lg:gap-16">
        <div>
          {note && <p className="mb-6 w-fit rounded-pill border border-line bg-surface px-4 py-1.5 text-sm text-muted">{note}</p>}
          <h1 className="display text-[2.6rem] leading-[1.04] text-balance sm:text-6xl">{headline}</h1>
          {text && <p className="mt-6 max-w-xl text-lg leading-relaxed text-muted text-pretty">{text}</p>}
          {buttons}{proofRow}
        </div>
        <div className="relative">
          <div className="absolute -inset-8 -z-10 rounded-[3rem] bg-brand/10 blur-3xl" aria-hidden="true" />
          <HeroVisual visual={visual} image={image} previewTitle={previewTitle} />
        </div>
      </Container>
    </section>
  );
}

// ---------------------------------------------------------------- Logo cloud
export interface LogoCloudProps { title?: string; names: string[] }
export function LogoCloud({ title, names }: LogoCloudProps) {
  return (
    <section className="py-12 sm:py-16">
      <Container>
        {title && <p className="text-center text-sm text-muted">{title}</p>}
        <ul className="mt-7 flex flex-wrap items-center justify-center gap-x-12 gap-y-5">
          {names.map((n) => <li key={n} className="display text-xl text-ink/45 sm:text-2xl">{n}</li>)}
        </ul>
      </Container>
    </section>
  );
}

// ---------------------------------------------------------------- Features
export interface FeatureItem { title: string; text: string; icon?: string }
export interface FeaturesProps { variant?: 'grid' | 'bento' | 'rows'; title?: string; text?: string; items: FeatureItem[]; visual?: VisualKind }
export function Features({ variant = 'grid', title, text, items, visual = 'bars' }: FeaturesProps) {
  if (variant === 'bento') {
    const [lead, ...rest] = items;
    return (
      <section id="features" className="py-16 sm:py-24">
        <Container>
          <SectionHeading title={title} text={text} />
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {lead && (
              <article className="flex flex-col overflow-hidden rounded-ui-lg border border-line bg-surface md:col-span-2 md:row-span-2">
                <div className="p-7 sm:p-9">
                  <h3 className="display text-2xl sm:text-3xl">{lead.title}</h3>
                  <p className="mt-3 max-w-lg leading-relaxed text-muted">{lead.text}</p>
                </div>
                <div className="mt-auto h-56 border-t border-line sm:h-72"><Visual kind={visual} /></div>
              </article>
            )}
            {rest.slice(0, 5).map((f, i) => (
              <article key={f.title} className={cx('rounded-ui-lg border p-7', i === 1 ? 'border-transparent bg-brand text-on-brand' : 'border-line bg-surface')}>
                {f.icon && <Icon name={f.icon} size={24} className={i === 1 ? '' : 'text-brand'} />}
                <h3 className="mt-5 text-lg font-semibold">{f.title}</h3>
                <p className={cx('mt-2 text-[15px] leading-relaxed', i === 1 ? 'opacity-85' : 'text-muted')}>{f.text}</p>
              </article>
            ))}
          </div>
        </Container>
      </section>
    );
  }
  if (variant === 'rows') {
    return (
      <section id="features" className="py-16 sm:py-24">
        <Container className="grid gap-12 lg:grid-cols-[1fr_1.4fr] lg:gap-20">
          <SectionHeading title={title} text={text} className="lg:sticky lg:top-28 lg:self-start" />
          <dl className="divide-y divide-line border-y border-line">
            {items.map((f) => (
              <div key={f.title} className="grid gap-2 py-7 sm:grid-cols-[14rem_1fr] sm:gap-8">
                <dt className="flex items-center gap-3 text-lg font-semibold">{f.icon && <Icon name={f.icon} className="text-brand" />}{f.title}</dt>
                <dd className="leading-relaxed text-muted">{f.text}</dd>
              </div>
            ))}
          </dl>
        </Container>
      </section>
    );
  }
  return (
    <section id="features" className="py-16 sm:py-24">
      <Container>
        <SectionHeading title={title} text={text} />
        <div className="mt-12 grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((f) => (
            <article key={f.title}>
              {f.icon && <span className="inline-flex size-11 items-center justify-center rounded-ui bg-brand/10 text-brand"><Icon name={f.icon} /></span>}
              <h3 className="mt-5 text-lg font-semibold">{f.title}</h3>
              <p className="mt-2 leading-relaxed text-muted">{f.text}</p>
            </article>
          ))}
        </div>
      </Container>
    </section>
  );
}

// ---------------------------------------------------------------- Steps (a real sequence, so it is numbered)
export interface StepsProps { title?: string; text?: string; steps: { title: string; text: string }[] }
export function Steps({ title, text, steps }: StepsProps) {
  return (
    <section id="how-it-works" className="bg-surface2 py-16 sm:py-24">
      <Container>
        <SectionHeading title={title} text={text} />
        <ol className="mt-12 grid gap-8 md:grid-cols-3">
          {steps.map((s, i) => (
            <li key={s.title} className="border-t-2 border-ink pt-6">
              <span className="display text-5xl text-brand">{i + 1}</span>
              <h3 className="mt-4 text-xl font-semibold">{s.title}</h3>
              <p className="mt-2 leading-relaxed text-muted">{s.text}</p>
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}

// ---------------------------------------------------------------- Stats
export interface StatsProps { title?: string; items: { value: string; label: string }[] }
export function Stats({ title, items }: StatsProps) {
  return (
    <section className="py-16 sm:py-20">
      <Container>
        {title && <h2 className="display max-w-2xl text-3xl leading-[1.1] sm:text-4xl">{title}</h2>}
        <dl className={cx('grid grid-cols-2 gap-x-8 gap-y-10 lg:grid-cols-4', title && 'mt-12')}>
          {items.map((s) => (
            <div key={s.label} className="border-l-2 border-brand pl-5">
              <dd className="display text-4xl sm:text-5xl">{s.value}</dd>
              <dt className="mt-2 text-sm text-muted">{s.label}</dt>
            </div>
          ))}
        </dl>
      </Container>
    </section>
  );
}

// ---------------------------------------------------------------- Testimonials
export interface Testimonial { quote: string; name: string; role?: string }
export interface TestimonialsProps { variant?: 'cards' | 'spotlight'; title?: string; items: Testimonial[] }
export function Testimonials({ variant = 'cards', title, items }: TestimonialsProps) {
  if (variant === 'spotlight' && items[0]) {
    const [lead, ...rest] = items;
    return (
      <section id="testimonials" className="py-16 sm:py-24">
        <Container>
          <figure className="rounded-ui-lg bg-ink px-7 py-12 text-bg sm:px-14 sm:py-16">
            <blockquote className="display max-w-4xl text-2xl leading-[1.25] text-balance sm:text-4xl">“{lead.quote}”</blockquote>
            <figcaption className="mt-8 flex items-center gap-4">
              <Avatar name={lead.name} size={44} className="bg-bg/15 text-bg" />
              <div><p className="font-semibold">{lead.name}</p>{lead.role && <p className="text-sm opacity-70">{lead.role}</p>}</div>
            </figcaption>
          </figure>
          {rest.length > 0 && (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {rest.slice(0, 2).map((t) => (
                <figure key={t.name} className="rounded-ui-lg border border-line bg-surface p-7">
                  <blockquote className="leading-relaxed">“{t.quote}”</blockquote>
                  <figcaption className="mt-5 text-sm"><span className="font-semibold">{t.name}</span>{t.role && <span className="text-muted">, {t.role}</span>}</figcaption>
                </figure>
              ))}
            </div>
          )}
        </Container>
      </section>
    );
  }
  return (
    <section id="testimonials" className="py-16 sm:py-24">
      <Container>
        <SectionHeading title={title} />
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {items.map((t) => (
            <figure key={t.name} className="flex flex-col rounded-ui-lg border border-line bg-surface p-7">
              <div className="flex gap-0.5 text-accent" aria-label="5 out of 5 stars">{[0, 1, 2, 3, 4].map((i) => <Icon key={i} name="star" size={16} className="fill-current" />)}</div>
              <blockquote className="mt-5 flex-1 leading-relaxed">“{t.quote}”</blockquote>
              <figcaption className="mt-6 flex items-center gap-3">
                <Avatar name={t.name} />
                <div><p className="text-sm font-semibold">{t.name}</p>{t.role && <p className="text-sm text-muted">{t.role}</p>}</div>
              </figcaption>
            </figure>
          ))}
        </div>
      </Container>
    </section>
  );
}

// ---------------------------------------------------------------- Pricing
export interface PricingTier { name: string; price: string; period?: string; description?: string; features: string[]; cta: Action; featured?: boolean }
export interface PricingProps { title?: string; text?: string; tiers: PricingTier[]; footnote?: string }
export function Pricing({ title, text, tiers, footnote }: PricingProps) {
  return (
    <section id="pricing" className="py-16 sm:py-24">
      <Container>
        <SectionHeading title={title} text={text} align="center" />
        <div className={cx('mx-auto mt-12 grid gap-5', tiers.length >= 3 ? 'lg:grid-cols-3' : 'max-w-4xl md:grid-cols-2')}>
          {tiers.map((t) => (
            <article key={t.name} className={cx('flex flex-col rounded-ui-lg p-8', t.featured ? 'bg-ink text-bg shadow-lift lg:-my-3 lg:py-11' : 'border border-line bg-surface')}>
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-semibold">{t.name}</h3>
                {t.featured && <span className="rounded-pill bg-brand px-3 py-1 text-xs font-semibold text-on-brand">Most popular</span>}
              </div>
              <p className="mt-5 flex items-baseline gap-1.5">
                <span className="display text-5xl">{t.price}</span>
                {t.period && <span className={cx('text-sm', t.featured ? 'opacity-70' : 'text-muted')}>{t.period}</span>}
              </p>
              {t.description && <p className={cx('mt-3 text-[15px] leading-relaxed', t.featured ? 'opacity-75' : 'text-muted')}>{t.description}</p>}
              <ul className="mt-7 mb-8 grid gap-3 text-[15px]">
                {t.features.map((f) => <li key={f} className="flex gap-3"><Icon name="check" size={18} className={cx('mt-0.5', t.featured ? 'text-bg' : 'text-brand')} /><span>{f}</span></li>)}
              </ul>
              <Button {...t.cta} kind={t.featured ? 'primary' : 'secondary'} className="mt-auto w-full" />
            </article>
          ))}
        </div>
        {footnote && <p className="mt-8 text-center text-sm text-muted">{footnote}</p>}
      </Container>
    </section>
  );
}

// ---------------------------------------------------------------- FAQ (native <details>: works without JavaScript)
export interface FaqProps { title?: string; text?: string; items: { question: string; answer: string }[] }
export function Faq({ title, text, items }: FaqProps) {
  return (
    <section id="faq" className="py-16 sm:py-24">
      <Container className="grid gap-10 lg:grid-cols-[1fr_1.5fr] lg:gap-20">
        <SectionHeading title={title} text={text} />
        <div className="divide-y divide-line border-y border-line">
          {items.map((q, i) => (
            <details key={q.question} className="group" open={i === 0}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-lg font-medium [&::-webkit-details-marker]:hidden">
                {q.question}
                <Icon name="plus" className="text-muted transition group-open:rotate-45" />
              </summary>
              <p className="max-w-2xl pb-6 leading-relaxed text-muted">{q.answer}</p>
            </details>
          ))}
        </div>
      </Container>
    </section>
  );
}

// ---------------------------------------------------------------- CTA
export interface CtaProps { title: string; text?: string; primary?: Action; secondary?: Action }
export function Cta({ title, text, primary, secondary }: CtaProps) {
  return (
    <section className="py-16 sm:py-24">
      <Container>
        <div className="relative overflow-hidden rounded-ui-lg bg-brand px-7 py-14 text-on-brand sm:px-14 sm:py-20">
          <div className="absolute -right-24 -top-24 size-80 rounded-full bg-on-brand/10" aria-hidden="true" />
          <div className="absolute -bottom-32 right-32 size-64 rounded-full bg-accent/40" aria-hidden="true" />
          <div className="relative max-w-2xl">
            <h2 className="display text-3xl leading-[1.08] text-balance sm:text-5xl">{title}</h2>
            {text && <p className="mt-5 text-lg leading-relaxed opacity-85">{text}</p>}
            <div className="mt-8 flex flex-wrap gap-3">
              {primary && <a href={primary.href ?? '#'} className="inline-flex h-13 items-center rounded-pill bg-on-brand px-7 font-medium text-brand transition hover:opacity-90">{primary.label}</a>}
              {secondary && <a href={secondary.href ?? '#'} className="inline-flex h-13 items-center rounded-pill border border-on-brand/40 px-7 font-medium transition hover:bg-on-brand/10">{secondary.label}</a>}
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}

// ---------------------------------------------------------------- Product grid / gallery / content
export interface ProductGridProps { title?: string; text?: string; items: { name: string; price?: string; tag?: string; image?: string; visual?: VisualKind; meta?: string }[] }
export function ProductGrid({ title, text, items }: ProductGridProps) {
  return (
    <section id="products" className="py-16 sm:py-24">
      <Container>
        <SectionHeading title={title} text={text} />
        <div className="mt-12 grid grid-cols-2 gap-x-5 gap-y-10 lg:grid-cols-4">
          {items.map((p) => (
            <a key={p.name} href="#" className="group block">
              <div className="relative aspect-[4/5] overflow-hidden rounded-ui bg-surface2">
                <Visual kind={p.visual ?? 'blobs'} image={p.image} alt={p.name} className="transition duration-500 group-hover:scale-105" />
                {p.tag && <span className="absolute left-3 top-3 rounded-pill bg-bg px-3 py-1 text-xs font-semibold">{p.tag}</span>}
              </div>
              <div className="mt-4 flex items-start justify-between gap-3">
                <div><h3 className="font-medium">{p.name}</h3>{p.meta && <p className="mt-0.5 text-sm text-muted">{p.meta}</p>}</div>
                {p.price && <p className="font-semibold">{p.price}</p>}
              </div>
            </a>
          ))}
        </div>
      </Container>
    </section>
  );
}

export interface GalleryProps { title?: string; text?: string; items: { title: string; category?: string; year?: string; image?: string; visual?: VisualKind }[] }
export function Gallery({ title, text, items }: GalleryProps) {
  return (
    <section id="work" className="py-16 sm:py-24">
      <Container>
        <SectionHeading title={title} text={text} />
        <div className="mt-12 grid gap-x-6 gap-y-12 md:grid-cols-2">
          {items.map((w, i) => (
            <a key={w.title} href="#" className={cx('group block', i % 3 === 0 && 'md:col-span-2')}>
              <div className={cx('overflow-hidden rounded-ui-lg bg-surface2', i % 3 === 0 ? 'aspect-[16/8]' : 'aspect-[4/3]')}>
                <Visual kind={w.visual ?? (['arcs', 'grid', 'blobs', 'stack', 'orbits'] as const)[i % 5]} image={w.image} alt={w.title} className="transition duration-500 group-hover:scale-[1.03]" />
              </div>
              <div className="mt-4 flex items-baseline justify-between gap-4">
                <h3 className="display text-2xl">{w.title}</h3>
                <p className="text-sm text-muted">{[w.category, w.year].filter(Boolean).join(', ')}</p>
              </div>
            </a>
          ))}
        </div>
      </Container>
    </section>
  );
}

export interface ContentProps { title: string; paragraphs: string[]; visual?: VisualKind; image?: string; reverse?: boolean; action?: Action }
export function Content({ title, paragraphs, visual = 'blobs', image, reverse, action }: ContentProps) {
  return (
    <section className="py-16 sm:py-24">
      <Container className="grid items-center gap-10 md:grid-cols-2 md:gap-16">
        <div className={cx('aspect-[4/3] overflow-hidden rounded-ui-lg', reverse && 'md:order-2')}><Visual kind={visual} image={image} alt={title} /></div>
        <div>
          <h2 className="display text-3xl leading-[1.1] text-balance sm:text-4xl">{title}</h2>
          {paragraphs.map((p) => <p key={p.slice(0, 24)} className="mt-5 text-lg leading-relaxed text-muted text-pretty">{p}</p>)}
          {action && <Button {...action} kind="inverse" className="mt-8" />}
        </div>
      </Container>
    </section>
  );
}

// ---------------------------------------------------------------- Footer
export interface FooterProps { brand: string; tagline?: string; columns?: { title: string; links: string[] }[]; legal?: string }
export function Footer({ brand, tagline, columns = [], legal }: FooterProps) {
  return (
    <footer className="border-t border-line py-14">
      <Container>
        <div className="grid gap-10 md:grid-cols-[1.4fr_2fr]">
          <div>
            <p className="display text-2xl">{brand}</p>
            {tagline && <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted">{tagline}</p>}
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {columns.map((c) => (
              <nav key={c.title} aria-label={c.title}>
                <p className="text-sm font-semibold">{c.title}</p>
                <ul className="mt-4 grid gap-3 text-sm text-muted">{c.links.map((l) => <li key={l}><a href="#" className="hover:text-ink">{l}</a></li>)}</ul>
              </nav>
            ))}
          </div>
        </div>
        {legal && <p className="mt-12 border-t border-line pt-6 text-sm text-muted">{legal}</p>}
      </Container>
    </footer>
  );
}
