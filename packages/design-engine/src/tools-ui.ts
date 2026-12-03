import { z } from 'zod';
import { type Design, type Theme, type UIDoc, invalid, titleCase, contrastRatio, tonalScale } from '@adi/shared';
import { generateTokens, patchTheme, resolveTheme, themeToTailwindCss, tokensToCssVars, tokensToDTCG } from '@adi/design-system';
import { BLOCKS, UI_TYPES, applyUiOps, composeComponent, composeUi, type UiBrief, type UiOp } from '@adi/ui-engine';
import { inspectUi } from '@adi/renderer';
import type { Ctx, Engine, ToolOutput } from './engine.ts';
import { asyncFlag, defineTool, hex, seed, themeShape, type ToolDef } from './tooling.ts';

const WEB_SECTIONS = Object.keys(BLOCKS).filter((k) => BLOCKS[k].layout === 'page');
const MOBILE_BLOCKS = Object.keys(BLOCKS).filter((k) => BLOCKS[k].layout === 'mobile');
const sectionContent = z.record(z.string(), z.record(z.string(), z.any())).optional().describe('Exact copy/data per section, keyed by section type, e.g. {"hero":{"headline":"…","text":"…","primary":{"label":"Start free"}},"pricing":{"tiers":[…]}}. Omitted sections get engine-written copy for the detected domain.');
const uiCommon = {
  description: z.string().min(3).max(2000).describe('What to design: product, audience and purpose.'),
  name: z.string().max(120).optional(),
  brand: z.string().max(60).optional().describe('Product / company name shown in the UI.'),
  content: sectionContent,
  ...themeShape, seed, async: asyncFlag,
};
type UiInput = { description: string; name?: string; brand?: string; content?: UiBrief['content']; style?: string; theme?: string; palette?: string[]; fonts?: { display?: string; body?: string }; dark?: boolean; design_system_id?: string; reference_asset_id?: string; seed?: number; sections?: string[]; screens?: UiBrief['screens']; platform?: 'web' | 'ios' | 'android'; responsive?: boolean; variant?: number };

async function createUi(e: Engine, ctx: Ctx, i: UiInput, type: string, fixedTheme?: Theme): Promise<ToolOutput> {
  const notes: string[] = [];
  const brief: UiBrief = { type, description: i.description, style: i.style, brand: i.brand, sections: i.sections, screens: i.screens, platform: i.platform, content: i.content, seed: i.seed, variant: i.variant, responsive: i.responsive, theme: i.theme, palette: i.palette, fonts: i.fonts, dark: i.dark };
  brief.resolvedTheme = fixedTheme ?? (await e.themeFor(ctx, i, notes));
  brief.content = await e.uiCopy(brief, notes, ctx.signal);
  ctx.progress?.(0.35, 'Composing interface');
  const { doc, notes: n } = composeUi(brief);
  const design = await e.store.createDesign({ projectId: ctx.projectId, name: i.name ?? `${doc.meta.brand ?? ''} ${UI_TYPES[doc.meta.type]?.label ?? titleCase(doc.meta.type)}`.trim(), kind: 'ui', type: doc.meta.type, doc, summary: `Created ${doc.meta.type}` });
  ctx.progress?.(0.7, 'Rendering preview');
  return e.designOutput(ctx, design, { notes: [...notes, ...n] });
}

async function loadUi(e: Engine, ctx: Ctx, id: string): Promise<Design & { doc: UIDoc }> {
  const d = await e.store.getDesign(ctx.projectId, id);
  if (d.doc.kind !== 'ui') throw invalid(`Design ${id} is a graphic, not a UI design.`, 'Use edit_graphic / inspect_graphic for graphics.');
  return d as Design & { doc: UIDoc };
}

/** A one-screen style guide built from the safe element tree, so a design system can be seen as well as read. */
function styleGuide(theme: Theme, name: string) {
  const sw = (label: string, cls: string, textCls = 'text-ink') => ({ className: 'min-w-0', children: [{ className: `h-20 rounded-ui border border-line ${cls}` }, { tag: 'p', className: `mt-2 text-sm font-medium ${textCls}`, text: label }] });
  const section = (title: string, children: unknown[]) => ({ tag: 'section', className: 'mt-12', children: [{ tag: 'h2', className: 'text-sm font-semibold text-muted', text: title }, { className: 'mt-4', children }] });
  return {
    children: [
      { tag: 'p', className: 'text-sm font-medium text-brand', text: 'Design system' },
      { tag: 'h1', className: 'display mt-2 text-5xl sm:text-6xl', text: name },
      { tag: 'p', className: 'mt-4 max-w-2xl text-lg leading-relaxed text-muted', text: `${theme.fonts.display} for display, ${theme.fonts.body} for text. ${theme.dark ? 'Dark' : 'Light'} scheme, ${theme.radius}px base radius, ${theme.density} density.` },
      section('Colour', [{ className: 'grid grid-cols-2 gap-4 sm:grid-cols-4', children: [sw('Background', 'bg-bg'), sw('Surface', 'bg-surface'), sw('Surface 2', 'bg-surface2'), sw('Line', 'bg-line'), sw('Ink', 'bg-ink'), sw('Muted', 'bg-muted'), sw('Brand', 'bg-brand'), sw('Accent', 'bg-accent')] },
        { className: 'mt-4 grid grid-cols-11 overflow-hidden rounded-ui border border-line', children: ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'].map((s) => ({ className: `h-12 bg-brand-${s}` })) }]),
      section('Typography', [
        { tag: 'p', className: 'display text-6xl leading-none', text: 'Display 60' }, { tag: 'p', className: 'display mt-4 text-4xl', text: 'Heading 36' }, { tag: 'p', className: 'mt-4 text-xl font-semibold', text: 'Title 20 semibold' },
        { tag: 'p', className: 'mt-3 max-w-xl text-base leading-relaxed', text: 'Body 16. Good typography is invisible: it lets the reader hear the words, not see the letters.' }, { tag: 'p', className: 'mt-2 text-sm text-muted', text: 'Caption 14 muted' },
      ]),
      section('Components', [{ className: 'flex flex-wrap items-center gap-3', children: [
        { tag: 'a', className: 'inline-flex h-11 items-center rounded-pill bg-brand px-5 text-[15px] font-medium text-on-brand', text: 'Primary action' },
        { tag: 'a', className: 'inline-flex h-11 items-center rounded-pill border border-line bg-surface px-5 text-[15px] font-medium', text: 'Secondary' },
        { tag: 'a', className: 'inline-flex h-11 items-center rounded-pill bg-ink px-5 text-[15px] font-medium text-bg', text: 'Inverse' },
        { tag: 'span', className: 'rounded-pill bg-brand/10 px-3 py-1 text-sm font-medium text-brand', text: 'Badge' },
        { tag: 'span', className: 'rounded-pill bg-accent px-3 py-1 text-sm font-medium text-on-accent', text: 'Accent' },
      ] }, { className: 'mt-6 grid gap-4 sm:grid-cols-2', children: [
        { className: 'rounded-ui-lg border border-line bg-surface p-6 shadow-soft', children: [{ tag: 'h3', className: 'text-lg font-semibold', text: 'Card title' }, { tag: 'p', className: 'mt-2 leading-relaxed text-muted', text: 'Cards use the surface colour, a hairline border and the soft shadow.' }] },
        { className: 'rounded-ui-lg bg-brand p-6 text-on-brand', children: [{ tag: 'h3', className: 'text-lg font-semibold', text: 'Brand panel' }, { tag: 'p', className: 'mt-2 leading-relaxed opacity-90', text: 'Used sparingly for the single most important message on a screen.' }] },
      ] }]),
    ],
  };
}

function themeReport(theme: Theme) {
  const c = theme.colors;
  const pair = (fg: string, bg: string) => Math.round(contrastRatio(fg, bg) * 100) / 100;
  return { ink_on_bg: pair(c.ink, c.bg), muted_on_bg: pair(c.muted, c.bg), on_brand_on_brand: pair(c.onBrand, c.brand), brand_on_bg: pair(c.brand, c.bg), wcag_aa_body_text: pair(c.ink, c.bg) >= 4.5 && pair(c.muted, c.bg) >= 4.5 };
}

export const uiTools: ToolDef[] = [
  defineTool({
    name: 'create_ui_design', title: 'Create UI design', group: 'ui', longRunning: true,
    description: `Create a complete user-interface design from a brief and get a rendered screenshot back. \`type\` selects what is built: ${Object.entries(UI_TYPES).map(([k, v]) => `${k} (${v.label})`).join(', ')}. Web designs are responsive React + Tailwind under the hood; mobile_app produces multiple connected screens sharing one design system. Returns design_id, screen/block ids for editing, previews and export formats.`,
    shape: {
      type: z.string().optional().describe('UI type. Default landing_page.'),
      sections: z.array(z.string()).max(16).optional().describe(`Web only: ordered sections. Available: ${WEB_SECTIONS.join(', ')}.`),
      screens: z.array(z.union([z.string(), z.object({ name: z.string(), blocks: z.array(z.object({ type: z.string(), variant: z.string().optional(), props: z.record(z.string(), z.any()).optional() })).optional() })])).max(16).optional().describe('Mobile only: screen names (e.g. onboarding, login, home, transactions, cards, transfer, profile, settings) or full specs with blocks.'),
      platform: z.enum(['web', 'ios', 'android']).optional(),
      responsive: z.boolean().optional().describe('Web designs are always responsive; this flag controls whether inspection checks tablet and mobile viewports (default true).'),
      ...uiCommon,
    },
    handler: (e, ctx, i) => createUi(e, ctx, i as UiInput, i.type ?? 'landing_page'),
  }),
  defineTool({
    name: 'create_landing_page', title: 'Create landing page', group: 'ui', longRunning: true,
    description: `Create a responsive marketing landing page. Default sections: nav, hero, logos, features, steps, testimonials, pricing, faq, cta, footer. Available sections: ${WEB_SECTIONS.join(', ')}.`,
    shape: { sections: z.array(z.string()).max(16).optional(), ...uiCommon },
    handler: (e, ctx, i) => createUi(e, ctx, i as UiInput, 'landing_page'),
  }),
  defineTool({
    name: 'create_website_design', title: 'Create website design', group: 'ui', longRunning: true,
    description: 'Create a website home page for a given category: saas, ecommerce, portfolio or marketing. Each category has its own section set, copy and imagery treatment.',
    shape: { category: z.enum(['saas', 'ecommerce', 'portfolio', 'marketing']).optional().describe('Website category. Default marketing.'), sections: z.array(z.string()).max(16).optional(), ...uiCommon },
    handler: (e, ctx, i) => createUi(e, ctx, i as UiInput, { saas: 'saas_website', ecommerce: 'ecommerce_website', portfolio: 'portfolio_website', marketing: 'marketing_website' }[i.category ?? 'marketing']),
  }),
  defineTool({
    name: 'create_dashboard_design', title: 'Create dashboard design', group: 'ui', longRunning: true,
    description: 'Create a responsive application dashboard: sidebar navigation, top bar, KPI cards, charts, tables and activity feeds. The data domain (analytics, finance, commerce) is inferred from the description. Override any block via content, e.g. {"shell":{"title":"…","nav":[…]},"d.kpis":{"items":[…]}}.',
    shape: { variant: z.enum(['analytics', 'admin', 'web_app']).optional().describe('Kind of dashboard. Default admin.'), ...uiCommon },
    handler: (e, ctx, i) => {
      // `variant` here names the dashboard kind; it must not reach the brief, where variant is a numeric layout index.
      const { variant: kind, ...rest } = i as { variant?: 'analytics' | 'admin' | 'web_app' } & Record<string, unknown>;
      return createUi(e, ctx, rest as UiInput, { analytics: 'analytics_dashboard', admin: 'admin_dashboard', web_app: 'web_app' }[kind ?? 'admin']);
    },
  }),
  defineTool({
    name: 'create_mobile_app_design', title: 'Create mobile app design', group: 'ui', longRunning: true,
    description: `Create a multi-screen mobile app design (390x844 frames) in which every screen shares the same design system: colours, type, components and tab bar. Domains with full screen sets: banking/finance, e-commerce, social, health/fitness, plus a general set. Default screens depend on the domain (banking: onboarding, login, register, home, transactions, transaction_detail, cards, transfer, profile, settings). The preview shows all screens side by side. Mobile blocks: ${MOBILE_BLOCKS.join(', ')}.`,
    shape: { screens: z.array(z.union([z.string(), z.object({ name: z.string(), blocks: z.array(z.object({ type: z.string(), variant: z.string().optional(), props: z.record(z.string(), z.any()).optional() })).optional() })])).max(16).optional().describe('Screen names or full specs. Omit for the domain default set.'), platform: z.enum(['ios', 'android']).optional().describe('Default ios.'), ...uiCommon },
    handler: (e, ctx, i) => createUi(e, ctx, i as UiInput, 'mobile_app'),
  }),
  defineTool({
    name: 'create_ui_component', title: 'Create UI component', group: 'ui', longRunning: true,
    description: `Create a single reusable UI component as its own design. Either name a built-in block via \`component\` (${Object.keys(BLOCKS).join(', ')}) and override its \`props\`, or describe it and let the engine match one, or build something bespoke with \`tree\`: a safe element tree of {tag, className (Tailwind classes; theme utilities: bg-bg, bg-surface, bg-surface2, text-ink, text-muted, border-line, bg-brand, text-on-brand, bg-accent, rounded-ui, rounded-ui-lg, rounded-pill, shadow-soft, display), text, icon, href, children}. No executable code is accepted.`,
    shape: { description: z.string().max(2000).optional(), component: z.string().optional(), props: z.record(z.string(), z.any()).optional(), tree: z.record(z.string(), z.any()).optional(), name: z.string().max(120).optional(), brand: z.string().max(60).optional(), platform: z.enum(['web', 'ios', 'android']).optional(), ...themeShape, seed, async: asyncFlag },
    handler: async (e, ctx, i) => {
      if (!i.description && !i.component && !i.tree) throw invalid('Provide `component`, `description` or `tree`.');
      const notes: string[] = [];
      const theme = await e.themeFor(ctx, i, notes);
      const { doc, notes: n } = composeComponent({ ...i, resolvedTheme: theme } as never);
      const design = await e.store.createDesign({ projectId: ctx.projectId, name: i.name ?? `${doc.screens[0].name} component`, kind: 'ui', type: 'component', doc, summary: 'Created component' });
      return e.designOutput(ctx, design, { notes: [...notes, ...n] });
    },
  }),
  defineTool({
    name: 'edit_ui_component', title: 'Edit UI design', group: 'ui',
    description: [
      'Change parts of a UI design (any block on any screen, or the theme) without regenerating it. Saves a new version and returns an updated screenshot.',
      '`operations` is an ordered list; each has an `op`:',
      '- update_block {block_id, props?, variant?}: shallow-merge props (set a prop to null to remove it) and/or switch variant.',
      '- set_prop {block_id, path, value}: set one nested value, e.g. path "items.0.title" or "tiers.1.price". value null deletes.',
      '- add_block {type, props?, variant?, screen_id?, index? | after?: block_id} | remove_block {block_id} | move_block {block_id, index} | duplicate_block {block_id}',
      '- update_theme {theme:{style?, theme?, palette?, colors?:{bg,surface,ink,muted,line,brand,accent,…}, fonts?:{display,body}, radius?, dark?}}: re-skins every screen at once.',
      '- add_screen {name, layout?, blocks?} | remove_screen {screen_id} | update_screen {screen_id, name?, shell?}',
      'Get block ids and current props with get_design detail="outline" (or "full").',
    ].join('\n'),
    shape: { design_id: z.string(), operations: z.array(z.object({ op: z.string() }).passthrough()).min(1).max(200), screen_id: z.string().optional().describe('Screen to show in the returned preview.'), render: z.boolean().optional() },
    handler: async (e, ctx, i) => {
      const d = await loadUi(e, ctx, i.design_id);
      const r = applyUiOps(d.doc, i.operations as unknown as UiOp[]);
      const saved = await e.store.saveDesign(d, r.doc, `Edited: ${[...new Set(i.operations.map((o) => o.op))].join(', ')}`.slice(0, 200));
      return e.designOutput(ctx, saved, { preview: i.render !== false, screenId: i.screen_id, extra: { applied: r.results } });
    },
  }),
  defineTool({
    name: 'create_design_system', title: 'Create design system', group: 'ui', longRunning: true,
    description: 'Create a reusable design system (colour roles and tonal scales, type pairing and scale, spacing, radii, shadows) and save it. Pass its design_system_id to any create_* tool so graphics and interfaces stay visually consistent. Build it from a style description, brand colours, an existing design (from_design_id) or a reference image (reference_asset_id). Returns tokens and a rendered style guide.',
    shape: { name: z.string().min(1).max(80), description: z.string().max(1000).optional(), style: themeShape.style, theme: themeShape.theme, palette: themeShape.palette, fonts: themeShape.fonts, dark: themeShape.dark, radius: z.number().min(0).max(40).optional(), colors: z.record(z.string(), hex).optional().describe('Override individual colour roles: bg, surface, surface2, ink, muted, line, brand, accent.'), from_design_id: z.string().optional(), reference_asset_id: z.string().optional(), async: asyncFlag },
    handler: async (e, ctx, i) => {
      const notes: string[] = [];
      let theme: Theme;
      if (i.from_design_id) { theme = (await e.store.getDesign(ctx.projectId, i.from_design_id)).doc.theme; notes.push(`Extracted from design ${i.from_design_id}.`); }
      else theme = (await e.themeFor(ctx, { ...i, design_system_id: undefined }, notes)) ?? resolveTheme({ ...i, colors: i.colors as never });
      try { if (i.from_design_id || i.reference_asset_id) theme = patchTheme(theme, { palette: i.reference_asset_id ? undefined : i.palette, colors: i.colors as never, fonts: i.fonts, radius: i.radius }); } catch (err) { throw invalid((err as Error).message); }
      if (i.radius !== undefined) theme = { ...theme, radius: i.radius };
      theme = { ...theme, name: i.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') };
      const ds = await e.store.createDesignSystem(ctx.projectId, i.name, theme, i.from_design_id ?? i.reference_asset_id ?? i.style);
      const { doc } = composeComponent({ tree: styleGuide(theme, i.name), resolvedTheme: theme, description: i.description });
      doc.meta.type = 'design_system'; doc.screens[0].name = 'Style guide';
      const design = await e.store.createDesign({ projectId: ctx.projectId, name: `${i.name} style guide`, kind: 'ui', type: 'design_system', doc, summary: 'Created design system' });
      const out = await e.designOutput(ctx, design, { notes });
      return { ...out, data: { design_system_id: ds.id, name: ds.name, style_guide_design_id: design.id, theme, tokens: generateTokens(theme), accessibility: themeReport(theme), previews: out.data.previews, usage: `Pass design_system_id="${ds.id}" to create_graphic, create_ui_design, create_mobile_app_design, etc.`, ...(notes.length ? { notes } : {}) } };
    },
  }),
  defineTool({
    name: 'generate_design_tokens', title: 'Generate design tokens', group: 'ui', readOnly: true,
    description: 'Generate design tokens (colours with tonal scales, typography, spacing, radii, shadows, breakpoints) from a design, a saved design system, or a style description. Formats: json (W3C DTCG, works with Tokens Studio / Style Dictionary), css (custom properties), tailwind (Tailwind v4 @theme), raw.',
    shape: { design_id: z.string().optional(), design_system_id: z.string().optional(), style: themeShape.style, theme: themeShape.theme, palette: themeShape.palette, fonts: themeShape.fonts, dark: themeShape.dark, format: z.enum(['json', 'css', 'tailwind', 'raw', 'all']).optional().describe('Default all.') },
    handler: async (e, ctx, i) => {
      const theme = i.design_id ? (await e.store.getDesign(ctx.projectId, i.design_id)).doc.theme : i.design_system_id ? (await e.store.getDesignSystem(ctx.projectId, i.design_system_id)).theme : resolveTheme(i);
      const t = generateTokens(theme);
      const f = i.format ?? 'all';
      return { data: { theme: theme.name, ...(f === 'json' || f === 'all' ? { json: tokensToDTCG(t) } : {}), ...(f === 'css' || f === 'all' ? { css: tokensToCssVars(t) } : {}), ...(f === 'tailwind' || f === 'all' ? { tailwind: themeToTailwindCss(theme) } : {}), ...(f === 'raw' || f === 'all' ? { raw: t } : {}), accessibility: themeReport(theme) } };
    },
  }),
  defineTool({
    name: 'generate_component_variations', title: 'Generate component variations', group: 'ui', longRunning: true,
    description: 'Generate alternative versions of a UI component or section: different structural variants where the block has them (hero: split/centered/editorial, features: grid/bento/rows, testimonials: cards/spotlight) and different art directions. Start from an existing design_id (optionally a block_id inside it) or from a component name. Each variation is saved as its own design.',
    shape: { design_id: z.string().optional(), block_id: z.string().optional(), component: z.string().optional(), description: z.string().max(2000).optional(), props: z.record(z.string(), z.any()).optional(), count: z.number().int().min(2).max(6).optional().describe('Default 3.'), vary: z.enum(['structure', 'theme', 'both']).optional().describe('Default both.'), style: themeShape.style, async: asyncFlag },
    handler: async (e, ctx, i) => {
      const count = i.count ?? 3, vary = i.vary ?? 'both';
      let type = i.component, props = i.props, baseTheme: Theme | undefined, description = i.description, style = i.style;
      if (i.design_id) {
        const d = await loadUi(e, ctx, i.design_id);
        const blocks = d.doc.screens.flatMap((s) => s.blocks);
        const b = i.block_id ? blocks.find((x) => x.id === i.block_id) : blocks.find((x) => BLOCKS[x.type]?.variants) ?? blocks[0];
        if (!b) throw invalid(`Block "${i.block_id}" was not found in design ${i.design_id}.`);
        type = b.type; props = { ...b.props, ...(i.props ?? {}) }; baseTheme = d.doc.theme; description ??= d.doc.meta.description; style ??= d.doc.meta.style;
      }
      if (!type && !description) throw invalid('Provide `design_id`, `component` or `description`.');
      const out: Record<string, unknown>[] = []; const images: ToolOutput['images'] = [];
      for (let n = 0; n < count; n++) {
        ctx.signal?.throwIfAborted();
        const theme = vary === 'structure' && baseTheme ? baseTheme : vary === 'structure' ? undefined : n === 0 && baseTheme ? baseTheme : resolveTheme({ style, description, variant: n, seed: n * 7 + 3 });
        const { doc } = composeComponent({ component: type, description, props, variant: vary === 'theme' ? 0 : n, resolvedTheme: theme, style });
        const b = doc.screens[0].blocks[0];
        const design = await e.store.createDesign({ projectId: ctx.projectId, name: `${doc.screens[0].name} variation ${n + 1}`, kind: 'ui', type: 'component', doc, summary: 'Created component variation' });
        const p = await e.preview(ctx, design);
        out.push({ design_id: design.id, name: design.name, block_type: b.type, variant: b.variant ?? null, theme: doc.theme.name, previews: p.previews });
        images.push(...p.images.map((im) => ({ ...im, label: `Variation ${n + 1}` })));
        ctx.progress?.((n + 1) / count);
      }
      return { data: { variations: out, hint: 'Pick one and continue with edit_ui_component, or add its block to a page with add_block.' }, images };
    },
  }),
  defineTool({
    name: 'inspect_ui_design', title: 'Inspect UI design', group: 'ui',
    description: 'Render a UI design in a real browser at desktop, tablet and mobile widths and report problems: horizontal overflow, clipped text, WCAG contrast failures, text that is too small, undersized tap targets, missing alt text, heading structure and empty blocks. Issues reference block ids so they can be fixed with edit_ui_component.',
    shape: { design_id: z.string(), screen_id: z.string().optional(), viewports: z.array(z.union([z.enum(['desktop', 'laptop', 'tablet', 'mobile']), z.object({ width: z.number().int().min(240).max(3840), height: z.number().int().min(240).max(3840), name: z.string().optional() })])).max(6).optional() },
    handler: async (e, ctx, i) => {
      const d = await loadUi(e, ctx, i.design_id);
      const report = await inspectUi(d.doc, { designId: d.id, screenId: i.screen_id, viewports: i.viewports as never });
      return { designId: d.id, data: { ...report, design_id: d.id, version: d.version, ...(report.issues.length ? { hint: 'elementId is a block_id. Fix with edit_ui_component (update_block / set_prop / update_theme).' } : {}) } };
    },
  }),
];

export { loadUi, tonalScale };
