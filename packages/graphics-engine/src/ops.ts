import {
  type Artboard, type DesignElement, type GraphicDoc, type GroupElement, type TextElement, type Fill,
  AdiError, invalid, notFound, newId, deepClone,
} from '@adi/shared';
import { layoutElement, layoutText, measureLine, styleOf } from './text.ts';
import { resolveFamily } from './fonts.ts';

// ---------- traversal ----------
export function walk(elements: DesignElement[], fn: (el: DesignElement, parent: DesignElement[] , index: number) => void) {
  elements.forEach((el, i) => { fn(el, elements, i); if (el.type === 'group') walk(el.children, fn); });
}
export function flatten(elements: DesignElement[]): DesignElement[] {
  const out: DesignElement[] = [];
  walk(elements, (el) => out.push(el));
  return out;
}
export function locate(doc: GraphicDoc, id: string): { el: DesignElement; parent: DesignElement[]; index: number; artboard: Artboard } | null {
  for (const artboard of doc.artboards) {
    let hit: { el: DesignElement; parent: DesignElement[]; index: number } | null = null;
    walk(artboard.elements, (el, parent, index) => { if (el.id === id) hit = { el, parent, index }; });
    if (hit) return { ...(hit as { el: DesignElement; parent: DesignElement[]; index: number }), artboard };
  }
  return null;
}
export function unionBox(els: { x: number; y: number; width: number; height: number }[]) {
  if (!els.length) return { x: 0, y: 0, width: 0, height: 0 };
  const x1 = Math.min(...els.map((e) => Math.min(e.x, e.x + e.width))), y1 = Math.min(...els.map((e) => Math.min(e.y, e.y + e.height)));
  const x2 = Math.max(...els.map((e) => Math.max(e.x, e.x + e.width))), y2 = Math.max(...els.map((e) => Math.max(e.y, e.y + e.height)));
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}
export function translate(el: DesignElement, dx: number, dy: number) {
  el.x += dx; el.y += dy;
  if (el.type === 'group') {
    el.children.forEach((c) => translate(c, dx, dy));
    if (el.clip) { el.clip.x += dx; el.clip.y += dy; }
  }
}
/** Scale an element (and its children) around an origin. */
export function scaleElement(el: DesignElement, sx: number, sy: number, ox: number, oy: number) {
  el.x = ox + (el.x - ox) * sx; el.y = oy + (el.y - oy) * sy;
  el.width *= sx; el.height *= sy;
  const s = Math.min(sx, sy);
  if (el.type === 'text') { el.fontSize = Math.max(1, Math.round(el.fontSize * s * 100) / 100); if (el.strokeWidth) el.strokeWidth *= s; }
  if ((el.type === 'rect' || el.type === 'image') && typeof el.radius === 'number') el.radius *= s;
  if ('strokeWidth' in el && el.type !== 'text' && el.type !== 'icon' && el.strokeWidth) el.strokeWidth *= s;
  if (el.type === 'pattern' && el.scale) el.scale *= s;
  if (el.shadow) el.shadow = { ...el.shadow, x: el.shadow.x * s, y: el.shadow.y * s, blur: el.shadow.blur * s };
  if (el.blur) el.blur *= s;
  if (el.type === 'group') {
    el.children.forEach((c) => scaleElement(c, sx, sy, ox, oy));
    if (el.clip) el.clip = { x: ox + (el.clip.x - ox) * sx, y: oy + (el.clip.y - oy) * sy, width: el.clip.width * sx, height: el.clip.height * sy, radius: (el.clip.radius ?? 0) * s };
  }
}
function refreshGroups(elements: DesignElement[]) {
  for (const el of elements) if (el.type === 'group') { refreshGroups(el.children); Object.assign(el, el.clip ? { x: el.clip.x, y: el.clip.y, width: el.clip.width, height: el.clip.height } : unionBox(el.children)); }
}
/** Buttons are a group of [background rect, label] that share one box. Returns the background for a label. */
function buttonBackground(doc: GraphicDoc, label: TextElement) {
  const hit = locate(doc, label.id);
  const bg = hit?.parent.find((e) => e.type === 'rect' && Math.abs(e.x - label.x) < 1 && Math.abs(e.y - label.y) < 1 && Math.abs(e.width - label.width) < 1 && Math.abs(e.height - label.height) < 1);
  return hit && bg ? { bg, artboard: hit.artboard } : null;
}
/** Keep the composed padding (1.3 x font size per side), the button height and the edge it was aligned to. */
function refitButton(label: TextElement, bg: DesignElement, ab: Artboard) {
  const text = (label.textTransform === 'uppercase' ? label.text.toUpperCase() : label.text).replace(/\n/g, ' ');
  const maxW = ab.width - Math.min(bg.x, ab.width * 0.08) * 2;
  const w = Math.min(maxW, Math.round(measureLine(text, styleOf(label)) + label.fontSize * 2.6));
  const h = Math.max(bg.height, Math.round(label.fontSize * 2.5));
  const cx = bg.x + bg.width / 2;
  const x = Math.abs(cx - ab.width / 2) < 2 ? ab.width / 2 - w / 2 : bg.x > ab.width / 2 && bg.x + bg.width > ab.width * 0.8 ? bg.x + bg.width - w : bg.x;
  const y = bg.y + bg.height / 2 - h / 2;
  for (const e of [bg, label]) Object.assign(e, { x: Math.max(0, Math.min(x, ab.width - w)), y, width: w, height: h });
}
function reId(el: DesignElement): DesignElement {
  el.id = newId('el');
  if (el.type === 'group') el.children.forEach(reId);
  return el;
}

// ---------- element normalisation ----------
const TYPES = ['rect', 'ellipse', 'line', 'path', 'text', 'image', 'icon', 'pattern', 'group'];
/** letterSpacing is a fraction of the font size. A pixel value such as -4 would collapse the line to one glyph, so reject it with the fix. */
function checkTracking(v: unknown) {
  if (v !== undefined && v !== null && !(typeof v === 'number' && v >= -0.2 && v <= 2)) throw invalid(`letterSpacing ${JSON.stringify(v)} is out of range.`, 'letterSpacing is in em (a fraction of the font size), from -0.2 to 2. For -4 px at 200 px type, pass -0.02.');
}
export function normalizeElement(input: Record<string, unknown>, ab: Artboard): DesignElement {
  const type = input.type as string;
  if (!TYPES.includes(type)) throw invalid(`Unknown element type "${type}".`, `Use one of: ${TYPES.join(', ')}.`);
  const el = { ...deepClone(input), id: (input.id as string) || newId('el') } as DesignElement;
  el.x = Number(el.x ?? 0); el.y = Number(el.y ?? 0);
  if (el.type === 'text') {
    el.text = String(el.text ?? '');
    el.fontFamily = resolveFamily(el.fontFamily);
    el.fontSize = Number(el.fontSize ?? Math.round(ab.width / 20));
    el.fontWeight ??= 400; el.fill ??= '#111111'; el.lineHeight ??= 1.2;
    checkTracking(el.letterSpacing);
    if (!el.width) el.width = Math.min(Math.ceil(layoutText(el.text, styleOf(el)).width) + 2, Math.max(40, ab.width - el.x));
    if (!el.height) el.height = Math.ceil(layoutElement({ ...el, height: 0, fit: 'none' }).height);
  } else if (el.type === 'group') {
    el.children = ((input.children as Record<string, unknown>[]) ?? []).map((c) => normalizeElement(c, ab));
    Object.assign(el, unionBox(el.children));
  } else {
    const d = el.type === 'icon' ? Math.round(ab.width / 12) : el.type === 'line' ? 0 : Math.round(ab.width / 4);
    el.width = Number(el.width ?? (el.type === 'line' ? ab.width / 4 : d));
    el.height = Number(el.height ?? d);
    if (el.type === 'rect' || el.type === 'ellipse') el.fill ??= '#888888';
    if (el.type === 'line') { el.stroke ??= '#111111'; el.strokeWidth ??= 2; }
    if (el.type === 'path') { if (!el.d) throw invalid('Path elements need `d` path data.'); el.viewBox ??= [100, 100]; el.fill ??= '#111111'; }
    if (el.type === 'image' && !el.src) throw invalid('Image elements need `src` (an asset id from import_asset, or a data:/https: URL).');
    if (el.type === 'icon' && !el.icon) throw invalid('Icon elements need `icon` (a Lucide icon name; find one with search_assets kind="icon").');
    if (el.type === 'pattern') el.pattern ??= 'dots';
  }
  return el;
}

// ---------- operations ----------
export type Selector = { id?: string; ids?: string[]; where?: { role?: string; type?: string; name?: string } };
export type GraphicOp =
  | { op: 'add_element'; element: Record<string, unknown>; index?: number; parent_id?: string; artboard_id?: string }
  | ({ op: 'update_element'; props: Record<string, unknown> } & Selector)
  | { op: 'remove_element'; id: string }
  | { op: 'transform_element'; id: string; x?: number; y?: number; dx?: number; dy?: number; width?: number; height?: number; scale?: number; rotation?: number }
  | { op: 'reorder_element'; id: string; to: 'front' | 'back' | 'forward' | 'backward' | number }
  | { op: 'duplicate_element'; id: string; dx?: number; dy?: number }
  | { op: 'group_elements'; ids: string[]; name?: string }
  | { op: 'ungroup_element'; id: string }
  | { op: 'align_elements'; ids: string[]; align: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'; relative_to?: 'artboard' | 'selection' }
  | { op: 'distribute_elements'; ids: string[]; axis: 'horizontal' | 'vertical' }
  | { op: 'set_background'; fill: Fill; artboard_id?: string }
  | { op: 'resize_artboard'; width: number; height: number; mode?: 'scale' | 'crop'; artboard_id?: string };

export interface OpResult { op: string; ok: true; affected: string[]; note?: string }

function artboardOf(doc: GraphicDoc, id?: string): Artboard {
  const ab = id ? doc.artboards.find((a) => a.id === id) : doc.artboards[0];
  if (!ab) throw notFound('Artboard', id ?? '(first)', `Available artboards: ${doc.artboards.map((a) => a.id).join(', ')}`);
  return ab;
}
function need(doc: GraphicDoc, id: string) {
  const hit = locate(doc, id);
  if (!hit) {
    const known = doc.artboards.flatMap((a) => flatten(a.elements)).slice(0, 40).map((e) => `${e.id}${e.role ? `(${e.role})` : ''}`).join(', ');
    throw notFound('Element', id, `Call inspect_design / get_design to list element ids. Known: ${known}`);
  }
  return hit;
}
function select(doc: GraphicDoc, sel: Selector): DesignElement[] {
  if (sel.id) return [need(doc, sel.id).el];
  if (sel.ids?.length) return sel.ids.map((id) => need(doc, id).el);
  if (sel.where && Object.keys(sel.where).length) {
    const w = sel.where;
    const hits = doc.artboards.flatMap((a) => flatten(a.elements)).filter((e) => (!w.role || e.role === w.role) && (!w.type || e.type === w.type) && (!w.name || e.name === w.name));
    if (!hits.length) throw new AdiError('not_found', `No elements match ${JSON.stringify(w)}.`, { hint: 'Check roles/types with inspect_design.' });
    return hits;
  }
  throw invalid('update_element needs `id`, `ids`, or a `where` selector (e.g. {"role":"headline"}).');
}

const READONLY = new Set(['id', 'type', 'children']);
function applyProps(el: DesignElement, props: Record<string, unknown>) {
  const before = el.type === 'text' ? layoutElement(el) : null;
  const prevHeight = el.height;
  for (const [k, v] of Object.entries(props)) {
    if (READONLY.has(k)) continue;
    if ((k === 'x' || k === 'y') && el.type === 'group') { translate(el, k === 'x' ? Number(v) - el.x : 0, k === 'y' ? Number(v) - el.y : 0); continue; }
    if (v === null) delete (el as unknown as Record<string, unknown>)[k];
    else (el as unknown as Record<string, unknown>)[k] = v;
  }
  if (el.type === 'text') {
    el.fontFamily = resolveFamily(el.fontFamily);
    // Auto-height: keep the box in sync with its content unless the caller sized it or it shrinks to fit.
    checkTracking(el.letterSpacing);
    const touched = ['text', 'fontSize', 'fontFamily', 'fontWeight', 'lineHeight', 'letterSpacing', 'width', 'textTransform', 'italic'].some((k) => k in props);
    if (touched && !('height' in props) && el.fit !== 'shrink') {
      let l = layoutElement({ ...el, height: 0 } as TextElement);
      // New words in the same box: when only the copy changed and it now needs more room than the
      // element had, set it smaller (down to 45%) so it keeps its place in the composition, as a
      // designer would, and does not grow over its neighbours.
      const copyOnly = 'text' in props && !['fontSize', 'width', 'lineHeight', 'fit'].some((k) => k in props);
      if (copyOnly && before && prevHeight > 0 && l.height > prevHeight * 1.02) {
        let lo = el.fontSize * 0.45, hi = el.fontSize;
        for (let i = 0; i < 14; i++) {
          const mid = (lo + hi) / 2;
          const t = layoutElement({ ...el, height: 0, fontSize: mid } as TextElement);
          if (t.height <= prevHeight && t.width <= el.width + 0.5) lo = mid; else hi = mid;
        }
        el.fontSize = Math.round(lo * 10) / 10;
        l = layoutElement({ ...el, height: 0 } as TextElement);
      }
      const nh = Math.ceil(l.height);
      // Bottom/middle anchored text keeps its anchor when its height changes.
      if (before && el.verticalAlign === 'bottom') el.y += el.height - nh;
      else if (before && el.verticalAlign === 'middle') el.y += (el.height - nh) / 2;
      el.height = nh;
    }
  }
}

/** Apply edit operations in order to a (cloned) graphic document. Throws AdiError on the first invalid op. */
export function applyGraphicOps(input: GraphicDoc, ops: GraphicOp[]): { doc: GraphicDoc; results: OpResult[] } {
  const doc = deepClone(input);
  const results: OpResult[] = [];
  ops.forEach((op, i) => {
    try {
      switch (op.op) {
        case 'add_element': {
          const ab = op.parent_id ? need(doc, op.parent_id).artboard : artboardOf(doc, op.artboard_id);
          const el = normalizeElement(op.element, ab);
          if (locate(doc, el.id)) el.id = newId('el');
          let target = ab.elements;
          if (op.parent_id) {
            const p = need(doc, op.parent_id).el;
            if (p.type !== 'group') throw invalid(`parent_id "${op.parent_id}" is not a group.`);
            target = p.children;
          }
          target.splice(op.index ?? target.length, 0, el);
          results.push({ op: op.op, ok: true, affected: [el.id] });
          break;
        }
        case 'update_element': {
          if (!op.props || typeof op.props !== 'object') throw invalid('update_element needs a `props` object.');
          const els = select(doc, op);
          els.forEach((el) => {
            const p = op.props as Record<string, unknown>;
            // A button label changed: resize the button around it (unless the caller sized it explicitly).
            const button = el.type === 'text' && el.role === 'cta' && p.width === undefined && ['text', 'fontSize', 'fontFamily', 'fontWeight', 'letterSpacing'].some((k) => p[k] !== undefined) ? buttonBackground(doc, el) : null;
            applyProps(el, op.props);
            if (button && el.type === 'text') refitButton(el, button.bg, button.artboard);
          });
          results.push({ op: op.op, ok: true, affected: els.map((e) => e.id) });
          break;
        }
        case 'remove_element': {
          const h = need(doc, op.id);
          h.parent.splice(h.index, 1);
          results.push({ op: op.op, ok: true, affected: [op.id] });
          break;
        }
        case 'transform_element': {
          const { el } = need(doc, op.id);
          if (op.scale && op.scale > 0) scaleElement(el, op.scale, op.scale, el.x + el.width / 2, el.y + el.height / 2);
          if (op.width !== undefined || op.height !== undefined) {
            const sx = op.width !== undefined && el.width ? op.width / el.width : 1, sy = op.height !== undefined && el.height ? op.height / el.height : 1;
            if (el.type === 'group') scaleElement(el, sx, sy, el.x, el.y);
            else { if (op.width !== undefined) el.width = op.width; if (op.height !== undefined) el.height = op.height; }
          }
          translate(el, (op.x !== undefined ? op.x - el.x : 0) + (op.dx ?? 0), (op.y !== undefined ? op.y - el.y : 0) + (op.dy ?? 0));
          if (op.rotation !== undefined) el.rotation = op.rotation;
          results.push({ op: op.op, ok: true, affected: [el.id] });
          break;
        }
        case 'reorder_element': {
          const h = need(doc, op.id);
          h.parent.splice(h.index, 1);
          const n = h.parent.length;
          const to = op.to === 'front' ? n : op.to === 'back' ? 0 : op.to === 'forward' ? Math.min(n, h.index + 1) : op.to === 'backward' ? Math.max(0, h.index - 1) : Math.max(0, Math.min(n, Number(op.to)));
          h.parent.splice(to, 0, h.el);
          results.push({ op: op.op, ok: true, affected: [op.id], note: `now at layer index ${to} of ${n}` });
          break;
        }
        case 'duplicate_element': {
          const h = need(doc, op.id);
          const copy = reId(deepClone(h.el));
          translate(copy, op.dx ?? 24, op.dy ?? 24);
          h.parent.splice(h.index + 1, 0, copy);
          results.push({ op: op.op, ok: true, affected: [copy.id] });
          break;
        }
        case 'group_elements': {
          if (!op.ids?.length) throw invalid('group_elements needs at least one id.');
          const hits = op.ids.map((id) => need(doc, id));
          const parent = hits[0].parent;
          if (hits.some((h) => h.parent !== parent)) throw invalid('All grouped elements must share the same parent.');
          const first = Math.min(...hits.map((h) => parent.indexOf(h.el)));
          const children = parent.filter((e) => op.ids.includes(e.id));
          const group: GroupElement = { id: newId('grp'), type: 'group', name: op.name ?? 'Group', children, ...unionBox(children) };
          for (const c of children) parent.splice(parent.indexOf(c), 1);
          parent.splice(first, 0, group);
          results.push({ op: op.op, ok: true, affected: [group.id] });
          break;
        }
        case 'ungroup_element': {
          const h = need(doc, op.id);
          if (h.el.type !== 'group') throw invalid(`Element "${op.id}" is a ${h.el.type}, not a group.`);
          h.parent.splice(h.index, 1, ...h.el.children);
          results.push({ op: op.op, ok: true, affected: h.el.children.map((c) => c.id) });
          break;
        }
        case 'align_elements': {
          const hits = op.ids.map((id) => need(doc, id));
          const ab = hits[0].artboard;
          const ref = (op.relative_to ?? (hits.length > 1 ? 'selection' : 'artboard')) === 'artboard' ? { x: 0, y: 0, width: ab.width, height: ab.height } : unionBox(hits.map((h) => h.el));
          for (const { el } of hits) {
            const dx = op.align === 'left' ? ref.x - el.x : op.align === 'center' ? ref.x + (ref.width - el.width) / 2 - el.x : op.align === 'right' ? ref.x + ref.width - el.width - el.x : 0;
            const dy = op.align === 'top' ? ref.y - el.y : op.align === 'middle' ? ref.y + (ref.height - el.height) / 2 - el.y : op.align === 'bottom' ? ref.y + ref.height - el.height - el.y : 0;
            translate(el, dx, dy);
          }
          results.push({ op: op.op, ok: true, affected: op.ids });
          break;
        }
        case 'distribute_elements': {
          if (op.ids.length < 3) throw invalid('distribute_elements needs at least three ids.');
          const k = op.axis === 'horizontal' ? (['x', 'width'] as const) : (['y', 'height'] as const);
          const els = op.ids.map((id) => need(doc, id).el).sort((a, b) => a[k[0]] - b[k[0]]);
          const start = els[0][k[0]], end = els[els.length - 1][k[0]] + els[els.length - 1][k[1]];
          const gap = (end - start - els.reduce((s, e) => s + e[k[1]], 0)) / (els.length - 1);
          let cur = start;
          for (const el of els) { const d = cur - el[k[0]]; translate(el, op.axis === 'horizontal' ? d : 0, op.axis === 'vertical' ? d : 0); cur += el[k[1]] + gap; }
          results.push({ op: op.op, ok: true, affected: op.ids });
          break;
        }
        case 'set_background': {
          const ab = artboardOf(doc, op.artboard_id);
          ab.background = op.fill;
          results.push({ op: op.op, ok: true, affected: [ab.id] });
          break;
        }
        case 'resize_artboard': {
          const ab = artboardOf(doc, op.artboard_id);
          resizeArtboard(ab, op.width, op.height, op.mode ?? 'scale');
          results.push({ op: op.op, ok: true, affected: [ab.id] });
          break;
        }
        default:
          throw invalid(`Unknown op "${(op as { op: string }).op}".`, 'Valid ops: add_element, update_element, remove_element, transform_element, reorder_element, duplicate_element, group_elements, ungroup_element, align_elements, distribute_elements, set_background, resize_artboard.');
      }
    } catch (e) {
      if (e instanceof AdiError) throw new AdiError(e.code, `Operation #${i + 1} (${op.op}) failed: ${e.message}`, { hint: e.hint, details: { index: i, op } });
      throw e;
    }
  });
  doc.artboards.forEach((a) => refreshGroups(a.elements));
  doc.meta.edited = true;
  return { doc, results };
}

/** Resize an artboard. `scale` fits content proportionally and stretches full-bleed layers; `crop` only changes the frame. */
export function resizeArtboard(ab: Artboard, width: number, height: number, mode: 'scale' | 'crop' = 'scale') {
  if (!(width > 0 && height > 0) || width > 10000 || height > 10000) throw invalid('Artboard size must be between 1 and 10000 px per side.');
  if (mode === 'scale') {
    const s = Math.min(width / ab.width, height / ab.height);
    const ow = ab.width, oh = ab.height;
    const ex = width - ow * s, ey = height - oh * s; // room left over on each axis when the aspect ratio changes
    const isFullBleed = (el: DesignElement) => el.role === 'background' || (el.x <= 1 && el.y <= 1 && el.width >= ow - 2 && el.height >= oh - 2);
    const isDeco = (el: DesignElement) => el.role === 'decoration';
    const cy = (el: DesignElement) => (el.y + el.height / 2) / oh;
    // Instead of floating the old layout in the middle of the new canvas, keep what was pinned to an
    // edge pinned to that edge: header items stay at the top, the main block keeps its bottom anchor.
    const content = ab.elements.filter((el) => !isFullBleed(el) && !isDeco(el));
    const header = new Set(content.filter((el) => cy(el) < 0.3 && el.height < oh * 0.25));
    const body = content.filter((el) => !header.has(el));
    const bodyTop = Math.min(...body.map((el) => el.y)), bodyBottom = Math.max(...body.map((el) => el.y + el.height));
    const bodyAnchor = body.length && (bodyTop + bodyBottom) / 2 / oh > 0.55 && (oh - bodyBottom) / oh < 0.15 ? 1 : 0.5;
    const anchorX = (el: DesignElement) => {
      if (el.type === 'text') return el.align === 'center' ? 0.5 : el.align === 'right' ? 1 : 0;
      const left = el.x, right = ow - (el.x + el.width);
      return Math.abs(left - right) < ow * 0.02 ? 0.5 : left < right ? 0 : 1;
    };
    for (const el of ab.elements) {
      if (isFullBleed(el)) { scaleElement(el, width / ow, height / oh, 0, 0); continue; }
      const fx = isDeco(el) ? (el.x + el.width / 2) / ow : anchorX(el);
      const fy = isDeco(el) ? cy(el) : header.has(el) ? 0 : bodyAnchor;
      scaleElement(el, s, s, 0, 0);
      translate(el, ex * fx, ey * fy);
    }
  }
  ab.width = Math.round(width); ab.height = Math.round(height);
}

/** Compact outline of a document for agents: ids, roles, boxes and the key editable props. */
export function describeGraphic(doc: GraphicDoc) {
  const item = (el: DesignElement): Record<string, unknown> => ({
    id: el.id, type: el.type, ...(el.role ? { role: el.role } : {}), ...(el.name ? { name: el.name } : {}),
    box: [Math.round(el.x), Math.round(el.y), Math.round(el.width), Math.round(el.height)],
    ...(el.type === 'text' ? { text: el.text.length > 80 ? `${el.text.slice(0, 77)}…` : el.text, font: `${el.fontFamily} ${el.fontWeight ?? 400} ${el.fontSize}px`, fill: el.fill } : {}),
    ...(el.type === 'rect' || el.type === 'ellipse' || el.type === 'path' ? { fill: el.fill } : {}),
    ...(el.type === 'icon' ? { icon: el.icon } : {}), ...(el.type === 'image' ? { src: el.src.slice(0, 40) } : {}),
    ...(el.type === 'group' ? { children: el.children.map(item) } : {}),
  });
  return doc.artboards.map((a) => ({ id: a.id, name: a.name, size: [a.width, a.height], background: a.background, layers: a.elements.map(item) }));
}
