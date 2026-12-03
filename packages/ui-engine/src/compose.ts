import { type Theme, type UIBlock, type UIDoc, type UIScreen, hashString, invalid, newId, titleCase } from '@adi/shared';
import { resolveTheme, type ThemeOverrides } from '@adi/design-system';
import { extractBrand } from '@adi/graphics-engine';
import { BLOCKS, SECTION_ALIASES } from './registry.ts';
import { dashboardContent, detectDomain, landingContent, type Domain } from './content.ts';
import { fallbackScreen, mobilePack, normalizeScreenName, type ScreenSpec } from './mobile-content.ts';

type P = Record<string, unknown>;
export interface UiBrief extends ThemeOverrides {
  type?: string;
  description?: string;
  style?: string;
  brand?: string;
  /** Web: ordered section types. */
  sections?: string[];
  /** Mobile / multi-screen: screen names, or full specs with blocks. */
  screens?: (string | { name: string; blocks?: { type: string; variant?: string; props?: P }[] })[];
  platform?: 'web' | 'ios' | 'android';
  /** Per-section prop overrides keyed by section type (e.g. `{ hero: { headline: "..." } }`). */
  content?: Record<string, P>;
  seed?: number;
  variant?: number;
  responsive?: boolean;
  resolvedTheme?: Theme;
}

export const UI_TYPES: Record<string, { kind: 'page' | 'dashboard' | 'mobile'; domain?: Domain; sections?: string[]; label: string }> = {
  landing_page: { kind: 'page', label: 'Landing page', sections: ['nav', 'hero', 'logos', 'features', 'steps', 'testimonials', 'pricing', 'faq', 'cta', 'footer'] },
  saas_website: { kind: 'page', domain: 'saas', label: 'SaaS website', sections: ['nav', 'hero', 'logos', 'features', 'steps', 'stats', 'testimonials', 'pricing', 'faq', 'cta', 'footer'] },
  marketing_website: { kind: 'page', label: 'Marketing website', sections: ['nav', 'hero', 'logos', 'features', 'stats', 'testimonials', 'cta', 'footer'] },
  ecommerce_website: { kind: 'page', domain: 'commerce', label: 'E-commerce website', sections: ['nav', 'hero', 'products', 'features', 'content', 'testimonials', 'cta', 'footer'] },
  portfolio_website: { kind: 'page', domain: 'portfolio', label: 'Portfolio website', sections: ['nav', 'hero', 'gallery', 'features', 'steps', 'testimonials', 'cta', 'footer'] },
  dashboard: { kind: 'dashboard', label: 'Dashboard' },
  admin_dashboard: { kind: 'dashboard', label: 'Admin dashboard' },
  analytics_dashboard: { kind: 'dashboard', domain: 'saas', label: 'Analytics dashboard' },
  web_app: { kind: 'dashboard', label: 'Web application' },
  mobile_app: { kind: 'mobile', label: 'Mobile application' },
};
const TYPE_ALIASES: Record<string, string> = { landing: 'landing_page', website: 'marketing_website', saas: 'saas_website', ecommerce: 'ecommerce_website', 'e-commerce': 'ecommerce_website', store: 'ecommerce_website', portfolio: 'portfolio_website', marketing: 'marketing_website', admin: 'admin_dashboard', analytics: 'analytics_dashboard', app: 'mobile_app', mobile: 'mobile_app', ios_app: 'mobile_app', android_app: 'mobile_app', webapp: 'web_app' };
const DEFAULT_BRAND: Record<Domain, string> = { saas: 'Lumina', finance: 'Kite', commerce: 'Field & Co', portfolio: 'Studio North', health: 'Tempo', generic: 'Acme' };

const block = (type: string, props: P, variant?: string): UIBlock => ({ id: newId('blk'), type, ...(variant ? { variant } : {}), props });
const clean = (o: P): P => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

function pickVariant(type: string, theme: Theme, n: number): string | undefined {
  const v = BLOCKS[type]?.variants;
  if (!v) return undefined;
  if (type === 'hero') {
    const order = theme.decoration === 'minimal' || theme.density === 'spacious' ? ['editorial', 'split', 'centered'] : theme.decoration === 'grid' ? ['centered', 'split', 'editorial'] : ['split', 'centered', 'editorial'];
    return order[n % order.length];
  }
  if (type === 'features') return ['bento', 'grid', 'rows'][(n + (theme.density === 'compact' ? 1 : 0)) % 3];
  if (type === 'testimonials') return ['cards', 'spotlight'][(n + (theme.dark ? 1 : 0)) % 2];
  return v[n % v.length];
}

function resolveBrief(brief: UiBrief) {
  const rawType = (brief.type ?? 'landing_page').toLowerCase().replace(/[\s-]+/g, '_');
  const type = UI_TYPES[rawType] ? rawType : TYPE_ALIASES[rawType];
  if (!type) throw invalid(`Unknown UI type "${brief.type}".`, `Use one of: ${Object.keys(UI_TYPES).join(', ')}.`);
  const def = UI_TYPES[type];
  const text = `${brief.description ?? ''} ${brief.style ?? ''}`;
  const domain = def.domain ?? detectDomain(text);
  const seed = brief.seed ?? hashString(`${brief.description ?? ''}|${brief.style ?? ''}|${type}`);
  const variant = brief.variant ?? 0;
  const theme = brief.resolvedTheme ?? resolveTheme({ ...brief, seed, variant: brief.theme ? 0 : Math.floor(variant / 3) });
  const notes: string[] = [];
  let brand = brief.brand ?? extractBrand(brief.description);
  if (!brand) { brand = DEFAULT_BRAND[domain]; notes.push(`No brand name was given, so "${brand}" is used as a stand-in. Pass \`brand\` to set it.`); }
  return { type, def, domain, seed, variant, theme, brand, notes };
}

/** Compose a complete UI design (website, dashboard or multi-screen mobile app) from a brief. */
export function composeUi(brief: UiBrief): { doc: UIDoc; notes: string[] } {
  const { type, def, domain, seed, variant, theme, brand, notes } = resolveBrief(brief);
  const overrides = brief.content ?? {};
  const meta = { type, description: brief.description, style: brief.style, brand, seed, responsive: brief.responsive ?? true };
  const customised = Object.keys(overrides).length > 0;

  if (def.kind === 'page') {
    const copy = landingContent(domain, brand);
    const wanted = (brief.sections?.length ? brief.sections : def.sections!).map((s) => { const k = s.toLowerCase().trim().replace(/[\s-]+/g, '_'); return BLOCKS[k] ? k : SECTION_ALIASES[k] ?? k; });
    const blocks: UIBlock[] = [];
    if (!wanted.includes('nav')) wanted.unshift('nav');
    for (const s of wanted) {
      if (!BLOCKS[s] || BLOCKS[s].layout !== 'page') { notes.push(`Section "${s}" is not a known web section and was skipped. Known: ${Object.keys(BLOCKS).filter((k) => BLOCKS[k].layout === 'page').join(', ')}.`); continue; }
      const { variant: ov, ...props } = { ...(copy[s] ?? {}), ...(overrides[s] ?? {}) } as P & { variant?: string };
      blocks.push(block(s, clean(props), ov ?? pickVariant(s, theme, variant)));
    }
    if (!customised) notes.push('Section copy was written by the engine for the detected domain. Pass `content` (e.g. {"hero":{"headline":"…"}}) or use edit_ui_component to set exact words.');
    return { doc: { kind: 'ui', platform: 'web', theme, screens: [{ id: newId('scr'), name: titleCase(type), layout: 'page', blocks }], meta }, notes };
  }

  if (def.kind === 'dashboard') {
    const d = dashboardContent(domain, brand);
    const blocks = d.blocks.map((b) => block(b.type, { ...b.props, ...(overrides[b.type] ?? {}) }));
    const shell = { ...d.shell, ...(overrides.shell ?? {}) };
    return { doc: { kind: 'ui', platform: 'web', theme, screens: [{ id: newId('scr'), name: String(shell.title ?? 'Dashboard'), layout: 'dashboard', blocks, shell }], meta }, notes };
  }

  // Mobile: every screen is built from the same pack + theme, so they share one design system.
  const platform = brief.platform === 'android' || /android|material/i.test(brief.description ?? '') ? 'android' : 'ios';
  const pack = mobilePack(domain, `${brief.description ?? ''}`, brand);
  const requested = brief.screens?.length ? brief.screens : pack.order;
  const screens: UIScreen[] = requested.map((r) => {
    const name = typeof r === 'string' ? r : r.name;
    const key = normalizeScreenName(name);
    let spec: ScreenSpec | undefined = pack.screens[key];
    if (typeof r !== 'string' && r.blocks?.length) spec = { name: titleCase(name), blocks: r.blocks.map((b) => ({ type: b.type, variant: b.variant, props: b.props ?? {} })), tab: pack.screens[key]?.tab };
    if (!spec) { spec = fallbackScreen(name); notes.push(`No template for screen "${name}" in this domain, so a starter layout was created. Edit its blocks with edit_ui_component.`); }
    for (const b of spec.blocks) if (!BLOCKS[b.type]) throw invalid(`Unknown block type "${b.type}" in screen "${name}".`, `Mobile block types: ${Object.keys(BLOCKS).filter((k) => k.startsWith('m.')).join(', ')}, custom.`);
    const tabs = spec.tab ? pack.tabs.map((t) => ({ label: t.label, icon: t.icon, active: t.key === spec!.tab })) : undefined;
    return { id: newId('scr'), name: spec.name, layout: 'mobile', blocks: spec.blocks.map((b) => block(b.type, { ...b.props, ...(overrides[key]?.[b.type] as P ?? {}) }, b.variant)), shell: { ...(tabs ? { tabs } : {}), ...(spec.padded === false ? { padded: false } : {}) } };
  });
  return { doc: { kind: 'ui', platform, theme, screens, meta }, notes };
}

const COMPONENT_HINTS: [RegExp, string][] = [
  [/pricing|plans?\b|tiers?/, 'pricing'], [/hero|above the fold/, 'hero'], [/faq|accordion|questions/, 'faq'], [/testimonial|review|quote/, 'testimonials'],
  [/nav|header|menu/, 'nav'], [/footer/, 'footer'], [/kpi|stat card|metric card/, 'd.kpis'], [/table|data grid/, 'd.table'], [/chart|graph/, 'd.chart'], [/donut|pie/, 'd.donut'],
  [/feature|benefit/, 'features'], [/steps|how it works|process/, 'steps'], [/stats|numbers|metrics/, 'stats'], [/call to action|cta|banner/, 'cta'], [/logo/, 'logos'],
  [/product|shop/, 'products'], [/gallery|portfolio|projects/, 'gallery'], [/login|sign.?in|sign.?up|form/, 'm.form'], [/settings|preferences/, 'm.settings'],
  [/balance|wallet/, 'm.balance'], [/credit card|bank card|payment card/, 'm.card'], [/profile/, 'm.profile'], [/feed|post/, 'm.feed'], [/activity|timeline/, 'd.activity'], [/progress/, 'd.progress'],
];

/** Compose a single reusable component as its own design. */
export function composeComponent(brief: UiBrief & { component?: string; props?: P; tree?: P }): { doc: UIDoc; notes: string[] } {
  const seed = brief.seed ?? hashString(`${brief.description ?? ''}|${brief.style ?? ''}|component`);
  const theme = brief.resolvedTheme ?? resolveTheme({ ...brief, seed });
  const text = `${brief.component ?? ''} ${brief.description ?? ''}`.toLowerCase();
  const domain = detectDomain(text);
  const brand = brief.brand ?? extractBrand(brief.description) ?? DEFAULT_BRAND[domain];
  const notes: string[] = [];
  let b: UIBlock;
  if (brief.tree) b = block('custom', { tree: brief.tree });
  else {
    const direct = brief.component && (BLOCKS[brief.component] ? brief.component : SECTION_ALIASES[brief.component.toLowerCase()]);
    const type = direct || COMPONENT_HINTS.find(([re]) => re.test(text))?.[1];
    if (!type) throw invalid('Could not match this request to a component.', `Pass component=<block type> (one of: ${Object.keys(BLOCKS).join(', ')}) or a custom \`tree\` of {tag, className, text, icon, children} nodes.`);
    let defaults: P = {};
    if (BLOCKS[type].layout === 'page') defaults = landingContent(domain, brand)[type] ?? {};
    else if (type.startsWith('d.')) defaults = dashboardContent(domain, brand).blocks.find((x) => x.type === type)?.props ?? dashboardContent('saas', brand).blocks.find((x) => x.type === type)?.props ?? {};
    else {
      const pack = mobilePack(domain === 'generic' ? 'finance' : domain, text, brand);
      defaults = Object.values(pack.screens).flatMap((s) => s.blocks).find((x) => x.type === type)?.props ?? {};
    }
    const { span: _s, ...rest } = defaults as P & { span?: number };
    b = block(type, { ...rest, ...(brief.props ?? {}) }, pickVariant(type, theme, brief.variant ?? 0));
    notes.push(`Built from the "${type}" block (${BLOCKS[type].about}) Editable props: ${BLOCKS[type].props.join(', ')}.`);
  }
  const d = BLOCKS[b.type];
  const layout: UIScreen['layout'] = d.layout === 'mobile' ? 'mobile' : 'page';
  const pad = d.layout === 'dashboard' || b.type === 'custom';
  return { doc: { kind: 'ui', platform: layout === 'mobile' ? (brief.platform === 'android' ? 'android' : 'ios') : 'web', theme, screens: [{ id: newId('scr'), name: d.name, layout, blocks: [b], ...(pad ? { shell: { pad: true } } : {}) }], meta: { type: 'component', description: brief.description, style: brief.style, brand, seed, responsive: true } }, notes };
}
