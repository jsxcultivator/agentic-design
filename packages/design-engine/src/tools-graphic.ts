import { z } from 'zod';
import sharp from 'sharp';
import { type Artboard, type Design, type GraphicDoc, type Theme, AdiError, deepClone, invalid, newId, titleCase } from '@adi/shared';
import { patchTheme, resolveTheme } from '@adi/design-system';
import {
  ART_KINDS, GRAPHIC_TYPES, LOGO_CONCEPTS, RECIPES, applyGraphicOps, composeGraphic, composeIllustration, composeLogo, flatten, resizeArtboard,
  type GraphicBrief, type GraphicOp,
} from '@adi/graphics-engine';
import { inspectGraphic } from '@adi/renderer';
import { removeBackground } from '@adi/asset-manager';
import type { Ctx, Engine, ToolOutput } from './engine.ts';
import { asyncFlag, content, defineTool, dimensions, hex, seed, themeShape, type ToolDef } from './tooling.ts';

const layout = z.string().optional().describe(`Force a layout recipe: ${Object.entries(RECIPES).map(([k, v]) => `${k} (${v.about})`).join(' ')} Omit to let the engine choose.`);
const graphicCommon = {
  description: z.string().min(3).max(2000).describe('What to design, in natural language. Mention the brand, purpose and audience.'),
  name: z.string().max(120).optional().describe('Name for the design document.'),
  content: content.optional(),
  ...themeShape,
  layout,
  image_asset_id: z.string().optional().describe('Asset id (from import_asset) of a photo/illustration to feature.'),
  generate_image: z.boolean().optional().describe('Generate imagery with the configured image provider and compose it into the layout. Falls back to native vector art if no provider is configured.'),
  seed, async: asyncFlag,
};
type GraphicInput = { description: string; name?: string; content?: GraphicBrief['content']; style?: string; theme?: string; palette?: string[]; fonts?: { display?: string; body?: string }; dark?: boolean; design_system_id?: string; reference_asset_id?: string; layout?: string; image_asset_id?: string; generate_image?: boolean; seed?: number; variant?: number };

export async function buildGraphicDoc(engine: Engine, ctx: Ctx, input: GraphicInput, type: string, dims: { width: number; height: number } | undefined, notes: string[], fixedTheme?: Theme): Promise<GraphicDoc> {
  const brief: GraphicBrief = { type, description: input.description, style: input.style, dimensions: dims, content: input.content, layout: input.layout, seed: input.seed, variant: input.variant, theme: input.theme, palette: input.palette, fonts: input.fonts, dark: input.dark };
  brief.resolvedTheme = fixedTheme ?? (await engine.themeFor(ctx, { ...input }, notes));
  brief.content = await engine.graphicCopy(brief, notes, ctx.signal);
  if (input.image_asset_id) { await engine.store.getAsset(ctx.projectId, input.image_asset_id); brief.image = input.image_asset_id; }
  else if (input.generate_image) {
    const size = dims ?? GRAPHIC_TYPES[type] ?? GRAPHIC_TYPES.custom;
    const a = await engine.generateImage(ctx, `${input.description}. Style: ${input.style ?? 'professional, high quality'}. No text, no logos, no watermarks.`, size, notes);
    if (a) brief.image = a.id;
  }
  ctx.progress?.(0.4, 'Composing layout');
  const { doc, notes: n } = composeGraphic(brief);
  notes.push(...n);
  return doc;
}
const autoName = (doc: GraphicDoc, fallback: string) => [doc.meta.content?.brand, GRAPHIC_TYPES[doc.meta.type]?.label ?? titleCase(doc.meta.type)].filter(Boolean).join(' - ') || fallback;

async function createGraphic(engine: Engine, ctx: Ctx, input: GraphicInput, types: { type: string; dims?: { width: number; height: number }; label?: string }[], summary: string): Promise<ToolOutput> {
  const notes: string[] = [];
  const first = await buildGraphicDoc(engine, ctx, input, types[0].type, types[0].dims, notes);
  if (types[0].label) first.artboards[0].name = types[0].label;
  // Extra formats reuse the first artboard's theme and copy so a campaign stays consistent.
  for (const t of types.slice(1)) {
    const more = composeGraphic({ type: t.type, dimensions: t.dims, description: input.description, style: input.style, content: first.meta.content, resolvedTheme: first.theme, seed: first.meta.seed, layout: input.layout, image: first.meta.imageAssetId }).doc;
    if (t.label) more.artboards[0].name = t.label;
    first.artboards.push(more.artboards[0]);
  }
  const design = await engine.store.createDesign({ projectId: ctx.projectId, name: input.name ?? autoName(first, summary), kind: 'graphic', type: first.meta.type, doc: first, summary });
  ctx.progress?.(0.7, 'Rendering preview');
  return engine.designOutput(ctx, design, { notes });
}

async function loadGraphic(engine: Engine, ctx: Ctx, id: string): Promise<Design & { doc: GraphicDoc }> {
  const d = await engine.store.getDesign(ctx.projectId, id);
  if (d.doc.kind !== 'graphic') throw invalid(`Design ${id} is a UI design, not a graphic.`, 'Use edit_ui_component / inspect_ui_design for UI designs.');
  return d as Design & { doc: GraphicDoc };
}

/** Swap a graphic to a new theme by remapping every colour and font that came from the old one. */
export function rethemeGraphic(doc: GraphicDoc, next: Theme): GraphicDoc {
  const out = deepClone(doc);
  const prev = doc.theme;
  const map = new Map<string, string>();
  for (const k of Object.keys(prev.colors) as (keyof Theme['colors'])[]) if (!map.has(prev.colors[k].toLowerCase())) map.set(prev.colors[k].toLowerCase(), next.colors[k]);
  const swap = (v: unknown): unknown => {
    if (typeof v === 'string') { const m = map.get(v.toLowerCase()) ?? (v.length === 9 ? (map.get(v.slice(0, 7).toLowerCase()) ? `${map.get(v.slice(0, 7).toLowerCase())}${v.slice(7)}` : undefined) : undefined); return m ?? v; }
    if (v && typeof v === 'object' && Array.isArray((v as { stops?: unknown[] }).stops)) return { ...(v as object), stops: (v as { stops: { color: string }[] }).stops.map((s) => ({ ...s, color: swap(s.color) as string })) };
    return v;
  };
  for (const ab of out.artboards) {
    ab.background = swap(ab.background) as Artboard['background'];
    for (const el of flatten(ab.elements)) {
      const e = el as unknown as Record<string, unknown>;
      for (const k of ['fill', 'stroke', 'color']) if (e[k] !== undefined) e[k] = swap(e[k]);
      if (el.type === 'text') { if (el.fontFamily === prev.fonts.display) el.fontFamily = next.fonts.display; else if (el.fontFamily === prev.fonts.body) el.fontFamily = next.fonts.body; }
    }
  }
  out.theme = next;
  return out;
}

const SOCIAL = ['instagram_post', 'instagram_square', 'instagram_story', 'facebook_post', 'twitter_post', 'linkedin_post', 'youtube_thumbnail', 'pinterest_pin', 'og_image'] as const;
const AD_FORMATS: Record<string, [number, number, string]> = { social_feed: [1200, 628, 'Social feed ad'], square: [1080, 1080, 'Square ad'], story: [1080, 1920, 'Story ad'], leaderboard: [1456, 180, 'Leaderboard 728x90 @2x'], medium_rectangle: [600, 500, 'Medium rectangle 300x250 @2x'], skyscraper: [320, 1200, 'Skyscraper 160x600 @2x'], billboard: [1940, 500, 'Billboard 970x250 @2x'] };
const POSTER_SIZES: Record<string, [number, number]> = { '18x24': [1800, 2400], '24x36': [2400, 3600], a4: [1754, 2480], a3: [2480, 3508], square: [2000, 2000], landscape: [2400, 1800] };
const BANNER_USES: Record<string, [number, number]> = { web_hero: [1600, 600], twitter_header: [1500, 500], linkedin_cover: [1584, 396], youtube_channel: [2048, 1152], email_header: [1200, 400], leaderboard: [1456, 180] };

export const graphicTools: ToolDef[] = [
  defineTool({
    name: 'create_graphic', title: 'Create graphic', group: 'graphic', longRunning: true,
    description: `Create a professional, fully editable graphic from a brief and get a rendered preview back. The engine chooses palette, typography and layout from \`style\`, typesets your \`content\`, and returns a design_id plus a PNG preview. Types: ${Object.keys(GRAPHIC_TYPES).filter((t) => t !== 'logo').join(', ')}. For logos use create_logo.`,
    shape: { type: z.string().optional().describe('Graphic type preset (sets the canvas size). Default instagram_post. Use "custom" with dimensions for anything else.'), dimensions: dimensions.optional(), ...graphicCommon },
    handler: (e, ctx, i) => createGraphic(e, ctx, i, [{ type: i.type ?? (i.dimensions ? 'custom' : 'instagram_post'), dims: i.dimensions }], 'Created graphic'),
  }),
  defineTool({
    name: 'create_social_media_design', title: 'Create social media design', group: 'graphic', longRunning: true,
    description: 'Create a social media graphic sized correctly for one or several platforms. Passing several platforms produces one design with an artboard per platform that share copy, theme and art direction (a ready-made campaign set).',
    shape: { platform: z.enum(SOCIAL).optional().describe('Target platform/format. Default instagram_post.'), platforms: z.array(z.enum(SOCIAL)).min(1).max(6).optional().describe('Several formats at once (overrides platform).'), ...graphicCommon },
    handler: (e, ctx, i) => createGraphic(e, ctx, i, (i.platforms ?? [i.platform ?? 'instagram_post']).map((type) => ({ type })), 'Created social media design'),
  }),
  defineTool({
    name: 'create_advertisement', title: 'Create advertisement', group: 'graphic', longRunning: true,
    description: 'Create a display or social advertisement. Pass `offer` (e.g. "40% OFF") to make the offer the hero of the layout. Several `formats` produce a matched ad set in one design.',
    shape: { format: z.enum(Object.keys(AD_FORMATS) as [string, ...string[]]).optional().describe('Ad format. Default social_feed (1200x628).'), formats: z.array(z.enum(Object.keys(AD_FORMATS) as [string, ...string[]])).max(6).optional(), offer: z.string().max(24).optional().describe('Short offer or number to feature, e.g. "50% OFF", "$9/mo".'), ...graphicCommon },
    handler: (e, ctx, i) => createGraphic(e, ctx, { ...i, content: { ...(i.content ?? {}), ...(i.offer ? { stat: i.offer } : {}) } }, (i.formats ?? [i.format ?? 'social_feed']).map((f) => ({ type: 'advertisement', dims: { width: AD_FORMATS[f][0], height: AD_FORMATS[f][1] }, label: AD_FORMATS[f][2] })), 'Created advertisement'),
  }),
  defineTool({
    name: 'create_poster', title: 'Create poster', group: 'graphic', longRunning: true,
    description: 'Create a print-proportioned poster with bold typographic hierarchy.',
    shape: { size: z.enum(Object.keys(POSTER_SIZES) as [string, ...string[]]).optional().describe('Poster proportion. Default 18x24.'), dimensions: dimensions.optional(), ...graphicCommon },
    handler: (e, ctx, i) => { const s = POSTER_SIZES[i.size ?? '18x24']; return createGraphic(e, ctx, i, [{ type: 'poster', dims: i.dimensions ?? { width: s[0], height: s[1] } }], 'Created poster'); },
  }),
  defineTool({
    name: 'create_banner', title: 'Create banner', group: 'graphic', longRunning: true,
    description: 'Create a wide banner (website hero, profile header, email header, leaderboard). The layout adapts to very wide aspect ratios.',
    shape: { usage: z.enum(Object.keys(BANNER_USES) as [string, ...string[]]).optional().describe('Where the banner is used (sets the size). Default twitter_header 1500x500.'), dimensions: dimensions.optional(), ...graphicCommon },
    handler: (e, ctx, i) => { const s = BANNER_USES[i.usage ?? 'twitter_header']; return createGraphic(e, ctx, i, [{ type: 'banner', dims: i.dimensions ?? { width: s[0], height: s[1] } }], 'Created banner'); },
  }),
  defineTool({
    name: 'create_presentation_slide', title: 'Create presentation slide', group: 'graphic', longRunning: true,
    description: 'Create a 16:9 presentation slide. With only a title it becomes a title slide; with bullets/body it becomes a content slide with a visual or stat panel. Pass `slides` to build a multi-slide deck in one design (one artboard per slide, shared theme).',
    shape: {
      title: z.string().max(200).optional().describe('Slide title.'), subtitle: z.string().max(400).optional(), bullets: z.array(z.string().max(200)).max(7).optional(), body: z.string().max(1200).optional(),
      stat: z.string().max(24).optional().describe('Big number for the side panel, e.g. "38%".'), section: z.string().max(80).optional().describe('Small label above the title.'), brand: z.string().max(60).optional(), footer: z.string().max(120).optional(),
      slides: z.array(z.object({ title: z.string().max(200), subtitle: z.string().max(400).optional(), bullets: z.array(z.string().max(200)).max(7).optional(), body: z.string().max(1200).optional(), stat: z.string().max(24).optional(), section: z.string().max(80).optional() })).max(20).optional().describe('Multiple slides (overrides the single-slide fields).'),
      description: z.string().max(2000).optional().describe('Topic / context of the presentation (used for theme and art direction).'),
      name: graphicCommon.name, ...themeShape, image_asset_id: graphicCommon.image_asset_id, seed, async: asyncFlag,
    },
    handler: async (e, ctx, i) => {
      const slides = i.slides?.length ? i.slides : [{ title: i.title ?? '', subtitle: i.subtitle, bullets: i.bullets, body: i.body, stat: i.stat, section: i.section }];
      if (!slides[0].title) throw invalid('create_presentation_slide needs a `title` (or `slides` with titles).');
      const description = i.description ?? slides.map((s) => s.title).join('. ');
      const notes: string[] = [];
      const toContent = (s: (typeof slides)[number], n: number) => ({ headline: s.title, subheadline: s.subtitle, bullets: s.bullets, body: s.body, stat: s.stat, eyebrow: s.section, brand: i.brand, footer: i.footer ?? (slides.length > 1 ? `${n + 1} / ${slides.length}` : undefined) });
      const doc = await buildGraphicDoc(e, ctx, { ...i, description, content: toContent(slides[0], 0) }, 'presentation_slide', undefined, notes);
      doc.artboards[0].name = `Slide 1: ${slides[0].title.slice(0, 40)}`;
      slides.slice(1).forEach((s, k) => {
        const more = composeGraphic({ type: 'presentation_slide', description, style: i.style, content: toContent(s, k + 1), resolvedTheme: doc.theme, seed: (doc.meta.seed ?? 1) + k + 1, image: doc.meta.imageAssetId }).doc;
        more.artboards[0].name = `Slide ${k + 2}: ${s.title.slice(0, 40)}`;
        doc.artboards.push(more.artboards[0]);
      });
      const design = await e.store.createDesign({ projectId: ctx.projectId, name: i.name ?? (slides.length > 1 ? `${slides[0].title} (deck)` : slides[0].title), kind: 'graphic', type: 'presentation_slide', doc, summary: `Created ${slides.length} slide(s)` });
      return e.designOutput(ctx, design, { notes });
    },
  }),
  defineTool({
    name: 'create_logo', title: 'Create logo', group: 'graphic', longRunning: true,
    description: `Create a logo system for a brand name: primary lockup, reversed lockup, stacked lockup and an app-icon mark, all as editable vectors. Concepts: ${LOGO_CONCEPTS.join(', ')}. Use generate_design_variations to explore alternatives.`,
    shape: { name: z.string().min(1).max(40).describe('Brand name to typeset.'), tagline: z.string().max(80).optional(), description: z.string().max(1000).optional().describe('What the brand does and how it should feel.'), concept: z.enum(LOGO_CONCEPTS).optional().describe('Symbol concept. Omit to let the engine pick.'), ...themeShape, seed, async: asyncFlag },
    handler: async (e, ctx, i) => {
      const notes: string[] = [];
      const theme = await e.themeFor(ctx, i, notes);
      const { doc, notes: n } = composeLogo({ ...i, ...(theme ? { theme: undefined, colors: theme.colors, fonts: { display: theme.fonts.display, body: theme.fonts.body } } : {}) });
      const design = await e.store.createDesign({ projectId: ctx.projectId, name: `${i.name} logo`, kind: 'graphic', type: 'logo', doc, summary: 'Created logo' });
      return e.designOutput(ctx, design, { notes: [...notes, ...n] });
    },
  }),
  defineTool({
    name: 'create_illustration', title: 'Create illustration', group: 'graphic', longRunning: true,
    description: `Create an illustration. By default this produces native, editable vector art in one of these styles: ${ART_KINDS.join(', ')} (chosen from your description). With generate_image=true and an image provider configured, a generated raster image is placed on the artboard instead.`,
    shape: { description: z.string().min(3).max(2000).describe('Subject and mood of the illustration.'), art_style: z.enum(ART_KINDS as [string, ...string[]]).optional().describe('Force a native vector style.'), dimensions: dimensions.optional(), name: z.string().max(120).optional(), generate_image: z.boolean().optional(), ...themeShape, seed, async: asyncFlag },
    handler: async (e, ctx, i) => {
      const notes: string[] = [];
      const theme = await e.themeFor(ctx, i, notes);
      const { doc, notes: n } = composeIllustration({ description: i.description, style: i.style, dimensions: i.dimensions, art: i.art_style as never, seed: i.seed, theme: i.theme, palette: i.palette, dark: i.dark, resolvedTheme: theme });
      if (i.generate_image) {
        const ab = doc.artboards[0];
        const a = await e.generateImage(ctx, `${i.description}. Style: ${i.style ?? 'editorial illustration'}.`, ab, notes);
        if (a) { ab.elements = [{ id: newId('el'), type: 'image', role: 'image', name: 'generated image', src: a.id, x: 0, y: 0, width: ab.width, height: ab.height, fit: 'cover' }]; doc.meta.recipe = 'generated'; doc.meta.imageAssetId = a.id; }
      } else notes.push(...n);
      const design = await e.store.createDesign({ projectId: ctx.projectId, name: i.name ?? `Illustration: ${i.description.slice(0, 40)}`, kind: 'graphic', type: 'illustration', doc, summary: 'Created illustration' });
      return e.designOutput(ctx, design, { notes });
    },
  }),
  defineTool({
    name: 'edit_graphic', title: 'Edit graphic', group: 'graphic',
    description: [
      'Change individual elements of a graphic without regenerating it. Saves a new version and returns an updated preview.',
      'Shortcuts: `content` replaces text by role (e.g. {"headline":"New words"}); `background` sets the artboard fill; `theme` re-skins colours and fonts.',
      '`operations` is an ordered list of edits. Each has an `op`:',
      '- update_element {id | where:{role|type|name}, props}: change any property (text, fontFamily, fontSize, fontWeight, fill, align, letterSpacing, lineHeight, opacity, radius, x, y, width, height, rotation, shadow, visible ...). Set a prop to null to remove it.',
      '- add_element {element:{type: text|rect|ellipse|line|path|image|icon|pattern|group, ...}, index?, parent_id?, artboard_id?}',
      '- remove_element {id} | duplicate_element {id, dx?, dy?}',
      '- transform_element {id, x?, y?, dx?, dy?, width?, height?, scale?, rotation?}',
      '- reorder_element {id, to: front|back|forward|backward|<index>}',
      '- group_elements {ids, name?} | ungroup_element {id}',
      '- align_elements {ids, align: left|center|right|top|middle|bottom, relative_to?: artboard|selection} | distribute_elements {ids, axis: horizontal|vertical}',
      '- set_background {fill, artboard_id?} (fill = "#hex" or {type:"linear", angle, stops:[{offset,color}]})',
      '- resize_artboard {width, height, mode?: scale|crop}',
      'Find element ids and roles with get_design detail="outline".',
    ].join('\n'),
    shape: {
      design_id: z.string(),
      operations: z.array(z.object({ op: z.string() }).passthrough()).max(200).optional().describe('Ordered edit operations (see tool description).'),
      content: content.optional().describe('Replace text by role across all artboards.'),
      background: z.union([hex, z.object({ type: z.enum(['linear', 'radial']) }).passthrough()]).optional().describe('New background fill for every artboard.'),
      theme: z.object({ style: z.string().optional(), theme: z.string().optional(), palette: z.array(hex).max(4).optional(), fonts: z.object({ display: z.string().optional(), body: z.string().optional() }).optional(), dark: z.boolean().optional() }).optional().describe('Re-skin the design: colours and fonts that came from the old theme are remapped.'),
      render: z.boolean().optional().describe('Return an updated preview (default true).'),
    },
    handler: async (e, ctx, i) => {
      const d = await loadGraphic(e, ctx, i.design_id);
      let doc = d.doc;
      const applied: string[] = [];
      if (i.theme) { try { doc = rethemeGraphic(doc, patchTheme(doc.theme, { ...i.theme, description: doc.meta.description })); } catch (err) { throw invalid((err as Error).message); } applied.push('theme'); }
      const ops: GraphicOp[] = [];
      for (const [role, text] of Object.entries(i.content ?? {})) {
        if (typeof text !== 'string') continue;
        const exists = doc.artboards.some((a) => flatten(a.elements).some((el) => el.type === 'text' && el.role === role));
        if (!exists) throw new AdiError('not_found', `This design has no text with role "${role}".`, { hint: `Roles present: ${[...new Set(doc.artboards.flatMap((a) => flatten(a.elements)).flatMap((el) => (el.type === 'text' && el.role ? [el.role] : [])))].join(', ')}. Add text with an add_element operation.` });
        ops.push({ op: 'update_element', where: { role, type: 'text' }, props: { text } });
      }
      if (i.background) for (const ab of doc.artboards) ops.push({ op: 'set_background', fill: i.background as never, artboard_id: ab.id });
      ops.push(...((i.operations ?? []) as unknown as GraphicOp[]));
      if (!ops.length && !applied.length) throw invalid('Nothing to change.', 'Pass `operations`, `content`, `background` or `theme`.');
      const r = applyGraphicOps(doc, ops);
      if (i.content) r.doc.meta.content = { ...(r.doc.meta.content ?? {}), ...i.content };
      const saved = await e.store.saveDesign(d, r.doc, `Edited: ${[...applied, ...new Set(ops.map((o) => o.op))].join(', ')}`.slice(0, 200));
      return e.designOutput(ctx, saved, { preview: i.render !== false, extra: { applied: r.results.map((x) => ({ op: x.op, affected: x.affected, ...(x.note ? { note: x.note } : {}) })) } });
    },
  }),
  defineTool({
    name: 'resize_design', title: 'Resize design', group: 'graphic',
    description: 'Resize a graphic to new dimensions or a platform preset. mode="auto" re-composes the layout for the new aspect ratio when the design has not been hand-edited (best quality) and otherwise scales it proportionally. Set as_new_artboard=true to keep the original and add the new size alongside it.',
    shape: { design_id: z.string(), type: z.string().optional().describe(`Preset to resize to: ${Object.keys(GRAPHIC_TYPES).join(', ')}.`), width: z.number().int().min(16).max(10000).optional(), height: z.number().int().min(16).max(10000).optional(), mode: z.enum(['auto', 'recompose', 'scale', 'crop']).optional(), artboard_id: z.string().optional(), as_new_artboard: z.boolean().optional() },
    handler: async (e, ctx, i) => {
      const d = await loadGraphic(e, ctx, i.design_id);
      const preset = i.type ? GRAPHIC_TYPES[i.type] : undefined;
      if (i.type && !preset) throw invalid(`Unknown type "${i.type}".`, `Presets: ${Object.keys(GRAPHIC_TYPES).join(', ')}.`);
      const width = i.width ?? preset?.width, height = i.height ?? preset?.height;
      if (!width || !height) throw invalid('Provide `width` and `height`, or a `type` preset.');
      const doc = deepClone(d.doc);
      const src = i.artboard_id ? doc.artboards.find((a) => a.id === i.artboard_id) : doc.artboards[0];
      if (!src) throw new AdiError('not_found', `Artboard "${i.artboard_id}" was not found.`, { hint: `Artboards: ${doc.artboards.map((a) => a.id).join(', ')}` });
      const canRecompose = !!doc.meta.recipe && !!RECIPES[doc.meta.recipe] && !!doc.meta.content;
      const mode = i.mode ?? 'auto';
      if (mode === 'recompose' && !canRecompose) throw invalid('This design cannot be re-composed (it was not generated from a layout recipe).', 'Use mode="scale".');
      const recompose = mode === 'recompose' || (mode === 'auto' && canRecompose && !doc.meta.edited);
      let next: Artboard;
      if (recompose) {
        const ratio = width / height;
        const made = composeGraphic({ type: i.type ?? doc.meta.type, dimensions: { width, height }, description: doc.meta.description, style: doc.meta.style, content: doc.meta.content, resolvedTheme: doc.theme, seed: doc.meta.seed, variant: doc.meta.variant, image: doc.meta.imageAssetId, layout: ratio >= 2.3 || doc.meta.recipe === 'wide' ? undefined : doc.meta.recipe }).doc.artboards[0];
        next = { ...made, id: i.as_new_artboard ? made.id : src.id, name: preset?.label ?? `${width} x ${height}` };
      } else {
        next = deepClone(src);
        if (i.as_new_artboard) { next.id = newId('ab'); for (const el of flatten(next.elements)) el.id = newId('el'); }
        resizeArtboard(next, width, height, mode === 'crop' ? 'crop' : 'scale');
        next.name = preset?.label ?? `${width} x ${height}`;
      }
      if (i.as_new_artboard) doc.artboards.push(next); else doc.artboards[doc.artboards.indexOf(src)] = next;
      const saved = await e.store.saveDesign(d, doc, `Resized to ${width}x${height} (${recompose ? 'recomposed' : mode === 'crop' ? 'cropped' : 'scaled'})`);
      return e.designOutput(ctx, saved, { artboardId: next.id, extra: { resized: { artboard_id: next.id, width, height, method: recompose ? 'recomposed' : mode === 'crop' ? 'cropped' : 'scaled' } } });
    },
  }),
  defineTool({
    name: 'remove_image_background', title: 'Remove image background', group: 'graphic', longRunning: true,
    description: 'Remove the background from an image and store the result as a transparent PNG asset. Uses a native edge-connected colour-key algorithm: reliable for product shots, logos and illustrations on plain or softly graded backgrounds; busy photographic backgrounds will leave residue. Returns the new asset id for use in image elements.',
    shape: { asset_id: z.string().optional(), url: z.string().url().optional(), data_base64: z.string().optional(), tolerance: z.number().min(0.01).max(0.6).optional().describe('How different from the background a pixel must be to survive (0.01 strict - 0.6 aggressive). Default 0.12.'), feather: z.number().min(0).max(8).optional().describe('Edge softening radius in px.'), name: z.string().max(120).optional(), async: asyncFlag },
    handler: async (e, ctx, i) => {
      const src = i.asset_id ? await e.store.getAsset(ctx.projectId, i.asset_id) : await e.importImage(ctx, { url: i.url, data_base64: i.data_base64, name: i.name });
      if (src.mime === 'image/svg+xml') throw invalid('SVG assets are already transparent-capable; background removal applies to raster images.');
      const r = await removeBackground(await e.storage.get(src.storageKey), { tolerance: i.tolerance, feather: i.feather });
      const asset = await e.saveFile(ctx, { data: r.data, mime: 'image/png', ext: 'png', name: i.name ?? `${src.name} (no background)`, kind: 'image', source: 'generated', width: r.width, height: r.height, folder: 'assets', tags: ['cutout'] });
      const notes = r.removedRatio < 0.03 ? ['Very little background was detected. Try a higher tolerance (e.g. 0.25).'] : r.removedRatio > 0.97 ? ['Almost everything was removed. Try a lower tolerance (e.g. 0.06).'] : [];
      return { data: { ...e.assetView(asset), source_asset_id: src.id, removed_ratio: Math.round(r.removedRatio * 1000) / 1000, detected_background: r.background, method: 'native-colour-key', ...(notes.length ? { notes } : {}) }, images: [{ data: await sharp(r.data).resize(900, 900, { fit: 'inside', withoutEnlargement: true }).png().toBuffer(), mime: 'image/png', label: 'Cutout' }] };
    },
  }),
  defineTool({
    name: 'inspect_graphic', title: 'Inspect graphic', group: 'graphic', readOnly: false,
    description: 'Check a graphic for design problems: text outside the artboard, overflowing text boxes, low contrast against the actual rendered background, overlapping text, near-miss alignment, tight margins, tiny type, weak hierarchy, too many fonts, missing images and off-theme colours. Returns machine-readable issues with element ids and ready-to-apply `fix` operations. Set auto_fix=true to apply every available fix and re-inspect.',
    shape: { design_id: z.string(), artboard_id: z.string().optional(), auto_fix: z.boolean().optional().describe('Apply all suggested fixes, save a new version, and return the re-inspection.') },
    handler: (e, ctx, i) => inspectGraphicTool(e, ctx, i),
  }),
];

export async function inspectGraphicTool(e: Engine, ctx: Ctx, i: { design_id: string; artboard_id?: string; auto_fix?: boolean }): Promise<ToolOutput> {
  let d = await loadGraphic(e, ctx, i.design_id);
  let report = await inspectGraphic(d.doc, { designId: d.id, artboardId: i.artboard_id, resolveImage: await e.imageResolver(ctx, d.doc) });
  if (!i.auto_fix) return { designId: d.id, data: { ...report, design_id: d.id, version: d.version, ...(report.issues.some((x) => x.fix) ? { hint: 'Pass an issue\'s `fix` array to edit_graphic as `operations`, or call again with auto_fix=true.' } : {}) } };
  const before = report;
  let applied = 0;
  for (let round = 0; round < 3; round++) {
    const fixes = report.issues.filter((x) => x.fix && x.severity !== 'info').flatMap((x) => x.fix!) as unknown as GraphicOp[];
    if (!fixes.length) break;
    // A fix can be invalidated by an earlier one in the same batch, so apply one at a time.
    let doc = d.doc, n = 0;
    for (const f of fixes) { try { doc = applyGraphicOps(doc, [f]).doc; n++; } catch { /* skip stale fix */ } }
    if (!n) break;
    applied += n;
    d = (await e.store.saveDesign(d, doc, `Auto-fixed ${n} inspection issue(s)`)) as typeof d;
    report = await inspectGraphic(d.doc, { designId: d.id, artboardId: i.artboard_id, resolveImage: await e.imageResolver(ctx, d.doc) });
  }
  const out = applied ? await e.designOutput(ctx, d, {}) : { data: {}, images: [] as ToolOutput['images'] };
  return { designId: d.id, data: { ...report, design_id: d.id, version: d.version, auto_fix: { applied, score_before: before.score, score_after: report.score, issues_before: before.issues.length, issues_after: report.issues.length }, ...(applied ? { previews: (out.data as { previews?: unknown }).previews } : {}) }, images: out.images };
}

export { loadGraphic, resolveTheme };
