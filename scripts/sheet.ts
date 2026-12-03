// Dev utility: render a contact sheet of graphic briefs to eyeball layout quality.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { composeGraphic, composeLogo, composeIllustration, type GraphicBrief } from '@adi/graphics-engine';
import { renderArtboard } from '../packages/renderer/src/raster.ts';

const out = path.resolve('examples/output/tmp');
fs.mkdirSync(out, { recursive: true });
const which = process.argv[2] ?? 'social';
const sets: Record<string, GraphicBrief[]> = {
  social: [0, 1, 2, 3, 4, 5].map((variant) => ({ type: 'instagram_post', description: 'A premium promotional graphic for a technology brand', style: 'modern, bold, editorial', variant })),
  themes: ['luxury gold', 'playful vibrant food', 'organic wellness', 'swiss poster', 'retro vintage', 'developer terminal', 'fintech trust', 'sport energy'].map((style, i) => ({ type: 'instagram_square', description: `Launch announcement for Northwind, ${style}`, style, content: { headline: 'Meet the new Northwind', subheadline: 'Faster, calmer, and built around the way your team already works.', cta: 'Try it free', eyebrow: 'Now in beta', brand: 'Northwind' }, variant: i % 3 })),
  wide: [
    { type: 'banner', description: 'Summer sale banner for Solstice outdoor gear', style: 'bold energetic', content: { headline: 'Summer sale: up to 40% off', subheadline: 'Tents, packs and trail shoes. This week only.', cta: 'Shop now', brand: 'Solstice' } },
    { type: 'leaderboard', description: 'ad for a fintech app', style: 'fintech', content: { headline: 'Banking that keeps up with you', cta: 'Open account', brand: 'Kite' } },
    { type: 'presentation_slide', description: 'Q3 results', style: 'minimal editorial', content: { headline: 'Q3 in three numbers', eyebrow: 'Board update', bullets: ['Revenue grew 38% year over year', 'Net retention reached 124%', 'Payback period fell to 9 months'], brand: 'Northwind', footer: 'October 2026', stat: '38%' } },
    { type: 'presentation_slide', description: 'title slide', style: 'dark tech bold', content: { headline: 'The state of agent infrastructure', subheadline: 'What we learned shipping tools to ten thousand autonomous agents.', brand: 'ADI', footer: '2026' } },
    { type: 'advertisement', description: 'Black friday sale ad for sneakers', style: 'sport bold', content: { stat: '50% OFF', headline: 'Black Friday starts now', subheadline: 'Every pair, every size, until Monday.', cta: 'Shop the drop', brand: 'STRIDE' } },
    { type: 'twitter_post', description: 'conference announcement', style: 'creative gradient event', content: { headline: 'Design Systems Week returns', subheadline: 'Five days of talks on tokens, tooling and taste.', eyebrow: 'March 3 to 7, Lisbon', cta: 'Get tickets', brand: 'DSW 26' } },
  ],
};
const tiles: { buf: Buffer; w: number; h: number }[] = [];
if (which === 'logo') {
  for (let v = 0; v < 8; v++) { const { doc } = composeLogo({ name: ['Northwind', 'Kite Bank', 'Solstice', 'Ember', 'Lumen Labs', 'Atlas', 'Verde', 'Halo'][v], tagline: v % 2 ? 'Built for what comes next' : undefined, style: ['minimal', 'fintech', 'organic', 'warm restaurant', 'tech', 'swiss', 'wellness', 'luxury'][v], variant: v, seed: 5 });
    for (const ab of [doc.artboards[0], doc.artboards[3]]) { const r = await renderArtboard(ab, { maxSide: 480 }); tiles.push({ buf: r.data, w: r.width, h: r.height }); } }
} else if (which === 'art') {
  for (const art of ['bauhaus', 'mesh', 'landscape', 'orbits', 'waves', 'blobs', 'rays', 'stack'] as const) for (const style of ['tech dark', 'playful']) { const { doc } = composeIllustration({ art, style, dimensions: { width: 800, height: 600 } }); const r = await renderArtboard(doc.artboards[0], { maxSide: 400 }); tiles.push({ buf: r.data, w: r.width, h: r.height }); }
} else {
  for (const b of sets[which]) { const t0 = Date.now(); const { doc } = composeGraphic(b); const r = await renderArtboard(doc.artboards[0], { maxSide: 620 }); console.log(doc.meta.recipe, doc.theme.name, Date.now() - t0, 'ms'); tiles.push({ buf: r.data, w: r.width, h: r.height }); }
}
const cols = which === 'wide' ? 2 : which === 'logo' || which === 'art' ? 4 : 3, gap = 16;
const cw = Math.max(...tiles.map((t) => t.w)), ch = Math.max(...tiles.map((t) => t.h));
const rows = Math.ceil(tiles.length / cols);
const sheet = sharp({ create: { width: cols * (cw + gap) + gap, height: rows * (ch + gap) + gap, channels: 3, background: '#808080' } })
  .composite(tiles.map((t, i) => ({ input: t.buf, left: gap + (i % cols) * (cw + gap), top: gap + Math.floor(i / cols) * (ch + gap) })));
const file = path.join(out, `sheet-${which}.png`);
await sheet.png().toFile(file);
console.log(file);
