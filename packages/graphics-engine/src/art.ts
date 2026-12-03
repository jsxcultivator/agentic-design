import { type DesignElement, type GroupElement, type Theme, type Rng, newId, mix, adjust, round, withAlpha, isDark } from '@adi/shared';

export interface Box { x: number; y: number; width: number; height: number }
export type ArtKind = 'bauhaus' | 'mesh' | 'landscape' | 'orbits' | 'waves' | 'blobs' | 'rays' | 'stack';
export const ART_KINDS: ArtKind[] = ['bauhaus', 'mesh', 'landscape', 'orbits', 'waves', 'blobs', 'rays', 'stack'];

const id = () => newId('el');
const deco = { role: 'decoration' as const };

/** Smooth closed blob through points placed around an ellipse (Catmull-Rom -> cubic Bezier). */
function blobPath(cx: number, cy: number, rx: number, ry: number, r: Rng, n = 7, wobble = 0.28): string {
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, k = 1 + r.range(-wobble, wobble);
    return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
  });
  let d = `M${round(pts[0][0])},${round(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    d += `C${round(p1[0] + (p2[0] - p0[0]) / 6)},${round(p1[1] + (p2[1] - p0[1]) / 6)} ${round(p2[0] - (p3[0] - p1[0]) / 6)},${round(p2[1] - (p3[1] - p1[1]) / 6)} ${round(p2[0])},${round(p2[1])}`;
  }
  return `${d}Z`;
}

function ridge(w: number, h: number, base: number, amp: number, r: Rng, segs = 5): string {
  let d = `M0,${round(base + r.range(-amp, amp))}`;
  const step = w / segs;
  for (let i = 1; i <= segs; i++) {
    const x = i * step, y = base + r.range(-amp, amp);
    d += ` S${round(x - step / 2)},${round(y + r.range(-amp, amp) * 0.6)} ${round(x)},${round(y)}`;
  }
  return `${d} L${w},${h} L0,${h} Z`;
}

export function artPalette(t: Theme): string[] {
  const c = t.colors;
  return [c.brand, c.accent, c.ink, c.surface2, mix(c.brand, c.bg, 0.55), mix(c.accent, c.bg, 0.4)];
}

/**
 * Procedural illustration: returns a clipped group of editable vector elements filling `box`.
 * This is the always-available native art source; AI image providers are optional extras.
 */
export function generateArt(kind: ArtKind, box: Box, t: Theme, r: Rng, opts: { radius?: number; background?: string } = {}): GroupElement {
  const { x, y, width: w, height: h } = box;
  const c = t.colors;
  const els: DesignElement[] = [];
  const rect = (fill: unknown, bx = x, by = y, bw = w, bh = h): DesignElement => ({ id: id(), type: 'rect', x: bx, y: by, width: bw, height: bh, fill: fill as string, ...deco });
  const path = (d: string, fill: unknown, extra: Record<string, unknown> = {}): DesignElement => ({ id: id(), type: 'path', x, y, width: w, height: h, viewBox: [w, h], d, fill: fill as string, ...deco, ...extra } as DesignElement);
  const circle = (cx: number, cy: number, rad: number, fill: unknown, extra: Record<string, unknown> = {}): DesignElement => ({ id: id(), type: 'ellipse', x: x + cx - rad, y: y + cy - rad, width: rad * 2, height: rad * 2, fill: fill as string, ...deco, ...extra } as DesignElement);
  const min = Math.min(w, h);

  switch (kind) {
    case 'bauhaus': {
      const cols = Math.max(2, Math.round(w / (min / (min > 500 ? 3 : 2))));
      const size = w / cols, rows = Math.max(1, Math.round(h / size)), sh = h / rows;
      const pal = [c.brand, c.accent, c.ink, c.bg, c.surface2];
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const bg = r.pick(pal);
        const fg = r.pick(pal.filter((p) => p !== bg));
        const tx = x + i * size, ty = y + j * sh;
        els.push(rect(bg, tx, ty, size + 0.5, sh + 0.5));
        const s = Math.min(size, sh);
        const kindT = r.int(0, 6);
        const tile = (d: string) => els.push({ id: id(), type: 'path', x: tx, y: ty, width: size, height: sh, viewBox: [100, 100], d, fill: fg, ...deco });
        if (kindT === 0) tile(['M0,0H100A100,100 0 0 1 0,100Z', 'M100,0V100A100,100 0 0 1 0,0Z', 'M100,100H0A100,100 0 0 1 100,0Z', 'M0,100V0A100,100 0 0 1 100,100Z'][r.int(0, 3)]);
        else if (kindT === 1) els.push({ id: id(), type: 'ellipse', x: tx + (size - s * 0.72) / 2, y: ty + (sh - s * 0.72) / 2, width: s * 0.72, height: s * 0.72, fill: fg, ...deco });
        else if (kindT === 2) tile(['M0,0H100A50,50 0 0 1 0,0Z M0,50A50,50 0 0 1 100,50Z', 'M0,100A50,50 0 0 1 100,100Z', 'M0,0A50,50 0 0 0 100,0Z', 'M0,0A50,50 0 0 1 0,100Z'][r.int(1, 3)]);
        else if (kindT === 3) tile(['M0,0L100,100H0Z', 'M0,0H100L0,100Z', 'M100,0V100H0Z'][r.int(0, 2)]);
        else if (kindT === 4) for (let k = 0; k < 4; k++) els.push({ id: id(), type: 'rect', x: tx, y: ty + (k * 2 + 0.5) * (sh / 8), width: size, height: sh / 8, fill: fg, ...deco });
        else if (kindT === 5) tile('M50,0A50,50 0 0 1 50,100A50,50 0 0 1 50,0ZM50,25A25,25 0 0 0 50,75A25,25 0 0 0 50,25Z');
        // kindT 6: plain tile
        if (kindT === 5) (els[els.length - 1] as { fillRule?: string }).fillRule = 'evenodd';
      }
      break;
    }
    case 'mesh': {
      const base = opts.background ?? (t.dark ? c.bg : mix(c.brand, c.ink, 0.55));
      els.push(rect(base));
      const cols = [c.brand, c.accent, adjust(c.brand, { h: 40, l: 0.08 }), adjust(c.accent, { h: -30 }), mix(c.brand, '#ffffff', 0.3)];
      for (let i = 0; i < 5; i++) {
        const rad = min * r.range(0.3, 0.55);
        els.push(circle(r.range(0.05, 0.95) * w, r.range(0.05, 0.95) * h, rad, cols[i % cols.length], { blur: round(min * 0.11), opacity: r.range(0.55, 0.9) }));
      }
      els.push({ id: id(), type: 'pattern', pattern: 'grain', x, y, width: w, height: h, color: '#ffffff', scale: 14, opacity: 0.16, blend: 'overlay', ...deco });
      break;
    }
    case 'landscape': {
      const night = t.dark;
      const skyTop = night ? mix(c.bg, c.brand, 0.25) : mix(c.accent, '#ffffff', 0.35), skyBottom = night ? mix(c.brand, c.accent, 0.5) : mix(c.brand, '#ffffff', 0.55);
      els.push(rect({ type: 'linear', angle: 180, stops: [{ offset: 0, color: skyTop }, { offset: 1, color: skyBottom }] } as unknown as string));
      const sx = r.range(0.25, 0.75) * w, sy = h * r.range(0.3, 0.45), sr = min * r.range(0.1, 0.16);
      els.push(circle(sx, sy, sr * 2.2, withAlpha(night ? '#ffffff' : c.accent, 0.18), { blur: round(sr * 0.5) }));
      els.push(circle(sx, sy, sr, night ? mix(c.accent, '#ffffff', 0.6) : c.accent));
      if (night) for (let i = 0; i < 40; i++) els.push(circle(r.range(0, w), r.range(0, h * 0.5), r.range(0.8, 2.4) * (min / 600), withAlpha('#ffffff', r.range(0.3, 0.9))));
      const layers = 4;
      for (let i = 0; i < layers; i++) {
        const k = i / (layers - 1);
        const col = mix(mix(c.brand, skyBottom, 0.6), night ? '#05060a' : mix(c.ink, c.brand, 0.35), k);
        els.push(path(ridge(w, h, h * (0.52 + k * 0.3), h * (0.07 - k * 0.03), r, 4 + i), col));
      }
      break;
    }
    case 'orbits': {
      els.push(rect(opts.background ?? c.surface2));
      const cx = w * r.range(0.35, 0.65), cy = h * r.range(0.4, 0.6);
      const line = withAlpha(c.ink, 0.22), sw = Math.max(1, min / 400);
      els.push(circle(cx, cy, min * 0.5, { type: 'radial', stops: [{ offset: 0, color: withAlpha(c.brand, 0.45) }, { offset: 1, color: withAlpha(c.brand, 0) }], r: 0.5 } as unknown as string));
      const n = 5;
      for (let i = 1; i <= n; i++) {
        const rad = (min * 0.46 * i) / n;
        els.push(circle(cx, cy, rad, 'none', { stroke: line, strokeWidth: sw, ...(i % 2 ? {} : { strokeDash: [sw * 2, sw * 6] }) }));
        const a = r.range(0, Math.PI * 2), pr = min * r.range(0.012, 0.04);
        els.push(circle(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, pr, i % 2 ? c.brand : c.accent));
      }
      els.push(circle(cx, cy, min * 0.075, c.ink));
      els.push(circle(cx - min * 0.02, cy - min * 0.02, min * 0.03, c.accent));
      break;
    }
    case 'waves': {
      els.push(rect(opts.background ?? mix(c.brand, c.bg, 0.85)));
      const n = 7;
      for (let i = 0; i < n; i++) {
        const k = i / (n - 1);
        els.push(path(ridge(w, h, h * (0.18 + k * 0.72), h * 0.05, r, 3), mix(mix(c.accent, c.bg, 0.3), mix(c.brand, c.ink, isDark(c.bg) ? 0.1 : 0.35), k), { opacity: 0.94 }));
      }
      break;
    }
    case 'blobs': {
      els.push(rect(opts.background ?? c.surface2));
      const cols = [c.brand, c.accent, mix(c.brand, c.bg, 0.6), c.ink];
      for (let i = 0; i < 4; i++) {
        const rx = min * r.range(0.22, 0.42);
        els.push(path(blobPath(r.range(0.15, 0.85) * w, r.range(0.15, 0.85) * h, rx, rx * r.range(0.75, 1.2), r), cols[i], { opacity: i === 3 ? 1 : 0.92 }));
      }
      // The ink blob is a small anchor rather than a mass.
      const last = els[els.length - 1] as { d: string };
      last.d = blobPath(r.range(0.25, 0.75) * w, r.range(0.25, 0.75) * h, min * 0.09, min * 0.085, r, 6, 0.18);
      break;
    }
    case 'rays': {
      els.push(rect(opts.background ?? c.brand));
      const cx = w * r.pick([0, 0.5, 1]), cy = h * r.pick([1, 1, 0.5]);
      const n = 18, len = Math.hypot(w, h) * 1.2, alt = mix(c.brand, isDark(c.brand) ? '#ffffff' : '#000000', 0.12);
      let d = '';
      for (let i = 0; i < n; i += 2) {
        const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
        d += `M${round(cx)},${round(cy)}L${round(cx + Math.cos(a0) * len)},${round(cy + Math.sin(a0) * len)}L${round(cx + Math.cos(a1) * len)},${round(cy + Math.sin(a1) * len)}Z`;
      }
      els.push(path(d, alt));
      els.push(circle(cx, cy, min * 0.22, c.accent));
      break;
    }
    case 'stack': {
      els.push(rect(opts.background ?? c.surface2));
      const n = 5, cw = w * 0.5, ch = h * 0.46;
      const cols = [mix(c.brand, c.bg, 0.75), mix(c.brand, c.bg, 0.5), mix(c.brand, c.bg, 0.25), c.brand, c.ink];
      for (let i = 0; i < n; i++) {
        const k = i / (n - 1);
        els.push({ id: id(), type: 'rect', x: x + w * 0.14 + k * w * 0.22, y: y + h * 0.12 + k * h * 0.3, width: cw, height: ch, radius: Math.max(0, t.radius) * (min / 400), fill: cols[i], shadow: { x: 0, y: min * 0.02, blur: min * 0.06, color: withAlpha('#000000', 0.18) }, ...deco });
      }
      els.push(circle(w * 0.78, h * 0.24, min * 0.07, c.accent));
      break;
    }
  }
  return { id: newId('grp'), type: 'group', name: `Art: ${kind}`, role: 'decoration', x, y, width: w, height: h, children: els, clip: { x, y, width: w, height: h, radius: opts.radius ?? 0 } };
}

/** Choose an art style from the wording of a brief. */
export function pickArtKind(text: string, t: Theme, r: Rng): ArtKind {
  const s = text.toLowerCase();
  const has = (...w: string[]) => w.some((k) => s.includes(k));
  if (has('landscape', 'mountain', 'nature', 'sunset', 'sunrise', 'hill', 'travel', 'outdoor', 'horizon', 'desert')) return 'landscape';
  if (has('wave', 'ocean', 'sea', 'flow', 'water', 'fluid')) return 'waves';
  if (has('space', 'orbit', 'planet', 'network', 'system', 'data', 'ai ', 'tech', 'atom', 'science')) return 'orbits';
  if (has('geometric', 'bauhaus', 'mosaic', 'tile', 'pattern', 'shapes', 'modernist')) return 'bauhaus';
  if (has('gradient', 'mesh', 'aurora', 'glow', 'dream', 'soft')) return 'mesh';
  if (has('organic', 'blob', 'playful', 'abstract')) return 'blobs';
  if (has('burst', 'ray', 'retro', 'sun', 'sale', 'energy')) return 'rays';
  if (has('card', 'layer', 'stack', 'product', 'ui', 'app')) return 'stack';
  const byTheme: Record<Theme['decoration'], ArtKind[]> = { minimal: ['stack', 'orbits'], geometric: ['bauhaus', 'rays'], organic: ['blobs', 'mesh', 'waves'], grid: ['orbits', 'bauhaus'], grain: ['rays', 'landscape'] };
  return r.pick(byTheme[t.decoration]);
}
