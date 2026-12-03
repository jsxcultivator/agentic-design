import sharp from 'sharp';
import {
  type Artboard, type DesignElement, type GraphicDoc, type InspectionIssue, type InspectionReport, type TextElement,
  contrastRatio, fillColor, parseColor, toHex, ensureContrast, round,
} from '@adi/shared';
import { checkBrandConsistency } from '@adi/design-system';
import { flatten, layoutElement, type SvgOptions } from '@adi/graphics-engine';
import { renderArtboard } from './raster.ts';

interface Box { x: number; y: number; width: number; height: number }
const inter = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

/** The box the glyphs actually occupy (text boxes are often wider than their content). */
export function textInkBox(el: TextElement): Box & { overflowY: boolean; overflowX: boolean; fontSize: number } {
  const l = layoutElement(el);
  const va = el.verticalAlign ?? 'top';
  const y = el.y + (va === 'middle' ? (el.height - l.height) / 2 : va === 'bottom' ? el.height - l.height : 0);
  const x = el.align === 'center' ? el.x + (el.width - l.width) / 2 : el.align === 'right' ? el.x + el.width - l.width : el.x;
  return { x, y, width: l.width, height: l.height, overflowY: l.height > el.height + Math.max(2, l.fontSize * 0.2), overflowX: l.width > el.width + 1, fontSize: l.fontSize };
}

export function summarize(issues: InspectionIssue[], checked: string[], designId?: string): InspectionReport {
  const counts = { error: 0, warning: 0, info: 0 };
  for (const i of issues) counts[i.severity]++;
  const score = Math.max(0, Math.round(100 - counts.error * 15 - counts.warning * 6 - counts.info * 1));
  const passed = counts.error === 0 && score >= 80;
  const summary = issues.length === 0 ? 'No issues found.' : `${counts.error} error(s), ${counts.warning} warning(s), ${counts.info} note(s). ${passed ? 'Design passes.' : 'Fix errors first, then warnings; many issues include ready-to-apply `fix` operations.'}`;
  const order = { error: 0, warning: 1, info: 2 };
  return { designId, score, passed, summary, counts, issues: [...issues].sort((a, b) => order[a.severity] - order[b.severity]), checked };
}

export const GRAPHIC_CHECKS = ['bounds', 'text_overflow', 'text_size', 'contrast', 'overlap', 'alignment', 'margins', 'typography_consistency', 'visual_hierarchy', 'missing_assets', 'brand_consistency'];

async function inspectArtboard(ab: Artboard, doc: GraphicDoc, o: SvgOptions): Promise<InspectionIssue[]> {
  const issues: InspectionIssue[] = [];
  const all = flatten(ab.elements).filter((e) => e.visible !== false);
  const texts = all.filter((e): e is TextElement => e.type === 'text' && e.text.trim().length > 0);
  const min = Math.min(ab.width, ab.height);
  const push = (i: Omit<InspectionIssue, 'artboardId'>) => issues.push({ ...i, artboardId: ab.id });
  const ink = new Map(texts.map((t) => [t.id, textInkBox(t)]));

  // Background as it appears behind text: one low-res render with all text removed.
  const scale = Math.min(1, 480 / Math.max(ab.width, ab.height));
  let raw: { data: Buffer; info: sharp.OutputInfo } | null = null;
  try {
    const r = await renderArtboard(ab, { ...o, scale, omit: new Set(texts.map((t) => t.id)) });
    raw = await sharp(r.data).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  } catch { raw = null; }
  const sample = (b: Box) => {
    if (!raw) return null;
    const { width: W, height: H, channels: C } = raw.info;
    const x0 = Math.max(0, Math.floor(b.x * scale)), y0 = Math.max(0, Math.floor(b.y * scale));
    const x1 = Math.min(W, Math.ceil((b.x + b.width) * scale)), y1 = Math.min(H, Math.ceil((b.y + b.height) * scale));
    if (x1 <= x0 || y1 <= y0) return null;
    let r = 0, g = 0, bl = 0, n = 0, lo = 255, hi = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = (y * W + x) * C;
      r += raw.data[i]; g += raw.data[i + 1]; bl += raw.data[i + 2]; n++;
      const lum = 0.2126 * raw.data[i] + 0.7152 * raw.data[i + 1] + 0.0722 * raw.data[i + 2];
      if (lum < lo) lo = lum; if (lum > hi) hi = lum;
    }
    return { color: toHex({ r: r / n, g: g / n, b: bl / n }), busy: (hi - lo) / 255 };
  };

  for (const el of all) {
    if (el.type === 'group') continue;
    if (!(Math.abs(el.width) > 0) && el.type !== 'line') push({ code: 'zero_size', severity: 'warning', elementId: el.id, message: `${el.type} "${el.name ?? el.id}" has no width.`, suggestion: 'Give it a size or remove it.', fix: [{ op: 'remove_element', id: el.id }] });
    if (el.type === 'image' && !/^(data:|https?:)/.test(el.src) && !o.resolveImage?.(el.src)) push({ code: 'missing_asset', severity: 'error', elementId: el.id, message: `Image "${el.name ?? el.id}" references asset "${el.src}" which could not be resolved.`, suggestion: 'Import the asset with import_asset and update `src`, or remove the image.' });
  }

  for (const t of texts) {
    const b = ink.get(t.id)!;
    const label = `${t.role ?? 'text'} "${t.text.slice(0, 32)}${t.text.length > 32 ? '…' : ''}"`;
    const out = { l: -b.x, t: -b.y, r: b.x + b.width - ab.width, b: b.y + b.height - ab.height };
    const worst = Math.max(out.l, out.t, out.r, out.b);
    if (worst > 1) {
      let dx = out.r > 1 ? -(out.r + min * 0.05) : out.l > 1 ? out.l + min * 0.05 : 0;
      const dy = out.b > 1 ? -(out.b + min * 0.05) : out.t > 1 ? out.t + min * 0.05 : 0;
      // Prefer the edge the other text already lines up on over "just inside the artboard".
      if (dx !== 0 && (t.align ?? 'left') === 'left') {
        const counts = new Map<number, number>();
        for (const o2 of texts) if (o2.id !== t.id && (o2.align ?? 'left') === 'left') { const x = Math.round(ink.get(o2.id)!.x); if (x >= 0 && x + b.width <= ab.width) counts.set(x, (counts.get(x) ?? 0) + 1); }
        const shared = [...counts.entries()].sort((p, q) => q[1] - p[1] || Math.abs(p[0] - (b.x + dx)) - Math.abs(q[0] - (b.x + dx)))[0];
        if (shared) dx = shared[0] - b.x;
      }
      const tooBig = b.width > ab.width * 0.95 || b.height > ab.height * 0.95;
      push({ code: 'out_of_bounds', severity: 'error', elementId: t.id, message: `${label} extends ${Math.round(worst)}px outside the artboard and will be clipped.`, suggestion: tooBig ? 'Reduce the font size or narrow the text box so it wraps.' : 'Move it back inside the artboard.', fix: tooBig ? [{ op: 'update_element', id: t.id, props: { fontSize: Math.floor(t.fontSize * Math.min(0.9, (ab.width * 0.86) / Math.max(1, b.width))) } }] : [{ op: 'transform_element', id: t.id, dx: Math.round(dx), dy: Math.round(dy) }], data: { overflowPx: Math.round(worst) } });
    } else {
      const edge = Math.min(b.x, b.y, ab.width - b.x - b.width, ab.height - b.y - b.height);
      if (edge < min * 0.025) push({ code: 'tight_margin', severity: 'warning', elementId: t.id, message: `${label} sits only ${Math.round(edge)}px from the edge.`, suggestion: `Keep text at least ${Math.round(min * 0.05)}px from the artboard edge.`, data: { marginPx: Math.round(edge) } });
    }
    if (b.overflowX) push({ code: 'text_overflow', severity: 'warning', elementId: t.id, message: `${label} has a word wider than its text box.`, suggestion: 'Widen the text box or reduce the font size.', fix: [{ op: 'update_element', id: t.id, props: { fit: 'shrink' } }] });
    else if (b.overflowY && t.fit !== 'shrink') push({ code: 'text_overflow', severity: 'warning', elementId: t.id, message: `${label} is taller than its text box by ${Math.round(b.height - t.height)}px.`, suggestion: 'Let the box grow, or shrink the text to fit.', fix: [{ op: 'update_element', id: t.id, props: { height: Math.ceil(b.height) } }] });
    if (b.fontSize < min * 0.014) push({ code: 'text_too_small', severity: 'warning', elementId: t.id, message: `${label} is ${round(b.fontSize, 1)}px, likely unreadable at this canvas size.`, suggestion: `Use at least ${Math.ceil(min * 0.018)}px.`, fix: [{ op: 'update_element', id: t.id, props: { fontSize: Math.ceil(min * 0.018) } }] });
    const fg = fillColor(t.fill, '#000000');
    const bg = sample(b);
    const fgc = parseColor(fg);
    if (bg && fgc && (fgc.a ?? 1) > 0.5 && (t.opacity ?? 1) > 0.5) {
      const ratio = contrastRatio(fg, bg.color);
      const large = b.fontSize >= min * 0.045;
      const need = large ? 3 : 4.5;
      if (ratio < need) {
        const better = ensureContrast(toHex({ r: fgc.r, g: fgc.g, b: fgc.b }), bg.color, need + 0.3);
        push({ code: 'low_contrast', severity: ratio < need * 0.67 ? 'error' : 'warning', elementId: t.id, message: `${label} has a contrast ratio of ${round(ratio, 2)}:1 against its background (${bg.color}); WCAG AA needs ${need}:1.`, suggestion: `Change the text colour to ${better}, or put a solid shape behind it.`, fix: [{ op: 'update_element', id: t.id, props: { fill: better } }], data: { ratio: round(ratio, 2), required: need, background: bg.color, busyBackground: bg.busy > 0.45 } });
      } else if (bg.busy > 0.6 && ratio < need * 1.6) push({ code: 'busy_background', severity: 'info', elementId: t.id, message: `${label} sits on a high-variance background; legibility may suffer in places.`, suggestion: 'Add a scrim or solid panel behind the text.' });
    }
  }

  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const a = ink.get(texts[i].id)!, b = ink.get(texts[j].id)!;
    const ov = inter(a, b), small = Math.min(a.width * a.height, b.width * b.height);
    if (small > 0 && ov / small > 0.12) push({ code: 'text_overlap', severity: 'error', elementId: texts[j].id, message: `Text "${texts[i].text.slice(0, 24)}" and "${texts[j].text.slice(0, 24)}" overlap.`, suggestion: 'Move one of them or reduce font sizes so the blocks do not collide.', data: { otherElementId: texts[i].id, overlapRatio: round(ov / small, 2) } });
  }

  // Near-miss alignment: left edges that almost, but not quite, line up.
  const tol = Math.max(2, ab.width * 0.012);
  const lefts = texts.filter((t) => (t.align ?? 'left') === 'left').map((t) => ({ t, x: ink.get(t.id)!.x })).sort((a, b) => a.x - b.x);
  const flagged = new Set<string>();
  for (let i = 1; i < lefts.length; i++) {
    const d = lefts[i].x - lefts[i - 1].x;
    if (d > 0.75 && d <= tol && !flagged.has(lefts[i].t.id)) {
      flagged.add(lefts[i].t.id);
      push({ code: 'misaligned', severity: 'warning', elementId: lefts[i].t.id, message: `"${lefts[i].t.text.slice(0, 24)}" is ${round(d, 1)}px off the left edge of "${lefts[i - 1].t.text.slice(0, 24)}".`, suggestion: 'Snap both to the same left edge.', fix: [{ op: 'transform_element', id: lefts[i].t.id, dx: -round(d, 2) }], data: { offsetPx: round(d, 1) } });
    }
  }

  const fams = [...new Set(texts.map((t) => t.fontFamily))];
  if (fams.length > 3) push({ code: 'too_many_fonts', severity: 'warning', message: `${fams.length} font families are in use (${fams.join(', ')}).`, suggestion: 'Limit a composition to two families: one display, one text.' });
  const sizes = [...new Set(texts.map((t) => Math.round(ink.get(t.id)!.fontSize)))].sort((a, b) => b - a);
  if (sizes.length > 6) push({ code: 'too_many_sizes', severity: 'info', message: `${sizes.length} distinct font sizes are in use.`, suggestion: 'Consolidate to a 3 to 5 step type scale.' });
  if (sizes.length >= 2 && sizes[0] / sizes[1] < 1.25 && texts.length >= 3) push({ code: 'weak_hierarchy', severity: 'info', message: `The largest text (${sizes[0]}px) is barely bigger than the next (${sizes[1]}px).`, suggestion: 'Make the primary message at least 1.5x the secondary text.' });
  if (texts.length && !texts.some((t) => t.role === 'headline' || t.role === 'brand' || t.role === 'stat') && doc.meta.type !== 'illustration') push({ code: 'no_focal_text', severity: 'info', message: 'No element is marked as the headline.', suggestion: 'Set role "headline" on the primary message so resizing and restyling keep it dominant.' });
  return issues;
}

/** Inspect a graphic document for layout, typography, contrast and consistency problems. */
export async function inspectGraphic(doc: GraphicDoc, o: SvgOptions & { designId?: string; artboardId?: string } = {}): Promise<InspectionReport> {
  const issues: InspectionIssue[] = [];
  for (const ab of doc.artboards) if (!o.artboardId || ab.id === o.artboardId) issues.push(...(await inspectArtboard(ab, doc, o)));
  const els = doc.artboards.flatMap((a) => flatten(a.elements));
  const colors = els.flatMap((e) => ('fill' in e && typeof e.fill === 'string' && e.type === 'text' ? [e.fill] : []));
  const fonts = els.flatMap((e) => (e.type === 'text' ? [e.fontFamily] : []));
  for (const b of checkBrandConsistency(doc.theme, { colors, fonts }).issues) issues.push({ code: b.code, severity: 'info', message: b.message, suggestion: b.code === 'off_brand_font' ? `Use ${doc.theme.fonts.display} or ${doc.theme.fonts.body}.` : 'Use a colour from the design theme, or update the theme.', data: { value: b.value } });
  return summarize(issues, GRAPHIC_CHECKS, o.designId);
}

export type { DesignElement };
