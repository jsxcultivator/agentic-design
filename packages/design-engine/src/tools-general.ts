import { z } from 'zod';
import sharp from 'sharp';
import { type GraphicDoc, type UIDoc, type Viewport, AdiError, VIEWPORTS, contrastRatio, deepClone, invalid, newId, tonalScale } from '@adi/shared';
import { TYPE_PAIRINGS, THEMES, generatePalette, patchTheme, resolveTheme } from '@adi/design-system';
import { ART_KINDS, GRAPHIC_TYPES, LOGO_CONCEPTS, RECIPES, composeGraphic, composeLogo, describeGraphic, flatten, listFonts, searchIcons, type LogoConcept } from '@adi/graphics-engine';
import { UI_TYPES, blockCatalog, composeUi, describeUi, findScreen, renderScreenHtml, exportReactProject, applyUiOps } from '@adi/ui-engine';
import { browserAvailable, renderArtboard, screenshotHtml } from '@adi/renderer';
import { GRAPHIC_FORMATS, UI_FORMATS, exportGraphic, exportUi } from '@adi/export-engine';
import { type Engine, type ToolOutput, describeDoc, fitForAgent } from './engine.ts';
import { asyncFlag, cancelTask, defineTool, dimensions, hex, type ToolDef } from './tooling.ts';
import { inspectGraphicTool, rethemeGraphic } from './tools-graphic.ts';
import { uiTools } from './tools-ui.ts';

const viewportIn = z.union([z.enum(['desktop', 'laptop', 'tablet', 'mobile']), z.object({ width: z.number().int().min(240).max(3840), height: z.number().int().min(240).max(3840), name: z.string().optional(), deviceScaleFactor: z.number().min(1).max(3).optional() })]);
const toViewport = (v: z.infer<typeof viewportIn>): Viewport => (typeof v === 'string' ? VIEWPORTS[v] : { name: v.name ?? `${v.width}x${v.height}`, ...v });

export const generalTools: ToolDef[] = [
  defineTool({
    name: 'get_design', title: 'Get design', group: 'general', readOnly: true,
    description: 'Read a design. detail="summary" returns theme, artboards/screens and version; "outline" adds every element (id, role, box, key props) or every block (id, type, props preview) so you know what to target in edits; "full" returns the complete editable JSON document.',
    shape: { design_id: z.string(), detail: z.enum(['summary', 'outline', 'full']).optional().describe('Default outline.'), include_preview: z.boolean().optional().describe('Also render and return a preview image.') },
    handler: async (e, ctx, i) => {
      const d = await e.store.getDesign(ctx.projectId, i.design_id);
      const detail = i.detail ?? 'outline';
      const p = i.include_preview ? await e.preview(ctx, d) : null;
      return { designId: d.id, images: p?.images, data: {
        design_id: d.id, name: d.name, kind: d.kind, type: d.type, version: d.version, head_version: d.headVersion, created_at: d.createdAt, updated_at: d.updatedAt,
        ...describeDoc(d.doc),
        ...(detail !== 'summary' ? { outline: d.doc.kind === 'graphic' ? describeGraphic(d.doc) : describeUi(d.doc) } : {}),
        ...(detail === 'full' ? { document: d.doc } : {}),
        ...(detail !== 'summary' ? { versions: (await e.store.listVersions(d.id)).slice(0, 10) } : {}),
        ...(p ? { previews: p.previews } : {}),
        export_formats: d.kind === 'graphic' ? GRAPHIC_FORMATS : UI_FORMATS,
      } };
    },
  }),
  defineTool({
    name: 'list_designs', title: 'List designs', group: 'general', readOnly: true,
    description: 'List designs in the current project, newest first.',
    shape: { kind: z.enum(['graphic', 'ui']).optional(), query: z.string().max(100).optional().describe('Filter by name or type.'), limit: z.number().int().min(1).max(200).optional(), offset: z.number().int().min(0).optional() },
    handler: async (e, ctx, i) => { const rows = await e.store.listDesigns(ctx.projectId, i); return { data: { count: rows.length, designs: rows.map((d) => ({ design_id: d.id, name: d.name, kind: d.kind, type: d.type, version: d.version, updated_at: d.updatedAt })) } }; },
  }),
  defineTool({
    name: 'update_design', title: 'Update design', group: 'general',
    description: 'Document-level changes: rename, re-theme (works for graphics and UI), undo / redo, restore an earlier version, or replace the whole document with edited JSON. For element-level changes use edit_graphic or edit_ui_component.',
    shape: {
      design_id: z.string(), name: z.string().min(1).max(120).optional(),
      theme: z.object({ style: z.string().optional(), theme: z.string().optional(), palette: z.array(hex).max(4).optional(), colors: z.record(z.string(), hex).optional(), fonts: z.object({ display: z.string().optional(), body: z.string().optional() }).optional(), radius: z.number().min(0).max(40).optional(), dark: z.boolean().optional(), design_system_id: z.string().optional() }).optional().describe('Re-skin the whole design.'),
      action: z.enum(['undo', 'redo']).optional(), restore_version: z.number().int().min(1).optional(),
      document: z.record(z.string(), z.any()).optional().describe('Full replacement document (as returned by get_design detail="full").'),
      render: z.boolean().optional(),
    },
    handler: async (e, ctx, i) => {
      let d = await e.store.getDesign(ctx.projectId, i.design_id);
      const done: string[] = [];
      if (i.action === 'undo') { if (d.version <= 1) throw invalid('Nothing to undo: this is the first version.'); d = await e.store.checkoutVersion(d, d.version - 1); done.push(`undo -> v${d.version}`); }
      else if (i.action === 'redo') { if (d.version >= d.headVersion) throw invalid('Nothing to redo: this is the latest version.'); d = await e.store.checkoutVersion(d, d.version + 1); done.push(`redo -> v${d.version}`); }
      else if (i.restore_version) { d = await e.store.checkoutVersion(d, i.restore_version); done.push(`restored v${i.restore_version}`); }
      if (i.document) {
        const doc = i.document as unknown as GraphicDoc | UIDoc;
        if (doc.kind !== d.kind) throw invalid(`Document kind "${String(doc.kind)}" does not match the design kind "${d.kind}".`);
        if (doc.kind === 'graphic' ? !Array.isArray(doc.artboards) || !doc.artboards.length : !Array.isArray(doc.screens) || !doc.screens.length) throw invalid('The document must contain at least one artboard (graphic) or screen (ui).');
        if (!doc.theme?.colors || !doc.theme?.fonts) throw invalid('The document is missing `theme`.', 'Start from get_design detail="full" and edit that JSON.');
        d = await e.store.saveDesign(d, doc, 'Replaced document'); done.push('document replaced');
      }
      if (i.theme) {
        let next;
        try { next = i.theme.design_system_id ? (await e.store.getDesignSystem(ctx.projectId, i.theme.design_system_id)).theme : patchTheme(d.doc.theme, { ...i.theme, colors: i.theme.colors as never, description: d.doc.meta.description }); }
        catch (err) { if (err instanceof AdiError) throw err; throw invalid((err as Error).message); }
        let doc: GraphicDoc | UIDoc;
        if (d.doc.kind === 'ui') doc = { ...d.doc, theme: next };
        else {
          const g = d.doc;
          // Untouched single-artboard graphics are re-composed so tints, gradients and contrast choices are redone properly.
          const canRecompose = !g.meta.edited && g.artboards.length === 1 && !!g.meta.recipe && !!RECIPES[g.meta.recipe];
          if (canRecompose) { const ab = g.artboards[0]; const made = composeGraphic({ type: g.meta.type, dimensions: ab, description: g.meta.description, style: g.meta.style, content: g.meta.content, resolvedTheme: next, seed: g.meta.seed, variant: g.meta.variant, layout: g.meta.recipe, image: g.meta.imageAssetId }).doc; made.artboards[0].id = ab.id; made.artboards[0].name = ab.name; doc = made; }
          else doc = rethemeGraphic(g, next);
        }
        d = await e.store.saveDesign(d, doc, `Re-themed (${next.name})`); done.push(`theme -> ${next.name}`);
      }
      if (i.name) { d = await e.store.renameDesign(d, i.name); done.push('renamed'); }
      if (!done.length) throw invalid('Nothing to update.', 'Pass name, theme, action, restore_version or document.');
      return e.designOutput(ctx, d, { preview: i.render !== false && !(done.length === 1 && done[0] === 'renamed'), extra: { updated: done, head_version: d.headVersion } });
    },
  }),
  defineTool({
    name: 'duplicate_design', title: 'Duplicate design', group: 'general',
    description: 'Copy a design (its current version) into a new, independent design. Useful before exploring a risky change.',
    shape: { design_id: z.string(), name: z.string().max(120).optional() },
    handler: async (e, ctx, i) => {
      const d = await e.store.getDesign(ctx.projectId, i.design_id);
      const copy = await e.store.createDesign({ projectId: ctx.projectId, name: i.name ?? `${d.name} (copy)`, kind: d.kind, type: d.type, doc: deepClone(d.doc), summary: `Duplicated from ${d.id}` });
      return e.designOutput(ctx, copy, { preview: false, extra: { duplicated_from: d.id } });
    },
  }),
  defineTool({
    name: 'delete_design', title: 'Delete design', group: 'general', destructive: true,
    description: 'Delete a design from the project. Its stored renders and exports remain available as assets.',
    shape: { design_id: z.string() },
    handler: async (e, ctx, i) => { await e.store.deleteDesign(ctx.projectId, i.design_id); return { data: { deleted: true, design_id: i.design_id } }; },
  }),
  defineTool({
    name: 'create_artboard', title: 'Create artboard', group: 'general',
    description: 'Add an artboard to a graphic design: blank (then fill it with edit_graphic add_element), or a copy of an existing artboard adapted to a new size (copy_from). Use presets via `type` or explicit width/height.',
    shape: { design_id: z.string(), name: z.string().max(80).optional(), type: z.string().optional().describe(`Size preset: ${Object.keys(GRAPHIC_TYPES).join(', ')}.`), width: z.number().int().min(16).max(10000).optional(), height: z.number().int().min(16).max(10000).optional(), background: hex.optional(), copy_from: z.string().optional().describe('Artboard id to adapt to the new size.') },
    handler: async (e, ctx, i) => {
      const d = await e.store.getDesign(ctx.projectId, i.design_id);
      if (d.doc.kind !== 'graphic') throw invalid('Artboards belong to graphic designs.', 'For UI designs add a screen with edit_ui_component (op add_screen).');
      if (i.copy_from) return (uiResize(e, ctx, { design_id: i.design_id, type: i.type, width: i.width, height: i.height, artboard_id: i.copy_from, as_new_artboard: true }));
      const preset = i.type ? GRAPHIC_TYPES[i.type] : undefined;
      const width = i.width ?? preset?.width ?? d.doc.artboards[0].width, height = i.height ?? preset?.height ?? d.doc.artboards[0].height;
      const doc = deepClone(d.doc);
      const ab = { id: newId('ab'), name: i.name ?? preset?.label ?? `Artboard ${doc.artboards.length + 1}`, width, height, background: i.background ?? doc.theme.colors.bg, elements: [] };
      doc.artboards.push(ab);
      const saved = await e.store.saveDesign(d, doc, `Added artboard ${ab.name}`);
      return e.designOutput(ctx, saved, { artboardId: ab.id, extra: { artboard_id: ab.id } });
    },
  }),
  defineTool({
    name: 'render_design', title: 'Render design', group: 'general', longRunning: true,
    description: 'Render the current version of a design and return the image(s) so you can look at it. Graphics: PNG per artboard. UI: full-page desktop screenshot (web) or all phone screens side by side (mobile). Renders are stored as assets. For specific viewports use take_design_screenshot; for final files use export_design.',
    shape: { design_id: z.string(), artboard_id: z.string().optional(), screen_id: z.string().optional(), async: asyncFlag },
    handler: async (e, ctx, i) => e.designOutput(ctx, await e.store.getDesign(ctx.projectId, i.design_id), { artboardId: i.artboard_id, screenId: i.screen_id }),
  }),
  defineTool({
    name: 'take_design_screenshot', title: 'Take design screenshot', group: 'general', longRunning: true,
    description: 'Screenshot a design at one or more viewport sizes in a real browser. UI designs: viewports are desktop (1440x900), laptop (1280x800), tablet (834x1112), mobile (390x844 @2x) or custom {width, height}. full_page captures the whole scroll height. Graphics: renders the artboard at `scale`. Each screenshot is stored as an asset and returned as an image.',
    shape: { design_id: z.string(), viewports: z.array(viewportIn).min(1).max(6).optional().describe('Default ["desktop","mobile"] for web, ["mobile"] for mobile apps.'), screen_id: z.string().optional(), artboard_id: z.string().optional(), full_page: z.boolean().optional().describe('Default true for web pages, false for mobile screens.'), scale: z.number().min(0.1).max(4).optional().describe('Graphics only: render scale.'), async: asyncFlag },
    handler: async (e, ctx, i) => {
      const d = await e.store.getDesign(ctx.projectId, i.design_id);
      const shots: Record<string, unknown>[] = []; const images: ToolOutput['images'] = [];
      if (d.doc.kind === 'graphic') {
        const ab = i.artboard_id ? d.doc.artboards.find((a) => a.id === i.artboard_id) : d.doc.artboards[0];
        if (!ab) throw new AdiError('not_found', `Artboard "${i.artboard_id}" was not found.`);
        const r = await renderArtboard(ab, { resolveImage: await e.imageResolver(ctx, d.doc), scale: i.scale ?? 1 });
        const asset = await e.saveFile(ctx, { data: r.data, mime: r.mime, ext: 'png', name: `${d.name} ${ab.name} screenshot`, kind: 'render', source: 'render', width: r.width, height: r.height, folder: `renders/${d.id}` });
        shots.push({ artboard_id: ab.id, ...e.assetView(asset) });
        images.push({ data: Math.max(r.width, r.height) > 1024 ? await sharp(r.data).resize(1024, 1024, { fit: 'inside' }).png().toBuffer() : r.data, mime: 'image/png', label: ab.name });
        return { designId: d.id, data: { design_id: d.id, version: d.version, screenshots: shots }, images };
      }
      if (!browserAvailable()) throw new AdiError('provider_unavailable', 'UI screenshots need Chrome/Chromium, which was not found on this host.', { hint: 'Install Chrome or set ADI_CHROME_PATH.' });
      const screen = findScreen(d.doc, i.screen_id);
      const mobile = screen.layout === 'mobile';
      const vps = (i.viewports ?? (mobile ? ['mobile'] : ['desktop', 'mobile'])).map(toViewport);
      const html = await renderScreenHtml(d.doc, screen.id);
      for (const vp of vps) {
        ctx.signal?.throwIfAborted();
        const shot = await screenshotHtml(html, { viewport: vp, fullPage: i.full_page ?? !mobile });
        const asset = await e.saveFile(ctx, { data: shot.data, mime: 'image/png', ext: 'png', name: `${d.name} ${screen.name} ${vp.name ?? vp.width}`, kind: 'render', source: 'render', width: shot.width, height: shot.height, folder: `renders/${d.id}`, tags: ['screenshot', String(vp.name ?? vp.width)] });
        shots.push({ screen_id: screen.id, viewport: { name: vp.name, width: vp.width, height: vp.height }, page_height: shot.pageHeight, ...e.assetView(asset) });
        images.push({ data: await fitForAgent(shot.data, shot.width, shot.height), mime: 'image/jpeg', label: `${screen.name} @ ${vp.name ?? vp.width}` });
      }
      return { designId: d.id, data: { design_id: d.id, version: d.version, screen_id: screen.id, screenshots: shots }, images };
    },
  }),
  defineTool({
    name: 'inspect_design', title: 'Inspect design', group: 'general',
    description: 'Quality-check any design and get machine-readable issues with ids and suggested corrections. Works for both kinds: graphics are checked for bounds, overflow, contrast against the real rendered background, overlaps, alignment, margins and hierarchy; UI designs are rendered in a browser at several viewports and checked for overflow, clipping, contrast, tap targets and structure. Returns a 0-100 score and `passed`. Loop: create -> inspect_design -> fix -> inspect_design until passed.',
    shape: { design_id: z.string(), auto_fix: z.boolean().optional().describe('Graphics only: apply the suggested fixes automatically.'), viewports: z.array(viewportIn).max(6).optional().describe('UI only.'), screen_id: z.string().optional(), artboard_id: z.string().optional() },
    handler: async (e, ctx, i) => {
      const d = await e.store.getDesign(ctx.projectId, i.design_id);
      if (d.doc.kind === 'graphic') return inspectGraphicTool(e, ctx, { design_id: i.design_id, artboard_id: i.artboard_id, auto_fix: i.auto_fix });
      return uiTools.find((t) => t.name === 'inspect_ui_design')!.handler(e, ctx, { design_id: i.design_id, screen_id: i.screen_id, viewports: i.viewports });
    },
  }),
  defineTool({
    name: 'export_design', title: 'Export design', group: 'general', longRunning: true,
    description: `Export a design to a real file and get a download URL / local path. Graphics: ${GRAPHIC_FORMATS.join(', ')} (svg supports text="live" for editable text; pdf is vector; artboard_id="all" exports every artboard). UI: ${UI_FORMATS.join(', ')} (react = runnable Vite + React + Tailwind v4 project zip; html = self-contained page; tailwind = theme CSS; tokens = DTCG/CSS/Tailwind bundle). Set inline=true to also get text content in the response (for react this returns every source file so you can write them to disk directly). figma = import bundle with documented limitations.`,
    shape: { design_id: z.string(), format: z.string().describe('Target format (see description).'), artboard_id: z.string().optional().describe('Graphics: artboard id, or "all".'), screen_id: z.string().optional(), scale: z.number().min(0.1).max(4).optional().describe('Raster scale (2 = retina).'), quality: z.number().int().min(1).max(100).optional(), text: z.enum(['outlines', 'live']).optional().describe('SVG text mode.'), viewport: viewportIn.optional(), full_page: z.boolean().optional(), inline: z.boolean().optional().describe('Include text content / source files in the response.'), async: asyncFlag },
    handler: async (e, ctx, i) => {
      const d = await e.store.getDesign(ctx.projectId, i.design_id);
      const format = i.format.toLowerCase().replace(/^jpg$/, 'jpeg');
      ctx.progress?.(0.2, `Exporting ${format}`);
      const file = d.doc.kind === 'graphic'
        ? await exportGraphic(d.doc, format, { artboardId: i.artboard_id, scale: i.scale, quality: i.quality, text: i.text, name: d.name, resolveImage: await e.imageResolver(ctx, d.doc) })
        : await exportUi(d.doc, format, { screenId: i.screen_id, viewport: i.viewport ? toViewport(i.viewport) : undefined, name: d.name, fullPage: i.full_page });
      const asset = await e.saveFile(ctx, { data: file.data, mime: file.mime, ext: file.ext, name: file.filename.replace(/\.[a-z0-9]+$/i, ''), kind: 'export', source: 'export', width: file.width, height: file.height, folder: `exports/${d.id}`, tags: ['export', format] });
      const data: Record<string, unknown> = { design_id: d.id, version: d.version, format, filename: file.filename, ...e.assetView(asset), ...(file.note ? { note: file.note } : {}), ...(file.files ? { files: file.files } : {}) };
      if (i.inline) {
        if (format === 'react' && d.doc.kind === 'ui') data.source_files = exportReactProject(d.doc, { name: d.name }).files;
        else if (/^(text\/|image\/svg|application\/json)/.test(file.mime)) data.content = file.data.length <= 600_000 ? file.data.toString('utf8') : `(omitted: ${file.data.length} bytes; download via url/path)`;
      }
      const images: ToolOutput['images'] = /^image\/(png|jpeg|webp)$/.test(file.mime) ? [{ data: await sharp(file.data).resize(1024, 4000, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 84 }).toBuffer(), mime: 'image/jpeg', label: file.filename }] : [];
      return { designId: d.id, data, images };
    },
  }),
  defineTool({
    name: 'import_asset', title: 'Import asset', group: 'general', longRunning: true,
    description: 'Add an image to the project asset library from a public URL, base64 data, or (local servers only) a file path. Files are type-checked by content (PNG, JPEG, WebP, GIF, SVG), size-limited, and SVGs are sanitised. Use the returned asset_id as an image element `src`, as image_asset_id on create tools, or as reference_asset_id for style inspiration.',
    shape: { url: z.string().url().optional(), data_base64: z.string().optional().describe('Base64 file content (a data: URL prefix is accepted).'), path: z.string().optional().describe('Local file path (only when the server allows local paths, e.g. stdio MCP).'), name: z.string().max(120).optional(), tags: z.array(z.string().max(40)).max(12).optional(), async: asyncFlag },
    handler: async (e, ctx, i) => {
      const a = await e.importImage(ctx, i, i.url ? 'import' : 'upload');
      return { data: { ...e.assetView(a), usage: `Use "${a.id}" as an image element src, image_asset_id, or reference_asset_id.` } };
    },
  }),
  defineTool({
    name: 'search_assets', title: 'Search assets', group: 'general', readOnly: true,
    description: 'Search what you can design with. kind="asset" (default) searches the project library of imported/generated images, renders and exports by name or tag; "icon" searches 1,500+ built-in Lucide icons (use the name in icon elements); "font" lists bundled font families and weights; "theme" lists built-in art directions; "template" lists layout recipes and UI block types.',
    shape: { query: z.string().max(100).optional(), kind: z.enum(['asset', 'image', 'render', 'export', 'icon', 'font', 'theme', 'template']).optional(), limit: z.number().int().min(1).max(200).optional() },
    handler: async (e, ctx, i) => {
      const kind = i.kind ?? 'asset', q = (i.query ?? '').toLowerCase();
      if (kind === 'icon') { const icons = searchIcons(i.query ?? '', i.limit ?? 30); return { data: { kind, count: icons.length, icons, usage: 'Graphics: add_element {type:"icon", icon:"<name>", color, width, height}. UI blocks accept the same names in `icon` props (a curated subset is bundled with exported code).' } }; }
      if (kind === 'font') { const fonts = listFonts().filter((f) => !q || `${f.family} ${f.category} ${f.note}`.toLowerCase().includes(q)); return { data: { kind, count: fonts.length, fonts, pairings: TYPE_PAIRINGS } }; }
      if (kind === 'theme') { const themes = THEMES.filter((t) => !q || `${t.name} ${t.keywords.join(' ')}`.includes(q)).map((t) => ({ name: t.name, dark: t.dark, keywords: t.keywords, colors: { bg: t.colors.bg, ink: t.colors.ink, brand: t.colors.brand, accent: t.colors.accent }, fonts: { display: t.fonts.display, body: t.fonts.body } })); return { data: { kind, count: themes.length, themes } }; }
      if (kind === 'template') return { data: { kind, graphic_layouts: Object.entries(RECIPES).map(([name, r]) => ({ name, about: r.about })), graphic_types: Object.entries(GRAPHIC_TYPES).map(([type, t]) => ({ type, ...t })), illustration_styles: ART_KINDS, logo_concepts: LOGO_CONCEPTS, ui_types: Object.entries(UI_TYPES).map(([type, t]) => ({ type, label: t.label, default_sections: t.sections })), ui_blocks: blockCatalog().filter((b) => !q || `${b.type} ${b.about}`.toLowerCase().includes(q)) } };
      const assets = await e.store.listAssets(ctx.projectId, { query: i.query, kinds: kind === 'asset' ? ['image', 'svg'] : kind === 'image' ? ['image', 'svg'] : [kind], limit: i.limit });
      return { data: { kind, count: assets.length, assets: assets.map((a) => e.assetView(a)) } };
    },
  }),
  defineTool({
    name: 'get_task_status', title: 'Get task status', group: 'general', readOnly: true,
    description: 'Check a background task started with async=true (or any past tool call). Returns status (queued, running, succeeded, failed, cancelled), progress 0-1 and, when finished, the same result the tool would have returned synchronously.',
    shape: { task_id: z.string() },
    handler: async (e, ctx, i) => { const t = await e.store.getTask(ctx.projectId, i.task_id); return { data: { task_id: t.id, tool: t.tool, status: t.status, progress: t.progress, ...(t.message ? { message: t.message } : {}), ...(t.designId ? { design_id: t.designId } : {}), ...(t.result ? { result: t.result } : {}), ...(t.error ? { error: t.error } : {}), created_at: t.createdAt, updated_at: t.updatedAt, ...(t.status === 'succeeded' && t.designId ? { hint: 'Call render_design to see the result image.' } : {}) } }; },
  }),
  defineTool({
    name: 'cancel_task', title: 'Cancel task', group: 'general', readOnly: true,
    description: 'Cancel a queued or running background task.',
    shape: { task_id: z.string() },
    handler: async (e, ctx, i) => {
      const t = await e.store.getTask(ctx.projectId, i.task_id);
      if (!['queued', 'running'].includes(t.status)) return { data: { task_id: t.id, cancelled: false, status: t.status, message: `Task already ${t.status}.` } };
      const live = cancelTask(t.id);
      if (!live) await e.store.updateTask(t.id, { status: 'cancelled', message: 'Cancelled.' });
      return { data: { task_id: t.id, cancelled: true } };
    },
  }),
  defineTool({
    name: 'generate_design_variations', title: 'Generate design variations', group: 'graphic', longRunning: true,
    description: 'Create several alternative versions of an existing design, each saved as its own design with a preview. vary="layout" keeps the theme and changes composition; "theme" keeps the layout and changes art direction; "both" changes both. Works for graphics, logos (different symbol concepts) and UI designs (different section variants and themes). Copy stays the same.',
    shape: { design_id: z.string(), count: z.number().int().min(2).max(6).optional().describe('Default 3.'), vary: z.enum(['layout', 'theme', 'both']).optional().describe('Default both.'), async: asyncFlag },
    handler: async (e, ctx, i) => {
      const src = await e.store.getDesign(ctx.projectId, i.design_id);
      const count = i.count ?? 3, vary = i.vary ?? 'both';
      const out: Record<string, unknown>[] = []; const images: ToolOutput['images'] = [];
      for (let n = 1; n <= count; n++) {
        ctx.signal?.throwIfAborted();
        let doc: GraphicDoc | UIDoc;
        if (src.doc.kind === 'graphic') {
          const g = src.doc, ab = g.artboards[0];
          const theme = vary === 'layout' ? g.theme : resolveTheme({ style: g.meta.style, description: g.meta.description, variant: n, seed: (g.meta.seed ?? 1) + n });
          if (g.meta.type === 'logo') {
            const cur = LOGO_CONCEPTS.indexOf((g.meta.recipe ?? '').replace('logo:', '') as LogoConcept);
            doc = composeLogo({ name: g.meta.content?.brand ?? src.name, tagline: g.meta.content?.subheadline, description: g.meta.description, style: g.meta.style, concept: vary === 'theme' ? (LOGO_CONCEPTS[cur] ?? undefined) : LOGO_CONCEPTS[(Math.max(0, cur) + n) % LOGO_CONCEPTS.length], ...(vary === 'layout' ? { colors: g.theme.colors, fonts: { display: g.theme.fonts.display, body: g.theme.fonts.body } } : { variant: n * LOGO_CONCEPTS.length }), seed: g.meta.seed }).doc;
          } else {
            if (!g.meta.content) throw invalid('This graphic was not generated from a brief, so variations cannot be derived.', 'Duplicate it and edit the copy instead.');
            const base = (g.meta.variant ?? 0);
            doc = composeGraphic({ type: g.meta.type, dimensions: { width: ab.width, height: ab.height }, description: g.meta.description, style: g.meta.style, content: g.meta.content, image: g.meta.imageAssetId, resolvedTheme: theme, seed: (g.meta.seed ?? 1) + (vary === 'theme' ? 0 : n), variant: vary === 'theme' ? base : base + n, ...(vary === 'theme' && g.meta.recipe && RECIPES[g.meta.recipe] ? { layout: g.meta.recipe } : {}) }).doc;
          }
        } else {
          const u = src.doc;
          const theme = vary === 'layout' ? u.theme : resolveTheme({ style: u.meta.style, description: u.meta.description, variant: n, seed: (u.meta.seed ?? 1) + n });
          // Re-compose for fresh structural variants, then carry over the source copy block by block.
          const made = composeUi({ type: u.meta.type === 'component' || u.meta.type === 'design_system' ? 'landing_page' : u.meta.type, description: u.meta.description, style: u.meta.style, brand: u.meta.brand, platform: u.platform, resolvedTheme: theme, variant: n, sections: u.screens[0].layout === 'page' ? u.screens[0].blocks.map((b) => b.type) : undefined, screens: u.screens[0].layout === 'mobile' ? u.screens.map((s) => s.name) : undefined }).doc;
          if (vary === 'theme' || u.meta.type === 'component' || u.meta.type === 'design_system') doc = { ...deepClone(u), theme };
          else {
            doc = made;
            doc.screens.forEach((s, si) => s.blocks.forEach((b, bi) => { const from = u.screens[si]?.blocks[bi]; if (from && from.type === b.type) b.props = deepClone(from.props); }));
          }
        }
        const design = await e.store.createDesign({ projectId: ctx.projectId, name: `${src.name} (variation ${n})`, kind: src.kind, type: src.type, doc, summary: `Variation ${n} of ${src.id}` });
        const p = await e.preview(ctx, design, { maxImages: 1 });
        out.push({ design_id: design.id, name: design.name, ...describeDoc(doc), previews: p.previews });
        images.push(...p.images.slice(0, 1).map((im) => ({ ...im, label: `Variation ${n}` })));
        ctx.progress?.(n / count);
      }
      return { data: { source_design_id: src.id, variations: out, hint: 'Continue with the one you prefer; delete_design the rest.' }, images };
    },
  }),
  defineTool({
    name: 'analyze_design_reference', title: 'Analyze design reference', group: 'general', longRunning: true,
    description: 'Analyse a screenshot or design image and extract its visual characteristics: dominant palette, light/dark scheme, saturation, contrast and density, plus the closest built-in themes and a suggested theme you can reuse. With a vision-capable LLM configured it also describes layout and typography. Use the result (or just pass reference_asset_id to a create tool) to make an original design in a similar spirit; nothing from the reference is copied.',
    shape: { asset_id: z.string().optional(), url: z.string().url().optional(), data_base64: z.string().optional(), save_as_design_system: z.string().max(80).optional().describe('Save the suggested theme as a design system with this name.'), async: asyncFlag },
    handler: async (e, ctx, i) => {
      const asset = i.asset_id ? await e.store.getAsset(ctx.projectId, i.asset_id) : await e.importImage(ctx, { url: i.url, data_base64: i.data_base64, name: 'reference', tags: ['reference'] });
      const buf = await e.storage.get(asset.storageKey);
      const a = await e.analyzeAsset(ctx, asset.id);
      const mood = [a.dark ? 'dark' : 'light', a.saturation > 0.12 ? 'vibrant' : a.saturation < 0.04 ? 'monochrome' : 'restrained', a.density > 0.22 ? 'dense' : a.density < 0.08 ? 'minimal' : 'balanced', a.contrast > 10 ? 'high-contrast' : 'soft'];
      const suggested = resolveTheme({ style: mood.join(' '), dark: a.dark, palette: a.accents.length ? a.accents.slice(0, 2) : [a.foreground] });
      const data: Record<string, unknown> = { reference_asset_id: asset.id, size: { width: a.width, height: a.height }, palette: a.palette, background: a.background, foreground: a.foreground, accents: a.accents, scheme: a.dark ? 'dark' : 'light', saturation: a.saturation, contrast_ratio: a.contrast, visual_density: a.density, mood, suggested_theme: { name: suggested.name, colors: suggested.colors, fonts: suggested.fonts }, how_to_use: `Pass reference_asset_id="${asset.id}" to any create tool, or palette=${JSON.stringify(a.accents.slice(0, 2))} with style="${mood.join(', ')}".` };
      const llm = await e.providers.llm().catch(() => null);
      if (llm && asset.mime !== 'image/svg+xml') {
        try {
          const small = await sharp(buf).resize(1200, 1200, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
          data.description = (await llm.complete({ system: 'You are a design director. Describe visual style precisely and briefly. Do not transcribe brand names or copy.', prompt: 'Describe this design reference in under 120 words: layout structure, typography character (serif/sans, weight, scale contrast), spacing density, shape language (radius, borders, shadows), imagery style and overall mood.', images: [{ mime: 'image/jpeg', data: small }], maxTokens: 400, signal: ctx.signal })).trim();
          data.described_by = `${llm.id} (${llm.model})`;
        } catch (err) { data.description_error = (err as Error).message.slice(0, 160); }
      } else data.note = 'Configure a vision-capable LLM provider for a written description of layout and typography. Palette and tone analysis is native.';
      if (i.save_as_design_system) { const ds = await e.store.createDesignSystem(ctx.projectId, i.save_as_design_system, suggested, `reference:${asset.id}`); data.design_system_id = ds.id; }
      return { data };
    },
  }),
  defineTool({
    name: 'generate_color_palette', title: 'Generate colour palette', group: 'general', readOnly: true,
    description: 'Generate a harmonious palette and tonal scales (50-950) from one seed colour, with WCAG contrast figures. Schemes: complementary, analogous, triadic, split, mono.',
    shape: { seed_color: hex, scheme: z.enum(['complementary', 'analogous', 'triadic', 'split', 'mono']).optional() },
    handler: async (_e, _ctx, i) => {
      const p = generatePalette(i.seed_color, i.scheme ?? 'complementary');
      const r = (a: string, b: string) => Math.round(contrastRatio(a, b) * 100) / 100;
      return { data: { scheme: i.scheme ?? 'complementary', palette: p, scales: { brand: tonalScale(p.brand), accent: tonalScale(p.accent) }, contrast: { brand_on_light: r(p.brand, p.neutralLight), brand_on_dark: r(p.brand, p.neutralDark), white_on_brand: r('#ffffff', p.brand), dark_on_accent: r(p.neutralDark, p.accent) }, usage: `Pass palette=["${p.brand}","${p.accent}"] to any create tool or create_design_system.` } };
    },
  }),
  defineTool({
    name: 'get_design_capabilities', title: 'Get design capabilities', group: 'general', readOnly: true,
    description: 'Discover everything this design engine can do: graphic types and sizes, layout recipes, illustration styles, logo concepts, UI types, UI block catalog, built-in themes, fonts, export formats, rendering availability and configured AI providers. Call this once when unsure what to pass to another tool.',
    shape: { section: z.enum(['all', 'graphics', 'ui', 'themes', 'fonts', 'exports', 'providers']).optional() },
    handler: async (e, _ctx, i) => {
      const s = i.section ?? 'all', want = (k: string) => s === 'all' || s === k;
      return { data: {
        ...(want('graphics') ? { graphics: { types: Object.fromEntries(Object.entries(GRAPHIC_TYPES).map(([k, v]) => [k, `${v.width}x${v.height} ${v.label}`])), layouts: Object.fromEntries(Object.entries(RECIPES).map(([k, v]) => [k, v.about])), illustration_styles: ART_KINDS, logo_concepts: LOGO_CONCEPTS, element_types: ['text', 'rect', 'ellipse', 'line', 'path', 'image', 'icon', 'pattern', 'group'], element_roles: ['headline', 'subheadline', 'body', 'eyebrow', 'cta', 'brand', 'footer', 'stat', 'image', 'decoration', 'logo-mark'] } } : {}),
        ...(want('ui') ? { ui: { types: Object.fromEntries(Object.entries(UI_TYPES).map(([k, v]) => [k, v.label])), blocks: blockCatalog(), viewports: VIEWPORTS, mobile_domains: ['banking / finance', 'e-commerce', 'social', 'health / fitness', 'general'] } } : {}),
        ...(want('themes') ? { themes: THEMES.map((t) => ({ name: t.name, dark: t.dark, keywords: t.keywords.slice(0, 8), brand: t.colors.brand, fonts: `${t.fonts.display} / ${t.fonts.body}` })) } : {}),
        ...(want('fonts') ? { fonts: listFonts().map((f) => ({ family: f.family, category: f.category, weights: f.weights })), type_pairings: TYPE_PAIRINGS.map((p) => `${p.name}: ${p.display} / ${p.body}`) } : {}),
        ...(want('exports') ? { export_formats: { graphic: GRAPHIC_FORMATS, ui: UI_FORMATS } } : {}),
        ...(want('providers') ? { rendering: { graphics: 'resvg (always available)', ui_screenshots: browserAvailable() ? 'chrome (available)' : 'unavailable: Chrome/Chromium not found' }, providers: await e.providers.status() } : {}),
      } };
    },
  }),
];

/** Shared by create_artboard(copy_from) so it behaves exactly like resize_design as_new_artboard. */
async function uiResize(e: Engine, ctx: Parameters<ToolDef['handler']>[1], input: Record<string, unknown>): Promise<ToolOutput> {
  const { graphicTools } = await import('./tools-graphic.ts');
  return graphicTools.find((t) => t.name === 'resize_design')!.handler(e, ctx, input as never);
}

export { applyUiOps, flatten, dimensions };
