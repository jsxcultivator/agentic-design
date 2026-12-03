import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import sharp from 'sharp';
import { Engine, DEFAULT_PROJECT_ID, type Ctx } from '@adi/design-engine';
import { browserAvailable } from '@adi/renderer';

export const hasBrowser = browserAvailable();

/** Fresh engine on an in-memory database with file storage in a temp directory. */
export async function testEngine(extra: Parameters<typeof Engine.create>[0] = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adi-test-'));
  const engine = await Engine.create({ memoryDb: true, dataDir: dir, secret: 'test-secret', publicBaseUrl: 'http://adi.test', env: {}, ...extra });
  const ctx: Ctx = { projectId: DEFAULT_PROJECT_ID };
  return { engine, ctx, dir, cleanup: async () => { await engine.close(); fs.rmSync(dir, { recursive: true, force: true }); } };
}

export async function imageInfo(buf: Buffer) {
  const m = await sharp(buf).metadata();
  const stats = await sharp(buf).stats();
  // A blank render has (near) zero variation in every channel.
  const variation = Math.max(...stats.channels.map((c) => c.stdev));
  return { format: m.format, width: m.width!, height: m.height!, variation };
}

/** Minimal ZIP reader (central directory) so tests can look inside export bundles. */
export function unzip(buf: Buffer): Record<string, Buffer> {
  const out: Record<string, Buffer> = {};
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error('not a zip');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nlen = buf.readUInt16LE(p + 28), elen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nlen).toString('utf8');
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + csize);
    out[name] = method === 0 ? Buffer.from(data) : inflateRawSync(data);
    p += 46 + nlen + elen + clen;
  }
  return out;
}

export async function solidPng(width: number, height: number, color: string, draw?: { left: number; top: number; width: number; height: number; color: string }) {
  let img = sharp({ create: { width, height, channels: 3, background: color } });
  if (draw) img = img.composite([{ input: await sharp({ create: { width: draw.width, height: draw.height, channels: 3, background: draw.color } }).png().toBuffer(), left: draw.left, top: draw.top }]);
  return img.png().toBuffer();
}
