import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import opentype from 'opentype.js';

const require = createRequire(import.meta.url);

/** Bundled open-source (OFL) font families. Every family is usable in graphics and UI designs. */
export const FONT_FAMILIES: Record<string, { pkg: string; category: 'sans' | 'serif' | 'display' | 'mono'; italic?: boolean; note: string }> = {
  'Inter': { pkg: 'inter', category: 'sans', note: 'Neutral UI workhorse; excellent at small sizes.' },
  'DM Sans': { pkg: 'dm-sans', category: 'sans', note: 'Low-contrast geometric sans; friendly body text.' },
  'Manrope': { pkg: 'manrope', category: 'sans', note: 'Modern semi-rounded sans for product UI.' },
  'Sora': { pkg: 'sora', category: 'sans', note: 'Wide geometric sans with a technical feel.' },
  'Space Grotesk': { pkg: 'space-grotesk', category: 'sans', note: 'Quirky grotesk; strong for tech headlines.' },
  'Archivo': { pkg: 'archivo', category: 'sans', note: 'Sturdy grotesque, great heavy weights for posters.' },
  'Bricolage Grotesque': { pkg: 'bricolage-grotesque', category: 'display', note: 'Expressive grotesque with character.' },
  'Syne': { pkg: 'syne', category: 'display', note: 'Art-direction display face; wide bold weights.' },
  'Unbounded': { pkg: 'unbounded', category: 'display', note: 'Very wide rounded display; statement headlines.' },
  'Anton': { pkg: 'anton', category: 'display', note: 'Condensed impact face; all-caps headlines.' },
  'Bebas Neue': { pkg: 'bebas-neue', category: 'display', note: 'All-caps condensed poster face.' },
  'Instrument Serif': { pkg: 'instrument-serif', category: 'serif', italic: true, note: 'Elegant condensed display serif.' },
  'Playfair Display': { pkg: 'playfair-display', category: 'serif', italic: true, note: 'High-contrast transitional serif; luxury.' },
  'DM Serif Display': { pkg: 'dm-serif-display', category: 'serif', italic: true, note: 'Warm high-contrast display serif.' },
  'Fraunces': { pkg: 'fraunces', category: 'serif', italic: true, note: 'Soft old-style serif with personality.' },
  'Source Serif 4': { pkg: 'source-serif-4', category: 'serif', italic: true, note: 'Readable text serif.' },
  'JetBrains Mono': { pkg: 'jetbrains-mono', category: 'mono', note: 'Developer monospace.' },
  'IBM Plex Mono': { pkg: 'ibm-plex-mono', category: 'mono', note: 'Engineered monospace with warmth.' },
};
export const DEFAULT_FONT = 'Inter';

const dirCache = new Map<string, { dir: string; files: string[] }>();
function filesFor(family: string) {
  const def = FONT_FAMILIES[family];
  if (!def) return null;
  let hit = dirCache.get(family);
  if (!hit) {
    const dir = path.join(path.dirname(require.resolve(`@fontsource/${def.pkg}/package.json`)), 'files');
    hit = { dir, files: fs.readdirSync(dir) };
    dirCache.set(family, hit);
  }
  return { ...hit, pkg: def.pkg };
}

export function resolveFamily(family?: string): string {
  if (family && FONT_FAMILIES[family]) return family;
  if (family) {
    const hit = Object.keys(FONT_FAMILIES).find((f) => f.toLowerCase() === family.toLowerCase().replace(/["']/g, '').trim());
    if (hit) return hit;
  }
  return DEFAULT_FONT;
}

export function availableWeights(family: string, italic = false): number[] {
  const f = filesFor(resolveFamily(family));
  if (!f) return [400];
  const re = new RegExp(`^${f.pkg}-latin-(\\d+)-${italic ? 'italic' : 'normal'}\\.woff$`);
  return f.files.map((x) => x.match(re)?.[1]).filter(Boolean).map(Number).sort((a, b) => a - b);
}

export interface FontFile { family: string; weight: number; italic: boolean; file: string; subset: string }
/** Locate the closest matching font file; falls back to the nearest weight and to upright. */
export function findFontFile(family: string, weight = 400, italic = false, subset = 'latin', format: 'woff' | 'woff2' = 'woff'): FontFile | null {
  const fam = resolveFamily(family);
  const f = filesFor(fam)!;
  let weights = availableWeights(fam, italic);
  let it = italic;
  if (!weights.length) { weights = availableWeights(fam, false); it = false; }
  if (!weights.length) return null;
  const w = weights.reduce((best, cur) => (Math.abs(cur - weight) < Math.abs(best - weight) ? cur : best), weights[0]);
  const name = `${f.pkg}-${subset}-${w}-${it ? 'italic' : 'normal'}.${format}`;
  if (!f.files.includes(name)) return subset === 'latin' ? null : findFontFile(fam, weight, italic, 'latin', format);
  return { family: fam, weight: w, italic: it, file: path.join(f.dir, name), subset };
}

const fontCache = new Map<string, opentype.Font | null>();
function parse(file: FontFile | null): opentype.Font | null {
  if (!file) return null;
  let font = fontCache.get(file.file);
  if (font === undefined) {
    try {
      const b = fs.readFileSync(file.file);
      font = opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
    } catch { font = null; }
    fontCache.set(file.file, font);
  }
  return font;
}

export interface LoadedFont { family: string; weight: number; italic: boolean; primary: opentype.Font; ext: opentype.Font | null }
const loaded = new Map<string, LoadedFont>();
/** Load a font (latin + latin-ext fallback) for measuring and outlining. */
export function loadFont(family?: string, weight = 400, italic = false): LoadedFont {
  const fam = resolveFamily(family);
  const key = `${fam}|${weight}|${italic}`;
  let lf = loaded.get(key);
  if (!lf) {
    const file = findFontFile(fam, weight, italic) ?? findFontFile(DEFAULT_FONT, weight, false)!;
    const primary = parse(file) ?? parse(findFontFile(DEFAULT_FONT, 400))!;
    const ext = parse(findFontFile(file.family, file.weight, file.italic, 'latin-ext'));
    lf = { family: file.family, weight: file.weight, italic: file.italic, primary, ext: ext === primary ? null : ext };
    loaded.set(key, lf);
  }
  return lf;
}

/** @font-face CSS with fonts embedded as data URLs, for sandboxed browser rendering and self-contained HTML. */
export function fontFaceCss(families: string[], weights = [400, 500, 600, 700, 800], opts: { italics?: boolean } = {}): string {
  const out: string[] = [];
  for (const family of new Set(families.map(resolveFamily))) {
    const seen = new Set<string>();
    for (const italic of opts.italics ? [false, true] : [false]) {
      for (const w of weights) {
        const f = findFontFile(family, w, italic, 'latin', 'woff2');
        if (!f || f.italic !== italic || seen.has(f.file)) continue;
        seen.add(f.file);
        const avail = availableWeights(family, italic);
        // Single-weight families answer for the whole range so browsers never synthesise bold.
        const range = avail.length === 1 ? '100 900' : String(f.weight);
        out.push(`@font-face{font-family:"${family}";font-style:${italic ? 'italic' : 'normal'};font-weight:${range};font-display:block;src:url(data:font/woff2;base64,${fs.readFileSync(f.file).toString('base64')}) format("woff2");}`);
      }
    }
  }
  return out.join('\n');
}

export function listFonts() {
  return Object.entries(FONT_FAMILIES).map(([family, d]) => ({ family, category: d.category, weights: availableWeights(family), italic: !!d.italic, note: d.note }));
}
