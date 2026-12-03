import {
  type Artboard, type DesignElement, type Fill, type TextElement, type PatternElement, type BaseElement,
  escapeXml, parseColor, toHex, round,
} from '@adi/shared';
import { layoutElement, linePath, styleOf } from './text.ts';
import { iconMarkup } from './icons.ts';
import { resolveFamily } from './fonts.ts';

export interface SvgOptions {
  /** Resolve an image `src` (asset id) to an embeddable data: URL. */
  resolveImage?: (src: string) => string | undefined;
  /** `outlines` (default) converts text to paths so output is identical everywhere; `live` keeps editable <text>. */
  text?: 'outlines' | 'live';
  /** Emit data-id / data-role attributes (used by the visual editor). */
  ids?: boolean;
  /** Emit readable `id` attributes; Figma and Illustrator use them as layer names. */
  layerNames?: boolean;
  /** Skip these element ids (used by inspection to sample what is behind an element). */
  omit?: Set<string>;
  /** Output pixel size multiplier (viewBox stays in document units). */
  scale?: number;
}

class Ctx {
  defs: string[] = [];
  n = 0;
  constructor(readonly o: SvgOptions, readonly ab: Artboard) {}
  id(p: string) { return `${p}${++this.n}`; }
}

function colorAttrs(attr: 'fill' | 'stroke' | 'stop-color' | 'flood-color', color: string): string {
  const c = parseColor(color);
  if (!c) return `${attr}="${escapeXml(color)}"`;
  const hex = toHex({ r: c.r, g: c.g, b: c.b });
  const op = attr === 'stop-color' ? 'stop-opacity' : attr === 'flood-color' ? 'flood-opacity' : `${attr}-opacity`;
  return c.a !== undefined && c.a < 1 ? `${attr}="${hex}" ${op}="${round(c.a, 3)}"` : `${attr}="${hex}"`;
}

function paint(ctx: Ctx, attr: 'fill' | 'stroke', fill: Fill | undefined, box?: { x: number; y: number; width: number; height: number }): string {
  if (fill === undefined || fill === null || fill === 'none' || fill === '') return `${attr}="none"`;
  if (typeof fill === 'string') return colorAttrs(attr, fill);
  const id = ctx.id('g');
  const stops = fill.stops.map((s) => `<stop offset="${round(s.offset, 4)}" ${colorAttrs('stop-color', s.color)}${s.opacity !== undefined ? ` stop-opacity="${s.opacity}"` : ''}/>`).join('');
  // userSpaceOnUse keeps gradients stable for text outlines and thin shapes.
  const b = box ?? { x: 0, y: 0, width: ctx.ab.width, height: ctx.ab.height };
  if (fill.type === 'linear') {
    const a = ((fill.angle ?? 180) * Math.PI) / 180;
    const dx = Math.sin(a), dy = -Math.cos(a);
    const half = (Math.abs(dx) * b.width + Math.abs(dy) * b.height) / 2;
    const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    ctx.defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${round(cx - dx * half)}" y1="${round(cy - dy * half)}" x2="${round(cx + dx * half)}" y2="${round(cy + dy * half)}">${stops}</linearGradient>`);
  } else {
    const cx = b.x + (fill.cx ?? 0.5) * b.width, cy = b.y + (fill.cy ?? 0.5) * b.height;
    const r = (fill.r ?? 0.75) * Math.max(b.width, b.height);
    ctx.defs.push(`<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${round(cx)}" cy="${round(cy)}" r="${round(r)}">${stops}</radialGradient>`);
  }
  return `${attr}="url(#${id})"`;
}

function strokeAttrs(ctx: Ctx, el: { stroke?: string; strokeWidth?: number; strokeDash?: number[] }): string {
  if (!el.stroke || !el.strokeWidth) return '';
  return ` ${paint(ctx, 'stroke', el.stroke)} stroke-width="${el.strokeWidth}"${el.strokeDash?.length ? ` stroke-dasharray="${el.strokeDash.join(' ')}"` : ''}`;
}

function roundedRectPath(x: number, y: number, w: number, h: number, r: [number, number, number, number]): string {
  const m = Math.min(w, h) / 2;
  const [tl, tr, br, bl] = r.map((v) => Math.max(0, Math.min(v, m)));
  return `M${x + tl},${y}H${x + w - tr}A${tr},${tr} 0 0 1 ${x + w},${y + tr}V${y + h - br}A${br},${br} 0 0 1 ${x + w - br},${y + h}H${x + bl}A${bl},${bl} 0 0 1 ${x},${y + h - bl}V${y + tl}A${tl},${tl} 0 0 1 ${x + tl},${y}Z`;
}

function patternMarkup(ctx: Ctx, el: PatternElement): string {
  const s = Math.max(2, el.scale ?? 24), w = el.weight ?? Math.max(1, s / 12);
  const col = el.color ?? '#000000';
  const clipId = ctx.id('c');
  const r = el.radius ?? 0;
  ctx.defs.push(`<clipPath id="${clipId}"><rect x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}" rx="${r}"/></clipPath>`);
  const wrap = (inner: string) => `<g clip-path="url(#${clipId})">${inner}</g>`;
  const box = `x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}"`;
  if (el.pattern === 'grain') {
    const f = ctx.id('f');
    ctx.defs.push(`<filter id="${f}" filterUnits="userSpaceOnUse" ${box}><feTurbulence type="fractalNoise" baseFrequency="${round(0.9 / Math.max(0.4, s / 24), 3)}" numOctaves="2" seed="7" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${round(1.4, 2)} -0.35"/><feComposite in2="SourceGraphic" operator="in"/></filter>`);
    const c = parseColor(col) ?? { r: 0, g: 0, b: 0 };
    ctx.defs[ctx.defs.length - 1] = ctx.defs[ctx.defs.length - 1].replace('0 0 0 0 0  0 0 0 0 0  0 0 0 0 0', `0 0 0 0 ${round(c.r / 255, 3)}  0 0 0 0 ${round(c.g / 255, 3)}  0 0 0 0 ${round(c.b / 255, 3)}`);
    return wrap(`<rect ${box} fill="#000" filter="url(#${f})"/>`);
  }
  if (el.pattern === 'rings') {
    const cx = el.x + el.width / 2, cy = el.y + el.height / 2, max = Math.hypot(el.width, el.height) / 2;
    let out = '';
    for (let rr = s; rr < max; rr += s) out += `<circle cx="${cx}" cy="${cy}" r="${round(rr)}" fill="none" ${colorAttrs('stroke', col)} stroke-width="${w}"/>`;
    return wrap(out);
  }
  if (el.pattern === 'waves') {
    let out = '';
    const amp = s * 0.35;
    for (let y = el.y - s; y < el.y + el.height + s; y += s) {
      let d = `M${el.x - s},${round(y)}`;
      for (let x = el.x - s; x < el.x + el.width + s; x += s) d += ` q${round(s / 4)},${round(-amp)} ${round(s / 2)},0 t${round(s / 2)},0`;
      out += `<path d="${d}" fill="none" ${colorAttrs('stroke', col)} stroke-width="${w}"/>`;
    }
    return wrap(out);
  }
  const pid = ctx.id('p');
  const stroke = `${colorAttrs('stroke', col)} stroke-width="${w}"`;
  const cell: Record<string, string> = {
    dots: `<circle cx="${s / 2}" cy="${s / 2}" r="${round(Math.max(0.6, w))}" ${colorAttrs('fill', col)}/>`,
    grid: `<path d="M${s} 0H0V${s}" fill="none" ${stroke}/>`,
    lines: `<path d="M0 ${s / 2}H${s}" fill="none" ${stroke}/>`,
    diagonal: `<path d="M${-s / 4} ${s / 4}L${s / 4} ${-s / 4}M0 ${s}L${s} 0M${(3 * s) / 4} ${(5 * s) / 4}L${(5 * s) / 4} ${(3 * s) / 4}" fill="none" ${stroke}/>`,
    cross: `<path d="M${s / 2 - s / 6} ${s / 2}H${s / 2 + s / 6}M${s / 2} ${s / 2 - s / 6}V${s / 2 + s / 6}" fill="none" ${stroke}/>`,
    checker: `<rect width="${s / 2}" height="${s / 2}" ${colorAttrs('fill', col)}/><rect x="${s / 2}" y="${s / 2}" width="${s / 2}" height="${s / 2}" ${colorAttrs('fill', col)}/>`,
  };
  ctx.defs.push(`<pattern id="${pid}" patternUnits="userSpaceOnUse" x="${el.x}" y="${el.y}" width="${s}" height="${s}">${cell[el.pattern] ?? cell.dots}</pattern>`);
  return `<rect ${box} rx="${r}" fill="url(#${pid})"/>`;
}

function textMarkup(ctx: Ctx, el: TextElement): string {
  const l = layoutElement(el);
  const s = { ...styleOf(el), fontSize: l.fontSize };
  const va = el.verticalAlign ?? 'top';
  const top = el.y + (va === 'middle' ? (el.height - l.height) / 2 : va === 'bottom' ? el.height - l.height : 0);
  const box = { x: el.x, y: top, width: el.width || l.width, height: l.height };
  const fill = paint(ctx, 'fill', el.fill ?? '#000000', box);
  const stroke = el.stroke && el.strokeWidth ? ` ${paint(ctx, 'stroke', el.stroke)} stroke-width="${el.strokeWidth}" stroke-linejoin="round"` : '';
  const align = el.align ?? 'left';
  const xFor = (w: number) => (align === 'center' ? el.x + (el.width - w) / 2 : align === 'right' ? el.x + el.width - w : el.x);
  if (ctx.o.text === 'live') {
    const anchor = align === 'center' ? 'middle' : align === 'right' ? 'end' : 'start';
    const ax = align === 'center' ? el.x + el.width / 2 : align === 'right' ? el.x + el.width : el.x;
    const spans = l.lines.map((line, i) => `<tspan x="${round(ax)}" y="${round(top + l.baseline + i * l.lineHeightPx)}">${escapeXml(line)}</tspan>`).join('');
    return `<text font-family="${escapeXml(resolveFamily(el.fontFamily))}" font-size="${l.fontSize}" font-weight="${el.fontWeight ?? 400}"${el.italic ? ' font-style="italic"' : ''}${el.letterSpacing ? ` letter-spacing="${round(el.letterSpacing * l.fontSize, 3)}"` : ''} text-anchor="${anchor}" ${fill}${stroke}>${spans}</text>`;
  }
  let d = '';
  l.lines.forEach((line, i) => { if (line) d += linePath(line, xFor(l.lineWidths[i]), top + l.baseline + i * l.lineHeightPx, s); });
  return d ? `<path d="${d}" ${fill}${stroke}/>` : '';
}

function effects(ctx: Ctx, el: BaseElement): string {
  let attrs = '';
  if (el.shadow || el.blur) {
    const id = ctx.id('f');
    const pad = (el.shadow ? el.shadow.blur * 2.5 + Math.max(Math.abs(el.shadow.x), Math.abs(el.shadow.y)) : 0) + (el.blur ? el.blur * 3 : 0) + 4;
    const region = `filterUnits="userSpaceOnUse" x="${round(el.x - pad)}" y="${round(el.y - pad)}" width="${round(Math.abs(el.width) + pad * 2)}" height="${round(Math.abs(el.height) + pad * 2)}"`;
    let prim = '';
    if (el.blur) prim += `<feGaussianBlur stdDeviation="${el.blur}"/>`;
    if (el.shadow) prim += `<feDropShadow dx="${el.shadow.x}" dy="${el.shadow.y}" stdDeviation="${round(el.shadow.blur / 2, 2)}" ${colorAttrs('flood-color', el.shadow.color)}${el.shadow.opacity !== undefined ? ` flood-opacity="${el.shadow.opacity}"` : ''}/>`;
    ctx.defs.push(`<filter id="${id}" ${region} color-interpolation-filters="sRGB">${prim}</filter>`);
    attrs += ` filter="url(#${id})"`;
  }
  if (el.mask) {
    const gid = ctx.id('g'), mid = ctx.id('m');
    const a = (el.mask.angle * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a);
    ctx.defs.push(`<linearGradient id="${gid}" x1="${round(0.5 - dx / 2, 3)}" y1="${round(0.5 - dy / 2, 3)}" x2="${round(0.5 + dx / 2, 3)}" y2="${round(0.5 + dy / 2, 3)}"><stop offset="${el.mask.from ?? 0}" stop-color="#fff"/><stop offset="${el.mask.to ?? 1}" stop-color="#000"/></linearGradient>`);
    ctx.defs.push(`<mask id="${mid}" maskUnits="userSpaceOnUse" x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}"><rect x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}" fill="url(#${gid})"/></mask>`);
    attrs += ` mask="url(#${mid})"`;
  }
  return attrs;
}

function elementMarkup(ctx: Ctx, el: DesignElement): string {
  if (el.visible === false || ctx.o.omit?.has(el.id)) return '';
  let inner = '';
  const box = { x: el.x, y: el.y, width: el.width, height: el.height };
  switch (el.type) {
    case 'rect': {
      const st = strokeAttrs(ctx, el);
      if (Array.isArray(el.radius)) inner = `<path d="${roundedRectPath(el.x, el.y, el.width, el.height, el.radius)}" ${paint(ctx, 'fill', el.fill, box)}${st}/>`;
      else inner = `<rect x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}"${el.radius ? ` rx="${Math.min(el.radius, Math.min(el.width, el.height) / 2)}"` : ''} ${paint(ctx, 'fill', el.fill, box)}${st}/>`;
      break;
    }
    case 'ellipse':
      inner = `<ellipse cx="${el.x + el.width / 2}" cy="${el.y + el.height / 2}" rx="${el.width / 2}" ry="${el.height / 2}" ${paint(ctx, 'fill', el.fill, box)}${strokeAttrs(ctx, el)}/>`;
      break;
    case 'line':
      inner = `<line x1="${el.x}" y1="${el.y}" x2="${el.x + el.width}" y2="${el.y + el.height}" ${colorAttrs('stroke', el.stroke)} stroke-width="${el.strokeWidth}" stroke-linecap="${el.cap ?? 'butt'}"${el.strokeDash?.length ? ` stroke-dasharray="${el.strokeDash.join(' ')}"` : ''}/>`;
      break;
    case 'path': {
      const [vw, vh] = el.viewBox;
      // Painted in local viewBox space, so gradients use the viewBox as their box.
      const local = { x: 0, y: 0, width: vw, height: vh };
      const sw = el.stroke && el.strokeWidth ? ` ${paint(ctx, 'stroke', el.stroke)} stroke-width="${round(el.strokeWidth / Math.max(0.0001, el.width / vw), 3)}" stroke-linejoin="round" stroke-linecap="round"` : '';
      inner = `<g transform="translate(${el.x} ${el.y}) scale(${round(el.width / vw, 5)} ${round(el.height / vh, 5)})"><path d="${escapeXml(el.d)}" ${paint(ctx, 'fill', el.fill, local)}${el.fillRule ? ` fill-rule="${el.fillRule}"` : ''}${sw}/></g>`;
      break;
    }
    case 'text': inner = textMarkup(ctx, el); break;
    case 'image': {
      const href = ctx.o.resolveImage?.(el.src) ?? (/^(data:|https?:)/.test(el.src) ? el.src : undefined);
      const clip = ctx.id('c');
      const shape = el.clip === 'ellipse'
        ? `<ellipse cx="${el.x + el.width / 2}" cy="${el.y + el.height / 2}" rx="${el.width / 2}" ry="${el.height / 2}"/>`
        : `<rect x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}" rx="${el.radius ?? 0}"/>`;
      ctx.defs.push(`<clipPath id="${clip}">${shape}</clipPath>`);
      const fx = el.focus?.x ?? 0.5, fy = el.focus?.y ?? 0.5;
      const par = el.fit === 'fill' ? 'none' : `x${fx < 0.34 ? 'Min' : fx > 0.66 ? 'Max' : 'Mid'}Y${fy < 0.34 ? 'Min' : fy > 0.66 ? 'Max' : 'Mid'} ${el.fit === 'contain' ? 'meet' : 'slice'}`;
      const body = href
        ? `<image href="${escapeXml(href)}" x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}" preserveAspectRatio="${par}"/>`
        : `<rect x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}" fill="#8a8f98" fill-opacity="0.25"/><path d="M${el.x} ${el.y}L${el.x + el.width} ${el.y + el.height}M${el.x + el.width} ${el.y}L${el.x} ${el.y + el.height}" stroke="#8a8f98" stroke-opacity="0.5" stroke-width="2"/>`;
      const border = el.stroke && el.strokeWidth ? shape.replace('/>', ` fill="none" ${colorAttrs('stroke', el.stroke)} stroke-width="${el.strokeWidth}"/>`) : '';
      inner = `<g clip-path="url(#${clip})">${body}</g>${border}`;
      break;
    }
    case 'icon': {
      const m = iconMarkup(el.icon) ?? iconMarkup('circle-help') ?? '';
      inner = `<svg x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}" viewBox="0 0 24 24" fill="none" ${colorAttrs('stroke', el.color ?? '#000000')} stroke-width="${el.strokeWidth ?? 2}" stroke-linecap="round" stroke-linejoin="round">${m}</svg>`;
      break;
    }
    case 'pattern': inner = patternMarkup(ctx, el); break;
    case 'group': {
      inner = el.children.map((c) => elementMarkup(ctx, c)).join('');
      if (el.clip && inner) {
        const cid = ctx.id('c');
        ctx.defs.push(`<clipPath id="${cid}"><rect x="${el.clip.x}" y="${el.clip.y}" width="${el.clip.width}" height="${el.clip.height}" rx="${el.clip.radius ?? 0}"/></clipPath>`);
        inner = `<g clip-path="url(#${cid})">${inner}</g>`;
      }
      break;
    }
  }
  if (!inner) return '';
  let attrs = '';
  if (ctx.o.ids) attrs += ` data-id="${el.id}" data-type="${el.type}"${el.role ? ` data-role="${el.role}"` : ''}`;
  if (ctx.o.layerNames) attrs += ` id="${escapeXml(`${(el.name ?? el.role ?? el.type).replace(/[^A-Za-z0-9_-]+/g, '-')}_${el.id.slice(-5)}`)}"`;
  if (el.rotation) attrs += ` transform="rotate(${el.rotation} ${round(el.x + el.width / 2)} ${round(el.y + el.height / 2)})"`;
  if (el.opacity !== undefined && el.opacity < 1) attrs += ` opacity="${el.opacity}"`;
  if (el.blend && el.blend !== 'normal') attrs += ` style="mix-blend-mode:${el.blend}"`;
  attrs += effects(ctx, el);
  return `<g${attrs}>${inner}</g>`;
}

/** Serialise an artboard to a standalone SVG document. */
export function artboardToSvg(ab: Artboard, o: SvgOptions = {}): string {
  const ctx = new Ctx(o, ab);
  const bg = `<rect width="${ab.width}" height="${ab.height}" ${paint(ctx, 'fill', ab.background)}${o.ids ? ' data-role="artboard-background"' : ''}/>`;
  const body = ab.elements.map((e) => elementMarkup(ctx, e)).join('\n');
  const sc = o.scale ?? 1;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${round(ab.width * sc)}" height="${round(ab.height * sc)}" viewBox="0 0 ${ab.width} ${ab.height}">\n<defs>${ctx.defs.join('')}</defs>\n${bg}\n${body}\n</svg>`;
}
