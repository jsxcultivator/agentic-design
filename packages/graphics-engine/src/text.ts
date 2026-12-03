import type opentype from 'opentype.js';
import type { TextElement } from '@adi/shared';
import { loadFont, type LoadedFont } from './fonts.ts';

export interface TextStyle {
  fontFamily?: string;
  fontSize: number;
  fontWeight?: number;
  italic?: boolean;
  lineHeight?: number;
  /** In em. */
  letterSpacing?: number;
  textTransform?: 'none' | 'uppercase' | 'lowercase';
}
export interface TextLayout {
  lines: string[];
  lineWidths: number[];
  fontSize: number;
  lineHeightPx: number;
  width: number;
  height: number;
  /** Distance from the top of a line box to its baseline. */
  baseline: number;
  /** Cap height in px - useful for optical alignment of big type. */
  capHeight: number;
  overflow: boolean;
}

interface Run { font: opentype.Font; text: string }
function runs(lf: LoadedFont, text: string): Run[] {
  if (!lf.ext) return [{ font: lf.primary, text }];
  const out: Run[] = [];
  for (const ch of text) {
    const font = lf.primary.charToGlyphIndex(ch) === 0 && lf.ext.charToGlyphIndex(ch) !== 0 ? lf.ext : lf.primary;
    const last = out[out.length - 1];
    if (last && last.font === font) last.text += ch; else out.push({ font, text: ch });
  }
  return out;
}

export function applyCase(text: string, t?: TextStyle['textTransform']) {
  return t === 'uppercase' ? text.toUpperCase() : t === 'lowercase' ? text.toLowerCase() : text;
}

// opentype.js' own shaping (stringToGlyphs) throws on some GSUB lookups, so glyph mapping,
// advances and pair kerning are done here directly and cached per font.
interface GlyphInfo { glyph: opentype.Glyph; adv: number }
const glyphCache = new WeakMap<opentype.Font, Map<string, GlyphInfo>>();
const kernCache = new WeakMap<opentype.Font, Map<string, number>>();
function glyphOf(font: opentype.Font, ch: string): GlyphInfo {
  let m = glyphCache.get(font);
  if (!m) { m = new Map(); glyphCache.set(font, m); }
  let g = m.get(ch);
  if (!g) { const glyph = font.charToGlyph(ch); g = { glyph, adv: glyph.advanceWidth ?? 0 }; m.set(ch, g); }
  return g;
}
function kern(font: opentype.Font, a: GlyphInfo, b: GlyphInfo, key: string): number {
  let m = kernCache.get(font);
  if (!m) { m = new Map(); kernCache.set(font, m); }
  let k = m.get(key);
  if (k === undefined) { try { k = font.getKerningValue(a.glyph, b.glyph) || 0; } catch { k = 0; } m.set(key, k); }
  return k;
}
/** Advance of a run in font units (with kerning). */
function runUnits(font: opentype.Font, text: string): number {
  let w = 0, prev: GlyphInfo | null = null, prevCh = '';
  for (const ch of text) {
    const g = glyphOf(font, ch);
    if (prev) w += kern(font, prev, g, prevCh + ch);
    w += g.adv; prev = g; prevCh = ch;
  }
  return w;
}

/** Advance width of a single line of text in px. */
export function measureLine(text: string, s: TextStyle): number {
  if (!text) return 0;
  const lf = loadFont(s.fontFamily, s.fontWeight, s.italic);
  let w = 0;
  for (const r of runs(lf, text)) w += (runUnits(r.font, r.text) / r.font.unitsPerEm) * s.fontSize;
  const n = [...text].length;
  return w + (s.letterSpacing ? s.letterSpacing * s.fontSize * Math.max(0, n - 1) : 0);
}

function metrics(s: TextStyle) {
  const f = loadFont(s.fontFamily, s.fontWeight, s.italic).primary;
  const u = f.unitsPerEm;
  const os2 = f.tables.os2 as { sCapHeight?: number; sTypoAscender?: number; sTypoDescender?: number } | undefined;
  const asc = (f.ascender / u) * s.fontSize, desc = (Math.abs(f.descender) / u) * s.fontSize;
  const cap = ((os2?.sCapHeight || f.ascender * 0.72) / u) * s.fontSize;
  return { asc, desc, cap };
}

function greedy(words: string[], maxWidth: number, s: TextStyle): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const cand = cur ? `${cur} ${w}` : w;
    if (cur && measureLine(cand, s) > maxWidth) { lines.push(cur); cur = w; } else cur = cand;
  }
  if (cur) lines.push(cur);
  return lines;
}

/**
 * Wrap text into lines. With `balance`, the wrap width is tightened until just before
 * another line would be needed, which evens out line lengths and removes orphans.
 */
export function layoutText(text: string, s: TextStyle, maxWidth = Infinity, opts: { balance?: boolean; maxHeight?: number } = {}): TextLayout {
  const src = applyCase(text ?? '', s.textTransform);
  const lines: string[] = [];
  for (const para of src.split(/\r?\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) { lines.push(''); continue; }
    let out = greedy(words, maxWidth, s);
    if (opts.balance && out.length > 1 && Number.isFinite(maxWidth)) {
      let lo = maxWidth * 0.4, hi = maxWidth;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        if (greedy(words, mid, s).length <= out.length) hi = mid; else lo = mid;
      }
      out = greedy(words, hi, s);
    }
    lines.push(...out);
  }
  const lineWidths = lines.map((l) => measureLine(l, s));
  const lh = (s.lineHeight ?? 1.2) * s.fontSize;
  const m = metrics(s);
  const width = Math.max(0, ...lineWidths);
  const height = lines.length * lh;
  return {
    lines, lineWidths, fontSize: s.fontSize, lineHeightPx: lh, width, height,
    baseline: (lh - (m.asc + m.desc)) / 2 + m.asc, capHeight: m.cap,
    overflow: width > maxWidth + 0.5 || (opts.maxHeight !== undefined && height > opts.maxHeight + 0.5),
  };
}

export interface FitOptions { maxWidth: number; maxHeight?: number; maxLines?: number; minSize?: number; maxSize: number; balance?: boolean }
/** Largest font size (binary search) at which the text fits the given box. */
export function fitText(text: string, style: Omit<TextStyle, 'fontSize'>, o: FitOptions): TextLayout {
  const min = o.minSize ?? 8;
  const fits = (size: number) => {
    const l = layoutText(text, { ...style, fontSize: size }, o.maxWidth, { balance: o.balance });
    const ok = l.width <= o.maxWidth + 0.5 && (o.maxHeight === undefined || l.height <= o.maxHeight + 0.5) && (o.maxLines === undefined || l.lines.length <= o.maxLines);
    return { l, ok };
  };
  let lo = min, hi = o.maxSize;
  let best = fits(lo).l;
  if (fits(hi).ok) return fits(hi).l;
  for (let i = 0; i < 14 && hi - lo > 0.25; i++) {
    const mid = (lo + hi) / 2;
    const r = fits(mid);
    if (r.ok) { lo = mid; best = r.l; } else hi = mid;
  }
  const size = Math.floor(best.fontSize * 2) / 2;
  const final = fits(size);
  return final.ok ? final.l : { ...best, overflow: !fits(best.fontSize).ok };
}

export const styleOf = (el: TextElement): TextStyle => ({
  fontFamily: el.fontFamily, fontSize: el.fontSize, fontWeight: el.fontWeight ?? 400, italic: el.italic,
  lineHeight: el.lineHeight ?? 1.2, letterSpacing: el.letterSpacing ?? 0, textTransform: el.textTransform,
});

/** Layout for a text element inside its own box (honours `fit: shrink`). */
export function layoutElement(el: TextElement): TextLayout {
  const s = styleOf(el);
  if (el.fit === 'shrink' && el.width > 0 && el.height > 0) {
    const { fontSize: _fs, ...rest } = s;
    return fitText(el.text, rest, { maxWidth: el.width, maxHeight: el.height, maxSize: el.fontSize, minSize: Math.min(8, el.fontSize) });
  }
  return layoutText(el.text, s, el.width > 0 ? el.width : Infinity, { maxHeight: el.height });
}

const n2 = (v: number) => { const r = Math.round(v * 100) / 100; return Number.isFinite(r) ? String(r) : '0'; };
/** Glyph outline -> path data. Written by hand because opentype's toPathData can emit NaN for some floats. */
function glyphPath(glyph: opentype.Glyph, ox: number, oy: number, scale: number): string {
  let d = '';
  for (const c of glyph.path.commands) {
    if (c.type === 'M' || c.type === 'L') d += `${c.type}${n2(ox + c.x * scale)} ${n2(oy - c.y * scale)}`;
    else if (c.type === 'Q') d += `Q${n2(ox + c.x1 * scale)} ${n2(oy - c.y1 * scale)} ${n2(ox + c.x * scale)} ${n2(oy - c.y * scale)}`;
    else if (c.type === 'C') d += `C${n2(ox + c.x1 * scale)} ${n2(oy - c.y1 * scale)} ${n2(ox + c.x2 * scale)} ${n2(oy - c.y2 * scale)} ${n2(ox + c.x * scale)} ${n2(oy - c.y * scale)}`;
    else d += 'Z';
  }
  return d;
}

/** SVG path data for one line of text with its baseline at (x, y). */
export function linePath(text: string, x: number, y: number, s: TextStyle): string {
  const lf = loadFont(s.fontFamily, s.fontWeight, s.italic);
  let cx = x, d = '';
  const ls = (s.letterSpacing ?? 0) * s.fontSize;
  for (const r of runs(lf, text)) {
    const scale = s.fontSize / r.font.unitsPerEm;
    let prev: GlyphInfo | null = null, prevCh = '';
    for (const ch of r.text) {
      const g = glyphOf(r.font, ch);
      if (prev) cx += kern(r.font, prev, g, prevCh + ch) * scale;
      d += glyphPath(g.glyph, cx, y, scale);
      cx += g.adv * scale + ls;
      prev = g; prevCh = ch;
    }
  }
  return d;
}
