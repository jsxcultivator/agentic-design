import { zipSync, strToU8 } from 'fflate';
import { PDFDocument } from 'pdf-lib';
import { type Artboard, type GraphicDoc, type UIDoc, type Viewport, VIEWPORTS, AdiError, invalid, notFound, slugify } from '@adi/shared';
import { generateTokens, themeToTailwindCss, tokensToCssVars, tokensToDTCG } from '@adi/design-system';
import { artboardToSvg, fontFaceCss, flatten, type SvgOptions } from '@adi/graphics-engine';
import { exportReactProject, findScreen, renderBoardHtml, renderScreenHtml } from '@adi/ui-engine';
import { browserAvailable, pdfFromHtml, rasterizeSvg, screenshotHtml } from '@adi/renderer';

export const GRAPHIC_FORMATS = ['png', 'jpeg', 'webp', 'svg', 'pdf', 'json', 'figma'] as const;
export const UI_FORMATS = ['react', 'html', 'tailwind', 'tokens', 'json', 'png', 'jpeg', 'pdf', 'figma'] as const;
export type GraphicFormat = (typeof GRAPHIC_FORMATS)[number];
export type UiFormat = (typeof UI_FORMATS)[number];

export interface ExportFile { data: Buffer; mime: string; ext: string; filename: string; width?: number; height?: number; note?: string; files?: string[] }
export interface GraphicExportOptions extends Pick<SvgOptions, 'resolveImage'> {
  artboardId?: string;
  /** Raster scale multiplier (1 = document pixels, 2 = retina). */
  scale?: number;
  quality?: number;
  /** SVG only: `live` keeps editable <text> with embedded fonts; `outlines` (default) converts text to paths. */
  text?: 'outlines' | 'live';
  name?: string;
}

const zip = (files: Record<string, string | Buffer>) => Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === 'string' ? strToU8(v) : new Uint8Array(v)])), { level: 6 }));

function pickArtboard(doc: GraphicDoc, id?: string): Artboard {
  if (!id) return doc.artboards[0];
  const ab = doc.artboards.find((a) => a.id === id || a.name.toLowerCase() === id.toLowerCase());
  if (!ab) throw notFound('Artboard', id, `Available: ${doc.artboards.map((a) => `${a.id} (${a.name})`).join(', ')}`);
  return ab;
}

/** SVG with live, selectable text. Fonts are embedded so the file renders the same anywhere. */
function liveSvg(ab: Artboard, o: GraphicExportOptions, layerNames = false): string {
  const fams = [...new Set(flatten(ab.elements).flatMap((e) => (e.type === 'text' ? [e.fontFamily] : [])))];
  const weights = [...new Set(flatten(ab.elements).flatMap((e) => (e.type === 'text' ? [e.fontWeight ?? 400] : [])))];
  const svg = artboardToSvg(ab, { resolveImage: o.resolveImage, text: 'live', layerNames });
  return fams.length ? svg.replace('<defs>', `<defs><style>${fontFaceCss(fams, weights, { italics: true })}</style>`) : svg;
}

async function artboardPdf(ab: Artboard, o: GraphicExportOptions): Promise<{ data: Buffer; vector: boolean }> {
  const svg = artboardToSvg(ab, { resolveImage: o.resolveImage, text: 'outlines' });
  if (browserAvailable()) {
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>@page{size:${ab.width}px ${ab.height}px;margin:0}html,body{margin:0;padding:0}svg{display:block}</style></head><body>${svg}</body></html>`;
    return { data: await pdfFromHtml(html, ab), vector: true };
  }
  // No browser on this host: embed a 2x raster so PDF export still works.
  const png = await rasterizeSvg(svg, ab, { scale: Math.min(2, 6000 / Math.max(ab.width, ab.height)) });
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([ab.width * 0.75, ab.height * 0.75]);
  page.drawImage(await pdf.embedPng(png.data), { x: 0, y: 0, width: ab.width * 0.75, height: ab.height * 0.75 });
  return { data: Buffer.from(await pdf.save()), vector: false };
}

export async function exportGraphic(doc: GraphicDoc, format: string, o: GraphicExportOptions = {}): Promise<ExportFile> {
  if (!(GRAPHIC_FORMATS as readonly string[]).includes(format)) throw invalid(`Format "${format}" is not available for graphics.`, `Use one of: ${GRAPHIC_FORMATS.join(', ')}.`);
  const all = o.artboardId === 'all';
  const ab = all ? doc.artboards[0] : pickArtboard(doc, o.artboardId);
  const base = slugify(o.name ?? doc.meta.content?.brand ?? doc.meta.type ?? 'design');
  const one = doc.artboards.length === 1 || !all;
  const fname = (a: Artboard, ext: string) => `${base}${doc.artboards.length > 1 ? `-${slugify(a.name)}` : ''}.${ext}`;
  switch (format as GraphicFormat) {
    case 'png': case 'jpeg': case 'webp': {
      const ext = format === 'jpeg' ? 'jpg' : format;
      const render = async (a: Artboard) => rasterizeSvg(artboardToSvg(a, { resolveImage: o.resolveImage, text: 'outlines' }), a, { scale: o.scale ?? 1, format: format as 'png', quality: o.quality, background: format === 'jpeg' ? '#ffffff' : undefined });
      if (one) { const r = await render(ab); return { data: r.data, mime: r.mime, ext, filename: fname(ab, ext), width: r.width, height: r.height }; }
      const files: Record<string, Buffer> = {};
      for (const a of doc.artboards) files[fname(a, ext)] = (await render(a)).data;
      return { data: zip(files), mime: 'application/zip', ext: 'zip', filename: `${base}-${format}.zip`, files: Object.keys(files) };
    }
    case 'svg': {
      const make = (a: Artboard) => (o.text === 'live' ? liveSvg(a, o) : artboardToSvg(a, { resolveImage: o.resolveImage, text: 'outlines' }));
      if (one) return { data: Buffer.from(make(ab), 'utf8'), mime: 'image/svg+xml', ext: 'svg', filename: fname(ab, 'svg'), width: ab.width, height: ab.height, note: o.text === 'live' ? 'Text is live and editable; fonts are embedded as @font-face.' : 'Text is converted to outlines for identical rendering everywhere. Pass text="live" for editable text.' };
      const files = Object.fromEntries(doc.artboards.map((a) => [fname(a, 'svg'), make(a)]));
      return { data: zip(files), mime: 'application/zip', ext: 'zip', filename: `${base}-svg.zip`, files: Object.keys(files) };
    }
    case 'pdf': {
      if (one) { const r = await artboardPdf(ab, o); return { data: r.data, mime: 'application/pdf', ext: 'pdf', filename: fname(ab, 'pdf'), width: ab.width, height: ab.height, note: r.vector ? 'Vector PDF, one page sized to the artboard.' : 'Raster PDF (no Chrome available on this host for vector output).' }; }
      const merged = await PDFDocument.create();
      for (const a of doc.artboards) { const src = await PDFDocument.load((await artboardPdf(a, o)).data); const [pg] = await merged.copyPages(src, [0]); merged.addPage(pg); }
      return { data: Buffer.from(await merged.save()), mime: 'application/pdf', ext: 'pdf', filename: `${base}.pdf`, note: `${doc.artboards.length} pages, one per artboard.` };
    }
    case 'json':
      return { data: Buffer.from(JSON.stringify(doc, null, 2), 'utf8'), mime: 'application/json', ext: 'json', filename: `${base}.adi.json`, note: 'Full editable ADI document. Load it back with update_design({ design_id, document }).' };
    case 'figma': {
      const files: Record<string, string> = {};
      for (const a of doc.artboards) files[`frames/${slugify(a.name)}.svg`] = liveSvg(a, o, true);
      files['tokens.json'] = JSON.stringify(tokensToDTCG(generateTokens(doc.theme)), null, 2);
      files['document.adi.json'] = JSON.stringify(doc, null, 2);
      files['README.md'] = FIGMA_README(doc.artboards.map((a) => `frames/${slugify(a.name)}.svg`), false);
      return { data: zip(files), mime: 'application/zip', ext: 'zip', filename: `${base}-figma.zip`, files: Object.keys(files), note: 'Drag the SVGs into Figma: each becomes a frame with named, editable layers and live text. tokens.json imports with Tokens Studio.' };
    }
  }
  throw new AdiError('internal', 'Unhandled format.');
}

const FIGMA_README = (frames: string[], ui: boolean) => `# Figma import bundle (generated by ADI)

Figma has no public API for creating files, so this bundle uses the import paths Figma supports natively.

## Frames
${frames.map((f) => `- \`${f}\``).join('\n')}

${ui ? 'These are pixel-accurate renders of each screen. Drag them into Figma as reference frames. For editable layers, open `html/*.html` in a browser and capture it with the free **html.to.design** plugin, which converts live HTML into Figma layers with auto layout.' : 'Drag any SVG onto the Figma canvas. Each element arrives as a named vector layer; text stays live and editable (install the listed Google Fonts first so Figma can match them).'}

## Design tokens
\`tokens.json\` follows the W3C Design Tokens (DTCG) format. Import it with **Tokens Studio for Figma** (Tools -> Load from file) to create colour, type, spacing and radius styles/variables.

## Limitations
- Effects such as blur, blend modes and masks import as Figma equivalents where they exist; grain patterns are flattened.
- Auto layout and components are not created from SVG. Use the html.to.design route for UI when you need auto layout.
`;

export interface UiExportOptions { screenId?: string; viewport?: string | Viewport; name?: string; fullPage?: boolean }

export async function exportUi(doc: UIDoc, format: string, o: UiExportOptions = {}): Promise<ExportFile> {
  if (!(UI_FORMATS as readonly string[]).includes(format)) throw invalid(`Format "${format}" is not available for UI designs.`, `Use one of: ${UI_FORMATS.join(', ')}.`);
  const base = slugify(o.name ?? doc.meta.brand ?? doc.meta.type ?? 'design');
  const tokens = generateTokens(doc.theme);
  const vpOf = (layout: string): Viewport => (typeof o.viewport === 'object' ? o.viewport : VIEWPORTS[o.viewport ?? (layout === 'mobile' ? 'mobile' : 'desktop')] ?? VIEWPORTS.desktop);
  switch (format as UiFormat) {
    case 'react': {
      const r = exportReactProject(doc, { name: base });
      return { data: zip(r.files), mime: 'application/zip', ext: 'zip', filename: `${base}-react.zip`, files: Object.keys(r.files), note: `Vite + React 19 + Tailwind CSS v4 project. Run npm install && npm run dev. Screens: ${r.screens.map((s) => s.component).join(', ')}.` };
    }
    case 'html': {
      const screens = o.screenId ? [findScreen(doc, o.screenId)] : doc.screens;
      if (screens.length === 1) return { data: Buffer.from(await renderScreenHtml(doc, screens[0].id, { fonts: 'link', annotate: false }), 'utf8'), mime: 'text/html', ext: 'html', filename: `${base}.html`, note: 'Single self-contained HTML file with compiled Tailwind CSS inlined. Fonts load from Google Fonts.' };
      const files: Record<string, string> = {};
      for (const s of screens) files[`${slugify(s.name)}.html`] = await renderScreenHtml(doc, s.id, { fonts: 'link', annotate: false });
      return { data: zip(files), mime: 'application/zip', ext: 'zip', filename: `${base}-html.zip`, files: Object.keys(files) };
    }
    case 'tailwind':
      return { data: Buffer.from(`@import "tailwindcss";\n\n${themeToTailwindCss(doc.theme)}`, 'utf8'), mime: 'text/css', ext: 'css', filename: `${base}-theme.css`, note: 'Tailwind CSS v4 theme (@theme block). Import it as your app stylesheet.' };
    case 'tokens': {
      const files = { 'tokens.json': JSON.stringify(tokensToDTCG(tokens), null, 2), 'tokens.css': tokensToCssVars(tokens), 'tailwind-theme.css': themeToTailwindCss(doc.theme), 'tokens.raw.json': JSON.stringify(tokens, null, 2) };
      return { data: zip(files), mime: 'application/zip', ext: 'zip', filename: `${base}-tokens.zip`, files: Object.keys(files), note: 'W3C DTCG JSON, CSS custom properties and a Tailwind v4 theme.' };
    }
    case 'json':
      return { data: Buffer.from(JSON.stringify(doc, null, 2), 'utf8'), mime: 'application/json', ext: 'json', filename: `${base}.adi.json`, note: 'Full editable ADI document.' };
    case 'png': case 'jpeg': {
      const screen = findScreen(doc, o.screenId);
      const vp = vpOf(screen.layout);
      const shot = await screenshotHtml(await renderScreenHtml(doc, screen.id, { annotate: false }), { viewport: vp, fullPage: o.fullPage ?? screen.layout !== 'mobile', format: format as 'png' });
      return { data: shot.data, mime: shot.mime, ext: format === 'jpeg' ? 'jpg' : 'png', filename: `${base}-${slugify(screen.name)}-${vp.name ?? vp.width}.${format === 'jpeg' ? 'jpg' : 'png'}`, width: shot.width, height: shot.height };
    }
    case 'pdf': {
      const screen = findScreen(doc, o.screenId);
      const vp = vpOf(screen.layout);
      const html = await renderScreenHtml(doc, screen.id, { annotate: false });
      const probe = await screenshotHtml(html, { viewport: { ...vp, deviceScaleFactor: 1 }, fullPage: false, format: 'jpeg', quality: 10 });
      const height = Math.min(Math.max(vp.height, probe.pageHeight), 14000);
      return { data: await pdfFromHtml(html.replace('</head>', `<style>@page{size:${vp.width}px ${height}px;margin:0}</style></head>`), { width: vp.width, height }), mime: 'application/pdf', ext: 'pdf', filename: `${base}-${slugify(screen.name)}.pdf`, width: vp.width, height };
    }
    case 'figma': {
      const files: Record<string, string | Buffer> = {};
      const frames: string[] = [];
      for (const s of doc.screens) {
        const vp = vpOf(s.layout);
        const html = await renderScreenHtml(doc, s.id, { annotate: false });
        files[`html/${slugify(s.name)}.html`] = await renderScreenHtml(doc, s.id, { fonts: 'link', annotate: false });
        files[`frames/${slugify(s.name)}.png`] = (await screenshotHtml(html, { viewport: vp, fullPage: s.layout !== 'mobile' })).data;
        frames.push(`frames/${slugify(s.name)}.png`);
      }
      files['tokens.json'] = JSON.stringify(tokensToDTCG(tokens), null, 2);
      files['README.md'] = FIGMA_README(frames, true);
      return { data: zip(files), mime: 'application/zip', ext: 'zip', filename: `${base}-figma.zip`, files: Object.keys(files), note: 'Reference frames, HTML for the html.to.design plugin, and DTCG tokens for Tokens Studio.' };
    }
  }
  throw new AdiError('internal', 'Unhandled format.');
}

export { renderBoardHtml };
