import { type Artboard, type DesignElement, type GraphicDoc, type Theme, type Rng, hashString, invalid, mix, newId, rng, bestOn } from '@adi/shared';
import { resolveTheme, type ThemeOverrides } from '@adi/design-system';
import { fitText, measureLine } from './text.ts';

export const LOGO_CONCEPTS = ['monogram', 'overlap', 'bars', 'arcs', 'pinwheel', 'prism', 'orbit', 'wordmark'] as const;
export type LogoConcept = (typeof LOGO_CONCEPTS)[number];

export interface LogoBrief extends ThemeOverrides {
  name: string;
  tagline?: string;
  description?: string;
  style?: string;
  concept?: LogoConcept;
  seed?: number;
  variant?: number;
}

const id = () => newId('el');
const mark = { role: 'logo-mark' as const };

/** Build the symbol inside a square box using two colours. */
function buildMark(concept: LogoConcept, x: number, y: number, s: number, fg: string, alt: string, onFg: string, t: Theme, name: string, r: Rng): DesignElement[] {
  const p = (d: string, fill: string, extra: Record<string, unknown> = {}): DesignElement => ({ id: id(), type: 'path', x, y, width: s, height: s, viewBox: [100, 100], d, fill, ...mark, ...extra } as DesignElement);
  switch (concept) {
    case 'monogram': {
      const initials = name.split(/\s+/).filter(Boolean).slice(0, name.split(/\s+/).length > 1 ? 2 : 1).map((w) => w[0]).join('').toUpperCase();
      const radius = t.radius >= 20 ? s / 2 : t.radius === 0 ? 0 : s * 0.22;
      const style = { fontFamily: t.fonts.display, fontWeight: Math.max(500, t.fonts.displayWeight), letterSpacing: initials.length > 1 ? -0.04 : 0, lineHeight: 1 };
      const l = fitText(initials, style, { maxWidth: s * 0.62, maxHeight: s * 0.6, maxSize: s * 0.62 });
      return [
        { id: id(), type: 'rect', x, y, width: s, height: s, radius, fill: fg, ...mark, name: 'mark-shape' },
        { id: id(), type: 'text', x, y, width: s, height: s, text: initials, ...style, fontSize: l.fontSize, fill: onFg, align: 'center', verticalAlign: 'middle', ...mark, name: 'mark-letter' },
      ];
    }
    case 'overlap':
      return [
        { id: id(), type: 'ellipse', x, y: y + s * 0.16, width: s * 0.68, height: s * 0.68, fill: fg, ...mark },
        { id: id(), type: 'ellipse', x: x + s * 0.32, y: y + s * 0.16, width: s * 0.68, height: s * 0.68, fill: alt, opacity: 0.88, ...mark },
      ];
    case 'bars': {
      const rad = t.radius === 0 ? 0 : s * 0.07, w = s * 0.24, g = s * 0.14;
      return [0.42, 0.7, 1].map((h, i) => ({ id: id(), type: 'rect', x: x + i * (w + g), y: y + s * (1 - h), width: w, height: s * h, radius: rad, fill: i === 2 ? alt : fg, ...mark } as DesignElement));
    }
    case 'arcs':
      return [
        p('M8,92V70A62,62 0 0 1 70,8H92V30H70A40,40 0 0 0 30,70V92Z', fg),
        p('M48,92V76A28,28 0 0 1 76,48H92V66H76A10,10 0 0 0 66,76V92Z', alt),
      ];
    case 'pinwheel': {
      const q = ['M50,50V4A46,46 0 0 1 96,50Z', 'M50,50H96A46,46 0 0 1 50,96Z', 'M50,50V96A46,46 0 0 1 4,50Z', 'M50,50H4A46,46 0 0 1 50,4Z'];
      const rot = r.pick([0, 45]);
      return q.map((d, i) => p(d, i % 2 ? alt : fg, { ...(rot ? { rotation: rot } : {}), opacity: i % 2 ? 0.92 : 1 }));
    }
    case 'prism':
      return [
        p('M50,4L96,50L50,96L4,50Z', fg),
        p('M50,28L72,50L50,72L28,50Z', onFg),
        p('M50,4L96,50H72L50,28Z', alt, { opacity: 0.9 }),
      ];
    case 'orbit':
      return [
        p('M50,6A44,44 0 1 1 49.9,6ZM50,24A26,26 0 1 0 50.1,24Z', fg, { fillRule: 'evenodd' }),
        { id: id(), type: 'ellipse', x: x + s * 0.66, y: y + s * 0.04, width: s * 0.3, height: s * 0.3, fill: alt, ...mark },
      ];
    default:
      return [];
  }
}

function lockup(ab: Artboard, concept: LogoConcept, brief: LogoBrief, t: Theme, colors: { fg: string; alt: string; onFg: string; ink: string; muted: string }, r: Rng, stacked: boolean) {
  const { width: W, height: H } = ab;
  const f = t.fonts;
  const nameStyle = { fontFamily: f.display, fontWeight: Math.max(500, f.displayWeight), letterSpacing: f.displayTracking, lineHeight: 1.05, textTransform: (f.displayCase === 'uppercase' ? 'uppercase' : 'none') as 'uppercase' | 'none' };
  const hasMark = concept !== 'wordmark';
  const s = hasMark ? Math.round(Math.min(W, H) * (stacked ? 0.3 : 0.24)) : 0;
  const gap = hasMark ? s * (stacked ? 0.28 : 0.32) : 0;
  const maxText = stacked ? W * 0.76 : W * 0.8 - s - gap;
  const nl = fitText(brief.name, nameStyle, { maxWidth: maxText, maxLines: 1, maxSize: stacked ? s * 0.62 || H * 0.2 : s * 0.72 || H * 0.24, minSize: 14 });
  const tagSize = Math.max(12, nl.fontSize * 0.26);
  const tagStyle = { fontFamily: f.body, fontWeight: 500, letterSpacing: 0.04, lineHeight: 1.3 };
  const tagW = brief.tagline ? measureLine(brief.tagline, { ...tagStyle, fontSize: tagSize }) : 0;
  const textW = Math.max(nl.width, tagW), textH = nl.height + (brief.tagline ? tagSize * 1.9 : 0);
  const els: DesignElement[] = [];
  let tx: number, ty: number;
  if (stacked || !hasMark) {
    const total = s + gap + textH;
    const top = (H - total) / 2;
    if (hasMark) els.push(...buildMark(concept, (W - s) / 2, top, s, colors.fg, colors.alt, colors.onFg, t, brief.name, r));
    tx = (W - textW) / 2; ty = top + s + gap;
  } else {
    const total = s + gap + textW;
    const left = (W - total) / 2;
    els.push(...buildMark(concept, left, (H - s) / 2, s, colors.fg, colors.alt, colors.onFg, t, brief.name, r));
    tx = left + s + gap; ty = (H - textH) / 2;
  }
  const center = stacked || !hasMark;
  els.push({ id: id(), type: 'text', role: 'brand', name: 'wordmark', text: brief.name, x: tx, y: ty, width: Math.ceil(textW) + 2, height: Math.ceil(nl.height), ...nameStyle, fontSize: nl.fontSize, fill: colors.ink, align: center ? 'center' : 'left' });
  if (concept === 'wordmark') {
    // A single accent full stop gives the wordmark its own signature.
    const d = nl.fontSize * 0.16;
    els.push({ id: id(), type: 'ellipse', x: tx + (textW + nl.width) / 2 + d * 0.5, y: ty + nl.baseline - d, width: d, height: d, fill: colors.alt, ...mark, name: 'accent-dot' });
  }
  if (brief.tagline) els.push({ id: id(), type: 'text', role: 'subheadline', name: 'tagline', text: brief.tagline, x: tx, y: ty + nl.height + tagSize * 0.6, width: Math.ceil(textW) + 2, height: Math.ceil(tagSize * 1.3), ...tagStyle, fontSize: tagSize, fill: colors.muted, align: center ? 'center' : 'left' });
  ab.elements = els;
}

/** Compose a logo system: primary lockup, reversed lockup, stacked lockup and an app-icon mark. */
export function composeLogo(brief: LogoBrief): { doc: GraphicDoc; notes: string[] } {
  if (!brief.name?.trim()) throw invalid('create_logo needs `name` (the brand name to set in the wordmark).');
  const seed = brief.seed ?? hashString(`${brief.name}|${brief.style ?? ''}|${brief.description ?? ''}`);
  const variant = brief.variant ?? 0;
  const t = resolveTheme({ ...brief, description: `${brief.description ?? ''} ${brief.name}`, seed, variant: Math.floor(variant / LOGO_CONCEPTS.length) });
  const r = rng(seed + variant * 31);
  if (brief.concept && !LOGO_CONCEPTS.includes(brief.concept)) throw invalid(`Unknown logo concept "${brief.concept}".`, `Use one of: ${LOGO_CONCEPTS.join(', ')}.`);
  const concept: LogoConcept = brief.concept ?? LOGO_CONCEPTS[(seed + variant) % LOGO_CONCEPTS.length];
  const c = t.colors;
  const ab = (name: string, w: number, h: number, bg: string): Artboard => ({ id: newId('ab'), name, width: w, height: h, background: bg, elements: [] });
  const primary = ab('Primary lockup', 1600, 900, c.bg);
  lockup(primary, concept, brief, t, { fg: c.brand, alt: c.accent, onFg: c.onBrand, ink: c.ink, muted: c.muted }, rng(seed), false);
  const reversed = ab('Reversed lockup', 1600, 900, c.brand);
  const onB = c.onBrand;
  lockup(reversed, concept, brief, t, { fg: onB, alt: mix(onB, c.brand, 0.35), onFg: c.brand, ink: onB, muted: mix(onB, c.brand, 0.25) }, rng(seed), false);
  const stacked = ab('Stacked lockup', 1200, 1200, c.surface);
  lockup(stacked, concept, brief, t, { fg: c.brand, alt: c.accent, onFg: c.onBrand, ink: c.ink, muted: c.muted }, rng(seed), true);
  const icon = ab('App icon / mark', 1024, 1024, c.brand);
  const s = 1024 * 0.52;
  icon.elements = buildMark(concept === 'wordmark' ? 'monogram' : concept, (1024 - s) / 2, (1024 - s) / 2, s, concept === 'wordmark' || concept === 'monogram' ? c.brand : onB, mix(onB, c.brand, 0.4), concept === 'wordmark' || concept === 'monogram' ? onB : c.brand, { ...t, radius: 0 }, brief.name, r);
  if (concept === 'wordmark' || concept === 'monogram') icon.elements = icon.elements.filter((e) => e.type === 'text').map((e) => ({ ...e, fill: bestOn(c.brand, [onB]) }));
  return {
    doc: { kind: 'graphic', theme: t, artboards: [primary, reversed, stacked, icon], meta: { type: 'logo', recipe: `logo:${concept}`, description: brief.description, style: brief.style, seed, content: { brand: brief.name, subheadline: brief.tagline } } },
    notes: [`Concept "${concept}". Other concepts: ${LOGO_CONCEPTS.filter((k) => k !== concept).join(', ')}. Use generate_design_variations or pass concept to explore.`],
  };
}
