/** Small, dependency-free colour toolkit (sRGB + OKLCH) used for palettes and contrast checks. */

export interface RGB { r: number; g: number; b: number; a?: number }

const NAMED: Record<string, string> = { white: '#ffffff', black: '#000000', transparent: '#00000000' };

export function parseColor(input: string): RGB | null {
  if (!input) return null;
  let s = input.trim().toLowerCase();
  if (NAMED[s]) s = NAMED[s];
  if (s.startsWith('#')) {
    let h = s.slice(1);
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const n = parseInt(h, 16);
    if (Number.isNaN(n)) return null;
    if (h.length === 6) return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
    return { r: (n >>> 24) & 255, g: (n >> 16) & 255, b: (n >> 8) & 255, a: (n & 255) / 255 };
  }
  const m = s.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const p = m[1].split(/[\s,/]+/).filter(Boolean).map((v) => (v.endsWith('%') ? (parseFloat(v) * 255) / 100 : parseFloat(v)));
    if (p.length >= 3 && p.every((v) => !Number.isNaN(v))) return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 };
  }
  return null;
}

export function isColor(input: unknown): input is string {
  return typeof input === 'string' && parseColor(input) !== null;
}

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const hex2 = (v: number) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
export function toHex(c: RGB): string {
  return `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}${c.a !== undefined && c.a < 1 ? hex2(c.a * 255) : ''}`;
}

const lin = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const unlin = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

export function luminance(color: string | RGB): number {
  const c = typeof color === 'string' ? parseColor(color) : color;
  if (!c) return 0;
  return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
}

/** WCAG 2.x contrast ratio (1..21). */
export function contrastRatio(a: string | RGB, b: string | RGB): number {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export interface OKLCH { l: number; c: number; h: number }
export function toOklch(color: string | RGB): OKLCH {
  const c = (typeof color === 'string' ? parseColor(color) : color) ?? { r: 0, g: 0, b: 0 };
  const r = lin(c.r), g = lin(c.g), b = lin(c.b);
  const l_ = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m_ = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s_ = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const A = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const B = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
  return { l: L, c: Math.hypot(A, B), h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
}
function oklchToLinear({ l, c, h }: OKLCH): [number, number, number] {
  const a = c * Math.cos((h * Math.PI) / 180), b = c * Math.sin((h * Math.PI) / 180);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
}
/** OKLCH -> hex, reducing chroma until the colour is inside the sRGB gamut. */
export function fromOklch(o: OKLCH): string {
  let c = Math.max(0, o.c);
  const l = clamp(o.l);
  for (let i = 0; i < 24; i++) {
    const [r, g, b] = oklchToLinear({ l, c, h: o.h });
    if (Math.min(r, g, b) >= -0.0005 && Math.max(r, g, b) <= 1.0005) return toHex({ r: unlin(clamp(r)), g: unlin(clamp(g)), b: unlin(clamp(b)) });
    c *= 0.9;
  }
  const [r, g, b] = oklchToLinear({ l, c: 0, h: o.h });
  return toHex({ r: unlin(clamp(r)), g: unlin(clamp(g)), b: unlin(clamp(b)) });
}

export function mix(a: string, b: string, t: number): string {
  const ca = parseColor(a) ?? { r: 0, g: 0, b: 0 }, cb = parseColor(b) ?? { r: 0, g: 0, b: 0 };
  return toHex({ r: ca.r + (cb.r - ca.r) * t, g: ca.g + (cb.g - ca.g) * t, b: ca.b + (cb.b - ca.b) * t });
}
export function withAlpha(color: string, alpha: number): string {
  const c = parseColor(color) ?? { r: 0, g: 0, b: 0 };
  return toHex({ ...c, a: clamp(alpha) });
}
export function setLightness(color: string, l: number): string { const o = toOklch(color); return fromOklch({ ...o, l }); }
export function adjust(color: string, d: { l?: number; c?: number; h?: number }): string {
  const o = toOklch(color);
  return fromOklch({ l: clamp(o.l + (d.l ?? 0)), c: Math.max(0, o.c + (d.c ?? 0)), h: (o.h + (d.h ?? 0) + 360) % 360 });
}
export function isDark(color: string): boolean { return luminance(color) < 0.2; }

/** Pick whichever candidate has the best contrast against `bg`. */
export function bestOn(bg: string, candidates: string[] = ['#ffffff', '#0b0b0f']): string {
  return [...candidates].sort((a, b) => contrastRatio(b, bg) - contrastRatio(a, bg))[0];
}

/** Nudge `fg` lighter/darker until it reaches `target` contrast against `bg`. */
export function ensureContrast(fg: string, bg: string, target = 4.5): string {
  if (contrastRatio(fg, bg) >= target) return fg;
  const o = toOklch(fg);
  const dir = luminance(bg) > 0.4 ? -1 : 1;
  for (let i = 1; i <= 40; i++) {
    const cand = fromOklch({ ...o, l: clamp(o.l + dir * i * 0.025) });
    if (contrastRatio(cand, bg) >= target) return cand;
  }
  return dir > 0 ? '#ffffff' : '#000000';
}

/** 50..950 tonal scale around a seed colour (Tailwind-like). */
export function tonalScale(seed: string): Record<string, string> {
  const o = toOklch(seed);
  const steps: [string, number, number][] = [
    ['50', 0.975, 0.12], ['100', 0.945, 0.25], ['200', 0.89, 0.45], ['300', 0.82, 0.7], ['400', 0.73, 0.9],
    ['500', 0.64, 1], ['600', 0.55, 1], ['700', 0.46, 0.92], ['800', 0.38, 0.8], ['900', 0.3, 0.65], ['950', 0.21, 0.5],
  ];
  return Object.fromEntries(steps.map(([k, l, cm]) => [k, fromOklch({ l, c: o.c * cm, h: o.h })]));
}

/** The first solid colour of a fill, for contrast heuristics. */
export function fillColor(fill: unknown, fallback = '#000000'): string {
  if (typeof fill === 'string') return parseColor(fill) ? fill : fallback;
  if (fill && typeof fill === 'object' && Array.isArray((fill as { stops?: unknown }).stops)) {
    const stops = (fill as { stops: { color: string }[] }).stops;
    if (stops.length) return stops.length > 1 ? mix(stops[0].color, stops[stops.length - 1].color, 0.5) : stops[0].color;
  }
  return fallback;
}
