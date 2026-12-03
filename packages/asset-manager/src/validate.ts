import dns from 'node:dns/promises';
import net from 'node:net';
import sharp from 'sharp';
import { AdiError } from '@adi/shared';

export const MAX_UPLOAD_BYTES = Number(process.env.ADI_MAX_UPLOAD_BYTES ?? 15 * 1024 * 1024);
export const ALLOWED_MIME = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml'] as const;
export type AllowedMime = (typeof ALLOWED_MIME)[number];

/** Identify a file from its bytes. The declared MIME type and extension are never trusted. */
export function sniffMime(buf: Buffer): AllowedMime | null {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 12 && buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  if (buf.length >= 6 && /^GIF8[79]a$/.test(buf.subarray(0, 6).toString('latin1'))) return 'image/gif';
  const head = buf.subarray(0, 2048).toString('utf8').replace(/^\uFEFF/, '').trimStart();
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(head)) return 'image/svg+xml';
  return null;
}

/** Remove everything from an SVG that could execute code or reach the network. */
export function sanitizeSvg(svg: string): string {
  return svg
    .replace(/<\?xml-stylesheet[\s\S]*?\?>/gi, '')
    .replace(/<!DOCTYPE[\s\S]*?(\[[\s\S]*?\])?>/gi, '')
    .replace(/<!ENTITY[\s\S]*?>/gi, '')
    .replace(/<(script|foreignObject|iframe|object|embed|audio|video|animate|set|animateTransform|animateMotion|handler|listener)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<(script|foreignObject|iframe|object|embed|audio|video|animate|set|animateTransform|animateMotion|handler|listener)\b[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(?:xlink:)?href\s*=\s*("(?!#|data:image\/(?:png|jpe?g|webp|gif);)[^"]*"|'(?!#|data:image\/(?:png|jpe?g|webp|gif);)[^']*')/gi, '')
    .replace(/(javascript|vbscript)\s*:/gi, '')
    .replace(/url\(\s*(['"]?)(?!#)[^)]*\)/gi, 'none')
    .replace(/@import[^;]*;/gi, '');
}

export interface ValidatedFile { data: Buffer; mime: AllowedMime; ext: string; width?: number; height?: number }
const EXT: Record<AllowedMime, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg' };

export async function validateUpload(input: Buffer, maxBytes = MAX_UPLOAD_BYTES): Promise<ValidatedFile> {
  if (!input.length) throw new AdiError('invalid_input', 'The uploaded file is empty.');
  if (input.length > maxBytes) throw new AdiError('payload_too_large', `File is ${(input.length / 1048576).toFixed(1)} MB; the limit is ${(maxBytes / 1048576).toFixed(0)} MB.`, { hint: 'Compress or downscale the image first.' });
  const mime = sniffMime(input);
  if (!mime) throw new AdiError('unsupported', 'Unsupported file type. The content does not look like a PNG, JPEG, WebP, GIF or SVG.', { hint: 'Convert the file to PNG, JPEG, WebP or SVG.' });
  let data = input;
  if (mime === 'image/svg+xml') data = Buffer.from(sanitizeSvg(input.toString('utf8')), 'utf8');
  let width: number | undefined, height: number | undefined;
  try {
    const m = await sharp(data, { limitInputPixels: 80_000_000 }).metadata();
    width = m.width; height = m.height;
  } catch { throw new AdiError('invalid_input', 'The image could not be decoded (corrupt file, or larger than 80 megapixels).'); }
  return { data, mime, ext: EXT[mime], width, height };
}

function isPrivate(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  // IPv4-mapped IPv6, in dotted (::ffff:127.0.0.1) or hex (::ffff:7f00:1) form: judge the embedded IPv4 address.
  const mapped = /^::ffff:(?:(\d+\.\d+\.\d+\.\d+)|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/.exec(v);
  if (mapped) {
    if (mapped[1]) return isPrivate(mapped[1]);
    const hi = parseInt(mapped[2], 16), lo = parseInt(mapped[3], 16);
    return isPrivate(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
  }
  // Loopback, unspecified, unique-local (fc00::/7), link-local (fe80::/10), NAT64 and other IPv4-embedding prefixes.
  return v === '::1' || v === '::' || /^f[cd]/.test(v) || /^fe[89ab]/.test(v) || v.startsWith('64:ff9b:') || v.startsWith('::ffff:') || v.startsWith('2002:');
}

/** Download a remote image with SSRF protection: public http(s) hosts only, redirects re-checked, size capped. */
export async function fetchRemote(url: string, maxBytes = MAX_UPLOAD_BYTES, allowPrivate = process.env.ADI_ALLOW_PRIVATE_URLS === '1'): Promise<Buffer> {
  let current = url;
  for (let hop = 0; hop < 4; hop++) {
    let u: URL;
    try { u = new URL(current); } catch { throw new AdiError('invalid_input', `"${current.slice(0, 120)}" is not a valid URL.`); }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new AdiError('invalid_input', 'Only http(s) URLs can be imported.', { hint: 'For local files pass `data_base64` or `path` instead.' });
    if (!allowPrivate) {
      const host = u.hostname.replace(/^\[|\]$/g, ''); // URL keeps the brackets around IPv6 literals
      const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(u.hostname, { all: true }).catch(() => { throw new AdiError('invalid_input', `Host "${u.hostname}" could not be resolved.`); });
      if (addrs.some((a) => isPrivate(a.address))) throw new AdiError('forbidden', 'That URL points to a private or loopback address and cannot be fetched.');
    }
    const res = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'ADI-asset-importer/0.1', accept: 'image/*' } });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) { current = new URL(res.headers.get('location')!, u).toString(); continue; }
    if (!res.ok) throw new AdiError('invalid_input', `Fetching the URL failed with HTTP ${res.status}.`);
    const len = Number(res.headers.get('content-length') ?? 0);
    if (len > maxBytes) throw new AdiError('payload_too_large', `Remote file is larger than ${(maxBytes / 1048576).toFixed(0)} MB.`);
    const chunks: Buffer[] = []; let total = 0;
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      total += chunk.length;
      if (total > maxBytes) throw new AdiError('payload_too_large', `Remote file is larger than ${(maxBytes / 1048576).toFixed(0)} MB.`);
      chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }
  throw new AdiError('invalid_input', 'Too many redirects while fetching the URL.');
}
