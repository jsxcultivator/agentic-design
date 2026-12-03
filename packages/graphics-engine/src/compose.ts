import {
  type Artboard, type DesignElement, type Fill, type GraphicContent, type GraphicDoc, type GroupElement, type TextElement, type Theme,
  type ElementRole, type Rng, bestOn, contrastRatio, ensureContrast, hashString, invalid, mix, newId, rng, withAlpha, isDark, clamp,
} from '@adi/shared';
import { resolveTheme, type ThemeOverrides } from '@adi/design-system';
import { fitText, layoutText, measureLine } from './text.ts';
import { generateArt, pickArtKind, type ArtKind, type Box } from './art.ts';
import { deriveContent } from './copy.ts';

export const GRAPHIC_TYPES: Record<string, { width: number; height: number; label: string }> = {
  instagram_post: { width: 1080, height: 1350, label: 'Instagram post (4:5)' },
  instagram_square: { width: 1080, height: 1080, label: 'Instagram square' },
  instagram_story: { width: 1080, height: 1920, label: 'Instagram / TikTok story (9:16)' },
  facebook_post: { width: 1200, height: 630, label: 'Facebook post' },
  twitter_post: { width: 1600, height: 900, label: 'X / Twitter post (16:9)' },
  linkedin_post: { width: 1200, height: 627, label: 'LinkedIn post' },
  youtube_thumbnail: { width: 1280, height: 720, label: 'YouTube thumbnail' },
  pinterest_pin: { width: 1000, height: 1500, label: 'Pinterest pin (2:3)' },
  og_image: { width: 1200, height: 630, label: 'Open Graph / link preview' },
  advertisement: { width: 1200, height: 628, label: 'Display / social ad' },
  poster: { width: 1800, height: 2400, label: 'Poster (18x24)' },
  banner: { width: 1500, height: 500, label: 'Web / profile banner' },
  leaderboard: { width: 1456, height: 180, label: 'Leaderboard ad (728x90 @2x)' },
  presentation_slide: { width: 1920, height: 1080, label: 'Presentation slide (16:9)' },
  illustration: { width: 1600, height: 1200, label: 'Illustration' },
  logo: { width: 1200, height: 1200, label: 'Logo' },
  custom: { width: 1200, height: 1200, label: 'Custom size' },
};

export interface GraphicBrief extends ThemeOverrides {
  type?: string;
  description?: string;
  style?: string;
  dimensions?: { width: number; height: number };
  content?: GraphicContent;
  /** Force a layout recipe (see RECIPES). */
  layout?: string;
  /** Asset id / data URL of a photo or generated image to feature. */
  image?: string;
  /** Force a procedural art style when no image is given. */
  art?: ArtKind;
  seed?: number;
  /** 0-based variation index: changes layout / scheme while keeping the brief. */
  variant?: number;
  resolvedTheme?: Theme;
}

interface Tone { bg: string; ink: string; muted: string; accent: string; onAccent: string; alt: string; line: string }
type Scheme = 'base' | 'brand' | 'inverse';
export function toneOf(t: Theme, scheme: Scheme): Tone {
  const c = t.colors;
  if (scheme === 'brand') {
    const accent = contrastRatio(c.accent, c.brand) >= 2.2 ? c.accent : c.onBrand;
    return { bg: c.brand, ink: c.onBrand, muted: mix(c.onBrand, c.brand, 0.22), accent, onAccent: bestOn(accent, [c.brand, c.ink, '#ffffff', '#0b0b0f']), alt: c.ink, line: withAlpha(c.onBrand, 0.25) };
  }
  if (scheme === 'inverse') {
    const bg = t.dark ? c.surface : c.ink, ink = t.dark ? c.ink : c.bg;
    const accent = ensureContrast(contrastRatio(c.brand, bg) >= 2.5 ? c.brand : c.accent, bg, 3);
    return { bg, ink, muted: mix(ink, bg, 0.32), accent, onAccent: bestOn(accent, [bg, ink, '#ffffff']), alt: c.accent, line: withAlpha(ink, 0.2) };
  }
  return { bg: c.bg, ink: c.ink, muted: c.muted, accent: c.brand, onAccent: c.onBrand, alt: c.accent, line: c.line };
}

interface TextOpts {
  x: number; y: number; w: number; size: number; min?: number; maxH?: number; lines?: number;
  font?: 'display' | 'body' | 'mono'; weight?: number; fill?: Fill; align?: 'left' | 'center' | 'right';
  tracking?: number; upper?: boolean; lh?: number; from?: 'top' | 'bottom' | 'middle'; balance?: boolean; name?: string;
}

class Builder {
  els: DesignElement[] = [];
  readonly m: number; readonly u: number;
  tone: Tone;
  constructor(readonly W: number, readonly H: number, readonly t: Theme, readonly c: GraphicContent, readonly r: Rng, scheme: Scheme, readonly brief: GraphicBrief) {
    this.u = Math.sqrt(W * H) / 100;
    this.m = Math.round(clamp(Math.min(W, H) * 0.075, 12, Math.max(W, H) * 0.06));
    this.tone = toneOf(t, scheme);
  }
  get landscape() { return this.W > this.H * 1.15; }
  add<T extends DesignElement>(el: T): T { this.els.push(el); return el; }
  rect(x: number, y: number, w: number, h: number, fill: Fill, extra: Record<string, unknown> = {}) {
    return this.add({ id: newId('el'), type: 'rect', x, y, width: w, height: h, fill, role: 'decoration', ...extra } as DesignElement);
  }
  circle(cx: number, cy: number, rad: number, fill: Fill, extra: Record<string, unknown> = {}) {
    return this.add({ id: newId('el'), type: 'ellipse', x: cx - rad, y: cy - rad, width: rad * 2, height: rad * 2, fill, role: 'decoration', ...extra } as DesignElement);
  }
  displayLh() {
    const f = this.t.fonts.display;
    if (this.t.fonts.displayCase === 'uppercase' || /Anton|Bebas/.test(f)) return 0.96;
    if (/Unbounded|Syne/.test(f)) return 1.08;
    return /Serif|Playfair|Fraunces/.test(f) ? 1.04 : 1.0;
  }
  text(role: ElementRole, str: string, o: TextOpts, push = true): TextElement {
    const display = o.font === 'display';
    const f = this.t.fonts;
    const style = {
      fontFamily: display ? f.display : o.font === 'mono' ? f.mono : f.body,
      fontWeight: o.weight ?? (display ? f.displayWeight : 400),
      letterSpacing: o.tracking ?? (display ? f.displayTracking : 0),
      lineHeight: o.lh ?? (display ? this.displayLh() : 1.45),
      textTransform: (o.upper ?? (display && f.displayCase === 'uppercase')) ? ('uppercase' as const) : ('none' as const),
    };
    // Headlines read best when no line is a lone short word: cap lines by word count.
    const words = str.trim().split(/\s+/).length;
    const lines = role === 'headline' && !str.includes('\n') ? Math.min(o.lines ?? 5, Math.max(1, Math.ceil(words / 1.5))) : o.lines;
    const fit = (minSize: number, maxLines?: number) => fitText(str, style, { maxWidth: o.w, maxHeight: o.maxH, maxLines, maxSize: o.size, minSize, balance: o.balance ?? display });
    let l = fit(o.min ?? Math.max(8, o.size * 0.3), lines);
    // Never let text spill: if the preferred minimum does not fit, keep shrinking (and allow more lines).
    if (l.overflow || l.width > o.w + 0.5 || (o.maxH !== undefined && l.height > o.maxH + 0.5)) l = fit(4, o.lines);
    const h = Math.ceil(l.height);
    const el: TextElement = {
      id: newId('el'), type: 'text', role, name: o.name ?? role, text: str, x: o.x, y: o.from === 'bottom' ? o.y - h : o.from === 'middle' ? o.y - h / 2 : o.y, width: o.w, height: h,
      ...style, fontSize: l.fontSize, fill: o.fill ?? this.tone.ink, align: o.align ?? 'left',
      ...(o.from === 'bottom' ? { verticalAlign: 'bottom' as const } : {}),
    };
    if (push) this.els.push(el);
    return el;
  }
  /** Call-to-action button. Returns the group; `anchor` says which corner (x, y) refers to. */
  pill(label: string, x: number, y: number, o: { size?: number; anchor?: 'tl' | 'bl' | 'tr' | 'br' | 'tc' | 'bc' | 'ml' | 'mr'; fill?: string; color?: string; outline?: boolean } = {}): GroupElement {
    const size = o.size ?? this.u * 2.5;
    const f = this.t.fonts.body;
    const tw = measureLine(label, { fontFamily: f, fontSize: size, fontWeight: 600 });
    const h = Math.round(size * 2.5), w = Math.round(tw + size * 2.6);
    const a = o.anchor ?? 'tl';
    const px = a.endsWith('r') ? x - w : a.endsWith('c') ? x - w / 2 : x;
    const py = a.startsWith('b') ? y - h : a.startsWith('m') ? y - h / 2 : y;
    const fill = o.fill ?? this.tone.accent, color = o.color ?? (o.outline ? this.tone.ink : bestOn(fill, [this.tone.onAccent, '#ffffff', '#0b0b0f']));
    const radius = this.t.radius >= 16 ? h / 2 : Math.min(h / 2, this.t.radius * (size / 16) * 0.9);
    const bg: DesignElement = { id: newId('el'), type: 'rect', name: 'cta-bg', x: px, y: py, width: w, height: h, radius, ...(o.outline ? { fill: 'none', stroke: color, strokeWidth: Math.max(1.5, size / 14) } : { fill }) };
    const txt: TextElement = { id: newId('el'), type: 'text', role: 'cta', name: 'cta', text: label, x: px, y: py, width: w, height: h, fontFamily: f, fontSize: size, fontWeight: 600, fill: color, align: 'center', verticalAlign: 'middle', lineHeight: 1.2 };
    return this.add({ id: newId('grp'), type: 'group', name: 'CTA', x: px, y: py, width: w, height: h, children: [bg, txt] });
  }
  visual(box: Box, radius = 0): DesignElement {
    if (this.brief.image) return this.add({ id: newId('el'), type: 'image', role: 'image', name: 'image', src: this.brief.image, fit: 'cover', radius, ...box });
    const kind = this.brief.art ?? pickArtKind(`${this.brief.description ?? ''} ${this.brief.style ?? ''}`, this.t, this.r);
    return this.add(generateArt(kind, box, this.t, this.r, { radius }));
  }
  /** Small "dot + label" eyebrow. */
  eyebrow(str: string, x: number, y: number, w: number, o: { align?: 'left' | 'center' | 'right'; fill?: string; size?: number } = {}) {
    const size = o.size ?? this.u * 1.9;
    if ((o.align ?? 'left') !== 'left') return this.text('eyebrow', str, { x, y, w, size, weight: 600, fill: o.fill ?? this.tone.muted, align: o.align, lines: 1, lh: 1.2, tracking: 0.01 });
    const d = size * 0.5;
    this.circle(x + d / 2, y + size * 0.6, d / 2, this.tone.accent);
    return this.text('eyebrow', str, { x: x + d + size * 0.5, y, w: w - d - size * 0.5, size, weight: 600, fill: o.fill ?? this.tone.muted, lines: 1, lh: 1.2, tracking: 0.01 });
  }
  brand(x: number, y: number, w: number, o: { align?: 'left' | 'center' | 'right'; size?: number; fill?: string; from?: 'top' | 'bottom' } = {}) {
    if (!this.c.brand) return null;
    return this.text('brand', this.c.brand, { x, y, w, size: o.size ?? this.u * 2.7, font: 'display', fill: o.fill ?? this.tone.ink, align: o.align, lines: 1, lh: 1.15, from: o.from, weight: Math.max(this.t.fonts.displayWeight, 500) });
  }
  /**
   * Theme-driven ambient decoration behind content. Soft glows may sit anywhere; solid shapes are
   * only drawn inside `free` (space the layout left empty) so they never collide with type.
   * Decoration is inserted at the bottom of the layer stack.
   */
  ambience(zone: 'tr' | 'br' | 'full' = 'tr', free?: Box) {
    const { W, H, t, tone } = this;
    const min = Math.min(W, H);
    const cx = zone === 'full' ? W * 0.5 : W * 0.92, cy = zone === 'br' ? H * 0.9 : zone === 'full' ? H * 0.5 : H * 0.1;
    const hold = this.els; this.els = [];
    const shapes = () => {
      if (!free || free.height < min * 0.14 || free.width < min * 0.3) return;
      const r = Math.min(free.height * 0.5, min * 0.26);
      const sx = free.x + free.width - r * 0.55, sy = free.y + free.height / 2;
      this.circle(sx, sy, r, tone.alt === tone.ink ? tone.accent : tone.alt, { name: 'shape' });
      this.rect(sx - r * 2, sy, r, r, tone.accent, { name: 'shape', radius: [0, 0, 0, r] });
      this.circle(sx - r * 1.5, sy - r * 0.5, r * 0.28, tone.ink, { name: 'shape' });
    };
    switch (t.decoration) {
      case 'grid':
        this.add({ id: newId('el'), type: 'pattern', role: 'decoration', name: 'grid', pattern: 'grid', x: 0, y: 0, width: W, height: H, color: withAlpha(tone.ink, 0.07), scale: Math.round(min / 14), weight: Math.max(1, min / 700), mask: { type: 'fade', angle: zone === 'br' ? 0 : 180, from: 0.1, to: 0.95 } });
        this.circle(cx, cy, min * 0.42, withAlpha(tone.accent, isDark(tone.bg) ? 0.5 : 0.28), { blur: Math.round(min * 0.12), name: 'glow' });
        break;
      case 'geometric': shapes(); break;
      case 'organic':
        this.circle(cx, cy, min * 0.46, withAlpha(tone.accent, 0.3), { blur: Math.round(min * 0.1), name: 'glow' });
        this.circle(cx - min * 0.5, cy + (zone === 'br' ? -1 : 1) * min * 0.12, min * 0.22, withAlpha(tone.alt, 0.3), { blur: Math.round(min * 0.08), name: 'glow' });
        break;
      case 'grain':
        shapes();
        this.add({ id: newId('el'), type: 'pattern', role: 'decoration', name: 'grain', pattern: 'grain', x: 0, y: 0, width: W, height: H, color: isDark(tone.bg) ? '#ffffff' : '#3a2c1c', scale: 16, opacity: 0.22 });
        break;
      default:
        if (free && free.height > min * 0.14) { const r = Math.min(free.height * 0.5, min * 0.3); this.add({ id: newId('el'), type: 'ellipse', role: 'decoration', name: 'ring', x: free.x + free.width - r * 1.4, y: free.y + free.height / 2 - r, width: r * 2, height: r * 2, fill: 'none', stroke: tone.line, strokeWidth: Math.max(1, min / 500) }); }
    }
    this.els = [...this.els, ...hold];
  }
}

type Recipe = (b: Builder) => void;

const boldType: Recipe = (b) => {
  const { W, H, m, u, c, tone } = b;
  const cw = W - 2 * m;
  b.brand(m, m, cw * 0.6);
  if (c.eyebrow) b.eyebrow(c.eyebrow, c.brand ? m + cw * 0.5 : m, m + u * 0.4, c.brand ? cw * 0.5 : cw, { align: c.brand ? 'right' : 'left' });
  let y = H - m;
  const foot = c.footer ?? c.url ?? c.date;
  if (c.cta) {
    const p = b.pill(c.cta, m, y, { anchor: 'bl' });
    if (foot) b.text('footer', foot, { x: m + p.width + u * 2, y: y - p.height / 2, w: cw - p.width - u * 2, size: u * 2, fill: tone.muted, align: 'right', from: 'middle', lines: 1 });
    y -= p.height + u * 3.4;
  } else if (foot) { const f = b.text('footer', foot, { x: m, y, w: cw, size: u * 2, fill: tone.muted, from: 'bottom', lines: 1 }); y -= f.height + u * 3; }
  const sub = c.subheadline ?? c.body;
  if (sub) { const s = b.text('subheadline', sub, { x: m, y, w: Math.min(cw, u * 62), size: u * 2.9, fill: tone.muted, from: 'bottom', lines: 4, min: u * 1.8 }); y -= s.height + u * 2.6; }
  const top = m + u * 8;
  const head = b.text('headline', c.headline!, { x: m, y, w: cw, size: Math.min(H * 0.2, W * 0.24), maxH: Math.max(u * 8, y - top), lines: 5, font: 'display', from: 'bottom' });
  b.ambience('tr', { x: m, y: top - u * 2, width: W - m, height: head.y - top });
};

const editorial: Recipe = (b) => {
  const { W, H, m, u, c, tone, t } = b;
  const inset = Math.round(m * 0.5), sw = Math.max(1.5, u / 7);
  if (t.decoration === 'grain') b.add({ id: newId('el'), type: 'pattern', role: 'decoration', name: 'grain', pattern: 'grain', x: 0, y: 0, width: W, height: H, color: isDark(tone.bg) ? '#ffffff' : '#3a2c1c', scale: 16, opacity: 0.2 });
  b.rect(inset, inset, W - inset * 2, H - inset * 2, 'none', { stroke: tone.line, strokeWidth: sw, name: 'frame' });
  const cw = W - m * 2.8, x = (W - cw) / 2;
  let top = m * 1.5;
  if (c.eyebrow) { const e = b.text('eyebrow', c.eyebrow, { x, y: top, w: cw, size: u * 1.7, weight: 500, fill: tone.muted, align: 'center', upper: true, tracking: 0.2, lines: 1, lh: 1.2 }); top += e.height; }
  let bottom = H - m * 1.5;
  const br = b.brand(x, bottom, cw, { align: 'center', from: 'bottom', size: u * 2.4 });
  if (br) bottom -= br.height;
  const foot = c.footer ?? c.url ?? c.date;
  if (foot && !br) { const f = b.text('footer', foot, { x, y: bottom, w: cw, size: u * 1.8, fill: tone.muted, align: 'center', from: 'bottom', lines: 1 }); bottom -= f.height; }
  // Build the centre stack unplaced, then centre it vertically.
  const gap = u * 2.8;
  const sub = c.subheadline ?? c.body;
  const subEl = sub ? b.text('subheadline', sub, { x: x + cw * 0.1, y: 0, w: cw * 0.8, size: u * 2.6, fill: tone.muted, align: 'center', lines: 4, lh: 1.5, min: u * 1.7 }, false) : null;
  const ctaH = c.cta ? u * 2.3 * 2.5 : 0;
  const fixed = (subEl ? subEl.height + gap * 2 + sw * 2 : 0) + (c.cta ? ctaH + gap : 0);
  const avail = bottom - top - m * 1.2;
  const head = b.text('headline', c.headline!, { x, y: 0, w: cw, size: Math.min(H * 0.17, W * 0.2), maxH: Math.max(u * 8, avail - fixed), lines: 5, font: 'display', align: 'center' }, false);
  let y = top + (bottom - top - (head.height + fixed)) / 2;
  head.y = y; b.els.push(head); y += head.height + gap;
  if (subEl) {
    b.rect(W / 2 - u * 3.5, y - sw, u * 7, sw * 2, tone.accent, { name: 'rule' });
    y += gap; subEl.y = y; b.els.push(subEl); y += subEl.height + gap;
  }
  if (c.cta) b.pill(c.cta, W / 2, y, { anchor: 'tc', size: u * 2.3, outline: true });
};

const split: Recipe = (b) => {
  const { W, H, m, u, c, tone } = b;
  const land = b.landscape;
  const vis: Box = land ? { x: Math.round(W * 0.54), y: 0, width: W - Math.round(W * 0.54), height: H } : { x: 0, y: 0, width: W, height: Math.round(H * 0.44) };
  b.visual(vis);
  const px = m, pw = (land ? vis.x : W) - m * 2, ptop = (land ? 0 : vis.height) + m, pbottom = H - m;
  let top = ptop;
  if (land) { const br = b.brand(px, top, pw); if (br) top += br.height + u * 2; }
  else if (c.brand) {
    // Brand sits on a chip over the visual so it stays legible on any art.
    const size = u * 2.4, tw = measureLine(c.brand, { fontFamily: b.t.fonts.display, fontSize: size, fontWeight: Math.max(b.t.fonts.displayWeight, 500), letterSpacing: b.t.fonts.displayTracking });
    b.rect(m, m, tw + size * 1.6, size * 2.2, tone.bg, { radius: Math.min(size * 1.1, b.t.radius), name: 'brand-chip' });
    b.text('brand', c.brand, { x: m + size * 0.8, y: m + size * 1.1, w: tw + 2, size, font: 'display', lines: 1, lh: 1.15, from: 'middle', weight: Math.max(b.t.fonts.displayWeight, 500) });
  }
  let y = pbottom;
  if (c.cta) { const p = b.pill(c.cta, px, y, { anchor: 'bl', size: u * 2.3 }); y -= p.height + u * 3; }
  const sub = c.subheadline ?? c.body;
  if (sub) { const s = b.text('subheadline', sub, { x: px, y, w: pw, size: u * 2.6, fill: tone.muted, from: 'bottom', lines: 4, min: u * 1.6 }); y -= s.height + u * 2.2; }
  if (c.eyebrow) { b.eyebrow(c.eyebrow, px, top, pw); top += u * 4.4; }
  const head = b.text('headline', c.headline!, { x: px, y, w: pw, size: Math.min(H * 0.16, pw * 0.3), maxH: Math.max(u * 6, y - top), lines: 5, font: 'display', from: 'bottom' });
  // In landscape, centre the stack vertically if there is slack above the headline.
  if (land) {
    const slack = head.y - top;
    if (slack > u * 6) { const shift = slack / 2 - u * 2; for (const el of b.els.slice(1)) if (el.role !== 'brand' && el.y >= head.y - 1) shiftEl(el, -shift); }
  }
};

function shiftEl(el: DesignElement, dy: number) { el.y += dy; if (el.type === 'group') el.children.forEach((c) => shiftEl(c, dy)); }

const photo: Recipe = (b) => {
  const { W, H, m, u, c } = b;
  b.visual({ x: 0, y: 0, width: W, height: H });
  b.rect(0, H * 0.25, W, H * 0.75, { type: 'linear', angle: 180, stops: [{ offset: 0, color: '#00000000' }, { offset: 0.55, color: '#000000a6' }, { offset: 1, color: '#000000e0' }] }, { name: 'scrim' });
  b.rect(0, 0, W, H * 0.22, { type: 'linear', angle: 180, stops: [{ offset: 0, color: '#00000080' }, { offset: 1, color: '#00000000' }] }, { name: 'scrim-top' });
  b.tone = { ...b.tone, ink: '#ffffff', muted: '#ffffffd0', accent: contrastRatio(b.t.colors.accent, '#1a1a1a') > 3 ? b.t.colors.accent : '#ffffff', onAccent: '#0b0b0f', line: '#ffffff40' };
  b.tone.onAccent = bestOn(b.tone.accent, ['#0b0b0f', '#ffffff']);
  const cw = W - 2 * m;
  b.brand(m, m, cw * 0.6);
  if (c.eyebrow) b.eyebrow(c.eyebrow, c.brand ? m + cw * 0.5 : m, m + u * 0.4, c.brand ? cw * 0.5 : cw, { align: c.brand ? 'right' : 'left', fill: '#ffffffd0' });
  let y = H - m;
  if (c.cta) { const p = b.pill(c.cta, m, y, { anchor: 'bl' }); y -= p.height + u * 3; }
  const sub = c.subheadline ?? c.body;
  if (sub) { const s = b.text('subheadline', sub, { x: m, y, w: Math.min(cw, u * 60), size: u * 2.8, fill: b.tone.muted, from: 'bottom', lines: 3, min: u * 1.7 }); y -= s.height + u * 2.2; }
  b.text('headline', c.headline!, { x: m, y, w: cw, size: Math.min(H * 0.15, W * 0.2), maxH: H * 0.4, lines: 4, font: 'display', from: 'bottom' });
};

const geometric: Recipe = (b) => {
  const { W, H, m, u, c, tone } = b;
  const land = b.landscape, min = Math.min(W, H);
  const cw = land ? W * 0.52 - m : W - 2 * m;
  // Text first (unplaced shapes go underneath in z-order, so collect then prepend).
  const text: DesignElement[] = [];
  const hold = b.els; b.els = text;
  let y = m;
  const br = b.brand(m, y, cw);
  if (br) y += br.height + u * 4;
  if (c.eyebrow) { b.eyebrow(c.eyebrow, m, y, cw, { fill: tone.ink }); y += u * 4.6; }
  const head = b.text('headline', c.headline!, { x: m, y, w: cw, size: Math.min(H * 0.17, cw * 0.26), maxH: Math.max(u * 6, land ? H - y - m - u * 18 : H * 0.3), lines: 5, font: 'display' });
  y += head.height + u * 2.6;
  const sub = c.subheadline ?? c.body;
  if (sub) { const s = b.text('subheadline', sub, { x: m, y, w: Math.min(cw, land ? cw : W * 0.7), size: u * 2.7, fill: tone.muted, lines: 4, min: u * 1.7 }); y += s.height + u * 3; }
  if (c.cta) { const p = b.pill(c.cta, m, y, { fill: tone.ink, color: tone.bg }); y += p.height; }
  b.els = hold;
  // Three oversized primitives cropped by the canvas edge: the composition's single bold move.
  const zoneTop = y + u * 5;
  const R = land ? H * 0.62 : Math.max(min * 0.2, Math.min(W * 0.5, (H - zoneTop) * 0.9));
  const ox = land ? W - R * 0.75 : W - R * 0.7, oy = land ? H * 0.52 : zoneTop + R;
  b.circle(ox, oy, R, tone.alt, { name: 'shape-disc' });
  b.rect(ox - R, oy - R, R, R, tone.accent, { radius: [R, 0, 0, 0], name: 'shape-quarter' });
  b.circle(ox + R * 0.3, oy + R * 0.12, R * 0.34, tone.bg, { name: 'shape-hole' });
  if (!land) b.add({ id: newId('el'), type: 'pattern', role: 'decoration', name: 'dots', pattern: 'dots', x: m, y: Math.max(zoneTop + R * 0.25, H - m - R * 0.5), width: Math.max(0, ox - R - m * 1.6), height: R * 0.5, color: tone.ink, scale: Math.round(min / 34), weight: Math.max(1.5, min / 320) });
  b.els.push(...text);
};

const glow: Recipe = (b) => {
  const { W, H, m, u, c, tone, t } = b;
  const min = Math.min(W, H);
  const cols = [t.colors.brand, t.colors.accent, mix(t.colors.brand, t.colors.accent, 0.5)];
  const spots: [number, number, number][] = [[0.18, 0.2, 0.42], [0.86, 0.72, 0.46], [0.6, 0.1, 0.28]];
  spots.forEach(([fx, fy, fr], i) => b.circle(W * (fx + b.r.range(-0.06, 0.06)), H * (fy + b.r.range(-0.05, 0.05)), min * fr, withAlpha(cols[i], 0.6), { blur: Math.round(min * 0.13), name: 'glow' }));
  b.add({ id: newId('el'), type: 'pattern', role: 'decoration', name: 'grain', pattern: 'grain', x: 0, y: 0, width: W, height: H, color: '#ffffff', scale: 14, opacity: 0.14, blend: 'overlay' });
  const cw = W - m * 2.4, x = (W - cw) / 2;
  b.brand(x, m, cw, { align: 'center', size: u * 2.5 });
  const foot = c.footer ?? c.url ?? c.date;
  if (foot) b.text('footer', foot, { x, y: H - m, w: cw, size: u * 1.9, fill: tone.muted, align: 'center', from: 'bottom', lines: 1 });
  const gap = u * 3;
  const sub = c.subheadline ?? c.body;
  const subEl = sub ? b.text('subheadline', sub, { x: x + cw * 0.08, y: 0, w: cw * 0.84, size: u * 2.7, fill: tone.muted, align: 'center', lines: 4, min: u * 1.7 }, false) : null;
  const chipH = c.eyebrow ? u * 4.6 : 0, ctaH = c.cta ? u * 2.5 * 2.5 : 0;
  const fixed = (chipH ? chipH + gap : 0) + (subEl ? subEl.height + gap * 0.8 : 0) + (ctaH ? ctaH + gap * 1.2 : 0);
  const avail = H - m * 2 - u * 10;
  const head = b.text('headline', c.headline!, { x, y: 0, w: cw, size: Math.min(H * 0.15, W * 0.19), maxH: Math.max(u * 8, avail - fixed), lines: 5, font: 'display', align: 'center' }, false);
  let y = (H - (head.height + fixed)) / 2;
  if (c.eyebrow) {
    const size = u * 1.8, tw = measureLine(c.eyebrow, { fontFamily: t.fonts.body, fontSize: size, fontWeight: 600 });
    const w = tw + size * 2.4;
    b.rect(W / 2 - w / 2, y, w, chipH, withAlpha(tone.ink, 0.08), { radius: chipH / 2, stroke: withAlpha(tone.ink, 0.28), strokeWidth: Math.max(1, u / 8), name: 'chip' });
    b.text('eyebrow', c.eyebrow, { x: W / 2 - w / 2, y: y + chipH / 2, w, size, weight: 600, align: 'center', from: 'middle', lines: 1, lh: 1.2 });
    y += chipH + gap;
  }
  head.y = y; b.els.push(head); y += head.height + gap * 0.8;
  if (subEl) { subEl.y = y; b.els.push(subEl); y += subEl.height + gap * 1.2; }
  if (c.cta) b.pill(c.cta, W / 2, y, { anchor: 'tc', fill: tone.ink, color: tone.bg });
};

const stat: Recipe = (b) => {
  const { W, H, m, u, c, tone } = b;
  if (b.t.decoration === 'grid' || b.t.decoration === 'organic') b.ambience('br');
  const cw = W - 2 * m;
  b.brand(m, m, cw * 0.6);
  if (c.eyebrow) b.eyebrow(c.eyebrow, c.brand ? m + cw * 0.5 : m, m + u * 0.4, c.brand ? cw * 0.5 : cw, { align: c.brand ? 'right' : 'left' });
  const top = m + u * 7;
  const st = b.text('stat', c.stat!, { x: m, y: top, w: b.landscape ? cw * 0.62 : cw, size: H * 0.42, maxH: H * (b.landscape ? 0.5 : 0.36), lines: 2, font: 'display', fill: tone.accent, lh: 0.92 });
  let y = top + st.height + u * 1.5;
  const tw = b.landscape ? cw * 0.62 : cw;
  let bottom = H - m;
  if (c.cta) { const p = b.pill(c.cta, b.landscape ? W - m : m, bottom, { anchor: b.landscape ? 'br' : 'bl' }); if (!b.landscape) bottom -= p.height + u * 3; }
  const head = b.text('headline', c.headline!, { x: m, y, w: tw, size: Math.min(H * 0.09, W * 0.1), maxH: Math.max(u * 5, (bottom - y) * 0.6), lines: 3, font: 'display' });
  y += head.height + u * 2;
  const sub = c.subheadline ?? c.body;
  if (sub && bottom - y > u * 6) b.text('subheadline', sub, { x: m, y, w: Math.min(tw, u * 60), size: u * 2.6, maxH: bottom - y, fill: tone.muted, lines: 3, min: u * 1.6 });
};

const wide: Recipe = (b) => {
  const { W, H, c, tone } = b;
  const pad = Math.round(H * 0.18), tiny = H < 220;
  const artW = Math.round(Math.min(W * 0.26, H * 1.6));
  b.visual({ x: W - artW, y: 0, width: artW, height: H });
  const tw = W - artW - pad * 2;
  let ctaW = 0;
  if (c.cta) { const p = b.pill(c.cta, W - artW - pad, H / 2, { anchor: 'mr', size: clamp(H * 0.085, 12, 30) }); ctaW = p.width + pad; }
  const cw = tw - ctaW;
  const sub = tiny ? undefined : (c.subheadline ?? c.body);
  const br = c.brand && !tiny ? b.text('brand', c.brand, { x: pad, y: 0, w: cw, size: H * 0.075, font: 'display', lines: 1, lh: 1.15, fill: tone.accent, weight: Math.max(b.t.fonts.displayWeight, 500) }, false) : null;
  const subEl = sub ? b.text('subheadline', sub, { x: pad, y: 0, w: Math.min(cw, H * 3.2), size: clamp(H * 0.062, 11, 28), fill: tone.muted, lines: 2, min: 10 }, false) : null;
  const g = H * 0.045;
  const fixed = (br ? br.height + g : 0) + (subEl ? subEl.height + g : 0);
  const head = b.text('headline', tiny && c.brand ? `${c.brand}: ${c.headline}` : c.headline!, { x: pad, y: 0, w: cw, size: H * (tiny ? 0.36 : 0.26), maxH: H - pad * 1.4 - fixed, lines: tiny ? 1 : 2, font: 'display' }, false);
  let y = (H - (head.height + fixed)) / 2;
  if (br) { br.y = y; b.els.push(br); y += br.height + g; }
  head.y = y; b.els.push(head); y += head.height + g;
  if (subEl) { subEl.y = y; b.els.push(subEl); }
};

const slide: Recipe = (b) => {
  const { W, H, m, u, c, tone, t } = b;
  const bullets = c.bullets?.filter(Boolean) ?? [];
  const colW = bullets.length || c.body ? (W - m * 2) * 0.56 : W - m * 2;
  // Footer bar.
  const fy = H - m;
  b.rect(m, fy - u * 4.2, W - m * 2, Math.max(1.5, u / 6), tone.line, { name: 'footer-rule' });
  if (c.brand) b.text('brand', c.brand, { x: m, y: fy, w: W * 0.4, size: u * 1.9, font: 'display', from: 'bottom', lines: 1, lh: 1.2, weight: Math.max(t.fonts.displayWeight, 500) });
  const foot = c.footer ?? c.date ?? c.url;
  if (foot) b.text('footer', foot, { x: W * 0.5, y: fy, w: W * 0.5 - m, size: u * 1.7, fill: tone.muted, align: 'right', from: 'bottom', lines: 1, lh: 1.2 });
  let y = m;
  if (c.eyebrow) { b.eyebrow(c.eyebrow, m, y, colW); y += u * 5; }
  if (!bullets.length && !c.body) {
    // Title slide: big statement, vertically centred.
    const sub = c.subheadline;
    const subEl = sub ? b.text('subheadline', sub, { x: m, y: 0, w: Math.min(colW, u * 70), size: u * 3, fill: tone.muted, lines: 3 }, false) : null;
    const area = fy - u * 6 - y;
    const head = b.text('headline', c.headline!, { x: m, y: 0, w: colW * 0.82, size: H * 0.2, maxH: area - (subEl ? subEl.height + u * 3 : 0), lines: 3, font: 'display' }, false);
    let yy = y + (area - head.height - (subEl ? subEl.height + u * 3 : 0)) / 2;
    b.ambience('br');
    head.y = yy; b.els.push(head); yy += head.height + u * 3;
    if (subEl) { subEl.y = yy; b.els.push(subEl); }
    return;
  }
  const head = b.text('headline', c.headline!, { x: m, y, w: colW, size: H * 0.085, maxH: H * 0.24, lines: 2, font: 'display' });
  y += head.height + u * 1.6;
  if (c.subheadline) { const s = b.text('subheadline', c.subheadline, { x: m, y, w: colW, size: u * 2.4, fill: tone.muted, lines: 2 }); y += s.height; }
  y += u * 3.5;
  const availH = fy - u * 7 - y;
  if (bullets.length) {
    const size = clamp((availH / bullets.length) * 0.36, u * 1.6, u * 2.5);
    const rowGap = Math.min(u * 2.6, (availH - bullets.length * size * 1.45) / Math.max(1, bullets.length - 1));
    bullets.forEach((txt, i) => {
      const row = b.text('body', txt, { x: m + size * 1.6, y, w: colW - size * 1.6, size, lines: 2, lh: 1.4, name: `bullet-${i + 1}` });
      b.rect(m, y + size * 0.5, size * 0.6, size * 0.6, tone.accent, { radius: t.radius >= 12 ? size * 0.3 : 0, name: 'bullet-mark' });
      y += row.height + Math.max(u, rowGap);
    });
  } else if (c.body) b.text('body', c.body, { x: m, y, w: colW, size: u * 2.3, maxH: availH, lines: 9, lh: 1.55, fill: tone.muted, min: u * 1.5 });
  const vx = m + colW + m, vw = W - vx - m;
  const vbox = { x: vx, y: m, width: vw, height: fy - u * 7 - m };
  if (c.stat) {
    b.rect(vbox.x, vbox.y, vbox.width, vbox.height, t.colors.surface2, { radius: t.radius * 1.5, name: 'stat-panel' });
    b.text('stat', c.stat, { x: vbox.x + u * 3, y: vbox.y + vbox.height / 2, w: vbox.width - u * 6, size: vbox.height * 0.4, lines: 1, font: 'display', fill: tone.accent, align: 'center', from: 'middle', lh: 1 });
  } else b.visual(vbox, t.radius * 1.5);
};

export const RECIPES: Record<string, { run: Recipe; scheme: Scheme[]; about: string }> = {
  'bold-type': { run: boldType, scheme: ['base', 'inverse', 'brand'], about: 'Oversized headline anchored bottom-left with brand row and CTA.' },
  editorial: { run: editorial, scheme: ['base', 'inverse'], about: 'Centred, framed, quiet typographic layout.' },
  split: { run: split, scheme: ['base', 'inverse'], about: 'Visual panel (image or procedural art) beside a text panel.' },
  photo: { run: photo, scheme: ['inverse'], about: 'Full-bleed image or art with scrim and overlaid text.' },
  geometric: { run: geometric, scheme: ['brand', 'base'], about: 'Large cropped primitives with left-aligned type.' },
  glow: { run: glow, scheme: ['inverse'], about: 'Dark, centred layout with blurred colour fields and grain.' },
  stat: { run: stat, scheme: ['base', 'inverse', 'brand'], about: 'One giant number or offer with supporting headline.' },
  wide: { run: wide, scheme: ['base', 'inverse', 'brand'], about: 'Horizontal banner: text, CTA and an art end-cap.' },
  slide: { run: slide, scheme: ['base', 'inverse'], about: 'Presentation slide: title, bullets and a visual or stat panel.' },
  blank: { run: () => undefined, scheme: ['base', 'inverse', 'brand'], about: 'Empty artboard in the theme background. Nothing is composed: build the design yourself with edit_graphic add_element operations.' },
};

function pickRecipe(brief: GraphicBrief, t: Theme, W: number, H: number, c: GraphicContent, variant: number): { name: string; scheme: Scheme } {
  const ratio = W / H;
  let order: string[];
  if (brief.layout) {
    if (!RECIPES[brief.layout]) throw invalid(`Unknown layout "${brief.layout}".`, `Available layouts: ${Object.keys(RECIPES).join(', ')}.`);
    order = [brief.layout];
  } else if (ratio >= 2.3) order = ['wide'];
  else if (brief.type === 'presentation_slide') order = ['slide'];
  else {
    const byDeco: Record<Theme['decoration'], string[]> = {
      minimal: ['editorial', 'bold-type', 'split', 'geometric', 'glow'], geometric: ['geometric', 'bold-type', 'split', 'editorial', 'glow'],
      organic: ['glow', 'split', 'bold-type', 'editorial', 'geometric'], grid: ['bold-type', 'glow', 'split', 'geometric', 'editorial'],
      grain: ['editorial', 'bold-type', 'geometric', 'split', 'glow'],
    };
    order = byDeco[t.decoration];
    if (brief.image) order = ['photo', 'split', ...order.filter((o) => o !== 'split')];
    if (c.stat) order = ['stat', ...order];
    if (brief.type === 'poster') order = [...new Set(['bold-type', 'editorial', ...order])].filter((o) => o !== 'split' || !!brief.image);
    if (brief.type === 'youtube_thumbnail') order = [...new Set(['split', 'bold-type', ...order])];
  }
  const name = order[variant % order.length];
  const schemes = RECIPES[name].scheme;
  const scheme = schemes[Math.floor(variant / order.length) % schemes.length];
  return { name, scheme };
}

/** Compose a complete, editable graphic from a brief. Deterministic for a given brief + seed + variant. */
export function composeGraphic(brief: GraphicBrief): { doc: GraphicDoc; notes: string[] } {
  const type = brief.type && GRAPHIC_TYPES[brief.type] ? brief.type : brief.type ? 'custom' : 'instagram_post';
  const def = GRAPHIC_TYPES[type];
  const W = Math.round(brief.dimensions?.width ?? def.width), H = Math.round(brief.dimensions?.height ?? def.height);
  if (!(W >= 16 && H >= 16 && W <= 10000 && H <= 10000)) throw invalid(`Dimensions ${W}x${H} are out of range.`, 'Each side must be between 16 and 10000 px.');
  const variant = brief.variant ?? 0;
  const seed = brief.seed ?? hashString(`${brief.description ?? ''}|${brief.style ?? ''}|${type}`);
  const theme = brief.resolvedTheme ?? resolveTheme({ ...brief, seed, variant: brief.theme ? 0 : Math.floor(variant / 3) });
  const { content, derived } = deriveContent({ description: brief.description, type, content: brief.content, seed });
  const { name, scheme } = pickRecipe(brief, theme, W, H, content, variant);
  const b = new Builder(W, H, theme, content, rng(seed + variant * 7919), scheme, brief);
  RECIPES[name].run(b);
  const artboard: Artboard = { id: newId('ab'), name: def.label, width: W, height: H, background: b.tone.bg, elements: b.els };
  const notes: string[] = [];
  if (name === 'blank') notes.push('Blank artboard created. Add elements with edit_graphic operations ({ op: "add_element", element: { type, x, y, width, height, ... } }); coordinates are artboard pixels.');
  else if (derived.length) notes.push(`Copy for [${derived.join(', ')}] was written by the engine from the description. Pass content.{headline, subheadline, cta, eyebrow, brand} to control the exact words.`);
  if (brief.type && !GRAPHIC_TYPES[brief.type]) notes.push(`Unknown type "${brief.type}" was treated as a custom canvas. Known types: ${Object.keys(GRAPHIC_TYPES).join(', ')}.`);
  return {
    doc: { kind: 'graphic', theme, artboards: [artboard], meta: { type, recipe: name, description: brief.description, style: brief.style, seed, variant, content, imageAssetId: brief.image } },
    notes,
  };
}

/** Standalone illustration: one full-canvas procedural art group. */
export function composeIllustration(brief: GraphicBrief): { doc: GraphicDoc; notes: string[] } {
  const W = Math.round(brief.dimensions?.width ?? 1600), H = Math.round(brief.dimensions?.height ?? 1200);
  const seed = brief.seed ?? hashString(`${brief.description ?? ''}|${brief.style ?? ''}`);
  const theme = brief.resolvedTheme ?? resolveTheme({ ...brief, seed });
  const r = rng(seed + (brief.variant ?? 0) * 104729);
  const kind = brief.art ?? pickArtKind(`${brief.description ?? ''} ${brief.style ?? ''}`, theme, r);
  const art = generateArt(kind, { x: 0, y: 0, width: W, height: H }, theme, r);
  return {
    doc: { kind: 'graphic', theme, artboards: [{ id: newId('ab'), name: `Illustration (${kind})`, width: W, height: H, background: theme.colors.bg, elements: [art] }], meta: { type: 'illustration', recipe: `art:${kind}`, description: brief.description, style: brief.style, seed } },
    notes: [`Procedural vector illustration in the "${kind}" style. Every shape is an editable element. For photographic or figurative imagery, configure an image provider and pass generate_image=true.`],
  };
}

export { layoutText };
