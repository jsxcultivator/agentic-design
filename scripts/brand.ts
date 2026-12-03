/**
 * Builds the project's own brand assets with the graphics engine (docs/brand/).
 * Run: node_modules/.bin/tsx scripts/brand.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import type { Artboard, GraphicDoc } from '@adi/shared';
import { resolveTheme } from '@adi/design-system';
import { applyGraphicOps, artboardToSvg } from '@adi/graphics-engine';
import { renderArtboard } from '@adi/renderer';

const out = path.resolve('docs/brand');
fs.mkdirSync(out, { recursive: true });

// The mark: a square with a quarter circle taken out of one corner, and the point that was dragged out of it.
const MARK = 'M0 0H100V36A64 64 0 0 0 36 100H0Z M82 64A18 18 0 1 0 82 100A18 18 0 1 0 82 64Z';
const mark = (x: number, y: number, size: number, fill: string) => ({ type: 'path', name: 'mark', role: 'logo-mark', d: MARK, viewBox: [100, 100], x, y, width: size, height: size, fill });

function build(name: string, width: number, height: number, background: string, elements: Record<string, unknown>[]): Artboard {
  const doc: GraphicDoc = { kind: 'graphic', theme: resolveTheme({ theme: 'mono-noir' }), artboards: [{ id: 'ab_brand', name, width, height, background, elements: [] }], meta: { type: 'custom', description: name } as GraphicDoc['meta'] };
  return applyGraphicOps(doc, elements.map((element) => ({ op: 'add_element' as const, element }))).doc.artboards[0];
}
async function save(file: string, ab: Artboard, scale = 1) {
  fs.writeFileSync(path.join(out, `${file}.svg`), artboardToSvg(ab));
  fs.writeFileSync(path.join(out, `${file}.png`), (await renderArtboard(ab, { scale })).data);
  console.log(`docs/brand/${file}.svg + .png`);
}

// ---- logo tile (app icon, favicon)
await save('logo', build('Logo', 512, 512, '#000000', [mark(136, 136, 240, '#ffffff')]));
// ---- bare marks for light and dark surfaces
await save('mark-dark', build('Mark for light backgrounds', 240, 240, '#ffffff', [mark(40, 40, 160, '#000000')]));

// ---- banner (README header, social preview 2:1)
const W = 1280, H = 640;
const word = 'Agentic Design';
await save('banner', build('Banner', W, H, '#000000', [
  { type: 'pattern', name: 'grid', role: 'decoration', pattern: 'grid', x: 0, y: 0, width: W, height: H, color: '#ffffff', scale: 64, weight: 1, opacity: 0.24 },
  // Vignette: the grid is only visible around the centre.
  { type: 'rect', name: 'vignette', role: 'decoration', x: 0, y: 0, width: W, height: H, fill: { type: 'radial', cx: 0.5, cy: 0.5, r: 0.62, stops: [{ offset: 0, color: '#000000', opacity: 0 }, { offset: 0.55, color: '#000000', opacity: 0.55 }, { offset: 1, color: '#000000', opacity: 1 }] } },
  { type: 'rect', name: 'horizon', role: 'decoration', x: 0, y: H - 1, width: W, height: 1, fill: { type: 'linear', angle: 90, stops: [{ offset: 0, color: '#ffffff', opacity: 0 }, { offset: 0.5, color: '#ffffff', opacity: 0.5 }, { offset: 1, color: '#ffffff', opacity: 0 }] } },
  mark(W / 2 - 36, 150, 72, '#ffffff'),
  { type: 'text', name: 'wordmark', role: 'brand', text: word, x: 0, y: 262, width: W, align: 'center', fontFamily: 'Inter', fontWeight: 700, fontSize: 92, letterSpacing: -0.045, lineHeight: 1.05, fill: '#ffffff' },
  { type: 'text', name: 'tagline', role: 'subheadline', text: 'Design tools for AI agents', x: 0, y: 384, width: W, align: 'center', fontFamily: 'Inter', fontWeight: 400, fontSize: 30, letterSpacing: -0.01, fill: '#a1a1a1' },
  { type: 'text', name: 'caption', role: 'label', text: 'Real graphics and interfaces over MCP and REST', x: 0, y: 536, width: W, align: 'center', fontFamily: 'JetBrains Mono', fontWeight: 400, fontSize: 17, fill: '#6b6b6b' },
]), 2);
