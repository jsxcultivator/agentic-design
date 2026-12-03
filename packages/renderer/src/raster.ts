import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';
import { type Artboard, AdiError } from '@adi/shared';
import { artboardToSvg, type SvgOptions } from '@adi/graphics-engine';

export const MAX_RENDER_PIXELS = 40_000_000;

export interface RasterOptions {
  /** Output scale multiplier (1 = document pixels). */
  scale?: number;
  /** Constrain the longest side to this many pixels (overrides scale). */
  maxSide?: number;
  format?: 'png' | 'jpeg' | 'webp';
  quality?: number;
  background?: string;
}
export interface RasterResult { data: Buffer; width: number; height: number; mime: string; format: 'png' | 'jpeg' | 'webp' }

/**
 * Rasterise SVG with resvg. No scripts run, no network or system fonts are touched:
 * text is already outlined and images are embedded data URLs, so output is deterministic.
 */
export async function rasterizeSvg(svg: string, size: { width: number; height: number }, o: RasterOptions = {}): Promise<RasterResult> {
  let scale = o.scale ?? 1;
  if (o.maxSide) scale = Math.min(scale, o.maxSide / Math.max(size.width, size.height));
  const width = Math.max(1, Math.round(size.width * scale)), height = Math.max(1, Math.round(size.height * scale));
  if (width * height > MAX_RENDER_PIXELS) throw new AdiError('payload_too_large', `Render of ${width}x${height}px exceeds the ${MAX_RENDER_PIXELS / 1e6} megapixel limit.`, { hint: 'Lower `scale` or resize the design.' });
  let png: Buffer;
  try {
    const r = new Resvg(svg, { fitTo: { mode: 'width', value: width }, font: { loadSystemFonts: false }, background: o.format === 'jpeg' ? (o.background ?? '#ffffff') : o.background, logLevel: 'off' });
    png = Buffer.from(r.render().asPng());
  } catch (e) {
    throw new AdiError('render_failed', `SVG rasterisation failed: ${(e as Error).message}`, { hint: 'Run inspect_design to look for malformed elements (e.g. invalid path data).' });
  }
  const format = o.format ?? 'png';
  if (format === 'png') return { data: png, width, height, mime: 'image/png', format };
  const img = sharp(png);
  const data = format === 'jpeg' ? await img.jpeg({ quality: o.quality ?? 90, mozjpeg: true }).toBuffer() : await img.webp({ quality: o.quality ?? 90 }).toBuffer();
  return { data, width, height, mime: `image/${format}`, format };
}

export async function renderArtboard(ab: Artboard, o: RasterOptions & SvgOptions = {}): Promise<RasterResult> {
  const svg = artboardToSvg(ab, { resolveImage: o.resolveImage, omit: o.omit, text: 'outlines' });
  return rasterizeSvg(svg, ab, o);
}
