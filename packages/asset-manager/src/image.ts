import sharp from 'sharp';
import { AdiError, toHex, toOklch, luminance } from '@adi/shared';

export interface RemoveBgOptions { tolerance?: number; feather?: number }
/**
 * Native background removal: flood-fills from the image border through pixels close to the
 * sampled background colour, then feathers the edge. Works well for product shots, logos and
 * illustrations on plain or softly graded backdrops. Busy photographic backgrounds need an
 * ML matting provider (see docs/providers.md).
 */
export async function removeBackground(input: Buffer, o: RemoveBgOptions = {}): Promise<{ data: Buffer; width: number; height: number; removedRatio: number; background: string }> {
  const img = sharp(input, { limitInputPixels: 80_000_000 }).rotate().ensureAlpha();
  const meta = await img.metadata();
  if (!meta.width || !meta.height) throw new AdiError('invalid_input', 'The image could not be decoded.');
  const maxSide = 2400;
  const resized = Math.max(meta.width, meta.height) > maxSide ? img.resize({ width: meta.width >= meta.height ? maxSide : undefined, height: meta.height > meta.width ? maxSide : undefined }) : img;
  const { data, info } = await resized.raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const tol = (o.tolerance ?? 0.12) * 441.7, soft = tol * 0.55;
  // Background reference = median of the border pixels.
  const rs: number[] = [], gs: number[] = [], bs: number[] = [];
  const stepX = Math.max(1, Math.floor(W / 200)), stepY = Math.max(1, Math.floor(H / 200));
  const take = (x: number, y: number) => { const i = (y * W + x) * 4; if (data[i + 3] > 8) { rs.push(data[i]); gs.push(data[i + 1]); bs.push(data[i + 2]); } };
  for (let x = 0; x < W; x += stepX) { take(x, 0); take(x, H - 1); }
  for (let y = 0; y < H; y += stepY) { take(0, y); take(W - 1, y); }
  if (!rs.length) return { data: await sharp(data, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer(), width: W, height: H, removedRatio: 0, background: '#00000000' };
  const med = (a: number[]) => a.sort((p, q) => p - q)[a.length >> 1];
  const bg = [med(rs), med(gs), med(bs)];
  const dist = (i: number, ref: number[]) => Math.hypot(data[i] - ref[0], data[i + 1] - ref[1], data[i + 2] - ref[2]);
  const state = new Uint8Array(W * H); // 1 = background
  const queue = new Int32Array(W * H);
  let head = 0, tail = 0;
  const visit = (x: number, y: number) => {
    const p = y * W + x;
    if (state[p]) return;
    if (dist(p * 4, bg) <= tol || data[p * 4 + 3] < 8) { state[p] = 1; queue[tail++] = p; }
  };
  for (let x = 0; x < W; x++) { visit(x, 0); visit(x, H - 1); }
  for (let y = 0; y < H; y++) { visit(0, y); visit(W - 1, y); }
  while (head < tail) {
    const p = queue[head++], x = p % W, y = (p - x) / W;
    if (x > 0) visit(x - 1, y); if (x < W - 1) visit(x + 1, y);
    if (y > 0) visit(x, y - 1); if (y < H - 1) visit(x, y + 1);
  }
  let removed = 0;
  for (let p = 0; p < W * H; p++) {
    const i = p * 4;
    if (state[p]) { data[i + 3] = 0; removed++; continue; }
    // Edge pixels next to removed background fade out proportionally to how close they are to it.
    const x = p % W, y = (p - x) / W;
    const edge = (x > 0 && state[p - 1]) || (x < W - 1 && state[p + 1]) || (y > 0 && state[p - W]) || (y < H - 1 && state[p + W]);
    if (edge) { const d = dist(i, bg); if (d < tol + soft) data[i + 3] = Math.round(data[i + 3] * Math.min(1, Math.max(0.15, (d - tol * 0.6) / (soft + tol * 0.4)))); }
  }
  let out = sharp(data, { raw: { width: W, height: H, channels: 4 } });
  if (o.feather && o.feather > 0) {
    const alpha = await sharp(data, { raw: { width: W, height: H, channels: 4 } }).extractChannel(3).blur(Math.max(0.3, o.feather)).toBuffer();
    out = sharp(data, { raw: { width: W, height: H, channels: 4 } }).removeAlpha().joinChannel(alpha, { raw: { width: W, height: H, channels: 1 } });
  }
  return { data: await out.png().toBuffer(), width: W, height: H, removedRatio: removed / (W * H), background: toHex({ r: bg[0], g: bg[1], b: bg[2] }) };
}

export interface PaletteEntry { color: string; share: number }
export interface ImageAnalysis {
  width: number; height: number;
  palette: PaletteEntry[];
  background: string; foreground: string; accents: string[];
  dark: boolean; saturation: number; contrast: number; density: number;
}
/** Dominant colours and coarse visual statistics of an image (used for style-reference analysis). */
export async function analyzeImage(input: Buffer): Promise<ImageAnalysis> {
  const meta = await sharp(input, { limitInputPixels: 80_000_000 }).metadata();
  const { data, info } = await sharp(input).rotate().removeAlpha().resize(96, 96, { fit: 'inside' }).raw().toBuffer({ resolveWithObject: true });
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  const N = info.width * info.height;
  let edges = 0, lumSum = 0;
  const lum = new Float32Array(N);
  for (let p = 0; p < N; p++) {
    const r = data[p * 3], g = data[p * 3 + 1], b = data[p * 3 + 2];
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const e = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    e.n++; e.r += r; e.g += g; e.b += b; buckets.set(key, e);
    lum[p] = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; lumSum += lum[p];
  }
  for (let y = 0; y < info.height - 1; y++) for (let x = 0; x < info.width - 1; x++) { const p = y * info.width + x; if (Math.abs(lum[p] - lum[p + 1]) + Math.abs(lum[p] - lum[p + info.width]) > 0.12) edges++; }
  const sorted = [...buckets.values()].sort((a, b) => b.n - a.n).map((e) => ({ color: toHex({ r: e.r / e.n, g: e.g / e.n, b: e.b / e.n }), share: e.n / N }));
  // Merge perceptually close buckets.
  const palette: PaletteEntry[] = [];
  for (const c of sorted) {
    const o = toOklch(c.color);
    const near = palette.find((p) => { const q = toOklch(p.color); const dh = Math.min(Math.abs(o.h - q.h), 360 - Math.abs(o.h - q.h)); return Math.abs(o.l - q.l) < 0.09 && Math.abs(o.c - q.c) < 0.05 && (Math.min(o.c, q.c) < 0.03 || dh < 28); });
    if (near) near.share += c.share; else if (palette.length < 24) palette.push({ ...c });
  }
  palette.sort((a, b) => b.share - a.share);
  const top = palette.slice(0, 8).map((p) => ({ ...p, share: Math.round(p.share * 1000) / 1000 }));
  const background = top[0].color;
  const bgL = luminance(background);
  const foreground = [...top].sort((a, b) => Math.abs(luminance(b.color) - bgL) - Math.abs(luminance(a.color) - bgL))[0].color;
  const accents = top.filter((p) => toOklch(p.color).c > 0.08 && p.color !== background).sort((a, b) => toOklch(b.color).c * Math.sqrt(b.share) - toOklch(a.color).c * Math.sqrt(a.share)).slice(0, 3).map((p) => p.color);
  const sat = top.reduce((s, p) => s + toOklch(p.color).c * p.share, 0) / Math.max(0.0001, top.reduce((s, p) => s + p.share, 0));
  return {
    width: meta.width ?? info.width, height: meta.height ?? info.height, palette: top, background, foreground, accents,
    dark: lumSum / N < 0.4, saturation: Math.round(sat * 1000) / 1000,
    contrast: Math.round(((Math.max(luminance(foreground), bgL) + 0.05) / (Math.min(luminance(foreground), bgL) + 0.05)) * 10) / 10,
    density: Math.round((edges / N) * 1000) / 1000,
  };
}
