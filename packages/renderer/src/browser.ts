import fs from 'node:fs';
import puppeteer, { type Browser, type Page } from 'puppeteer-core';
import { AdiError, type Viewport } from '@adi/shared';

const CANDIDATES = [
  process.env.ADI_CHROME_PATH, process.env.PUPPETEER_EXECUTABLE_PATH, process.env.CHROME_BIN,
  'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium',
];
export function findChrome(): string | null {
  for (const c of CANDIDATES) if (c && fs.existsSync(c)) return c;
  return null;
}
export const browserAvailable = () => findChrome() !== null;

let browserP: Promise<Browser> | null = null;
async function getBrowser(): Promise<Browser> {
  if (browserP) {
    const b = await browserP.catch(() => null);
    if (b?.connected) return b;
    browserP = null;
  }
  const executablePath = findChrome();
  if (!executablePath) throw new AdiError('provider_unavailable', 'No Chrome/Chromium executable was found for browser rendering.', { hint: 'Install Chrome or Chromium, or set ADI_CHROME_PATH to its executable. Graphic rendering (PNG/JPEG/SVG) works without a browser.' });
  const root = typeof process.getuid === 'function' && process.getuid() === 0;
  const args = ['--disable-gpu', '--hide-scrollbars', '--mute-audio', '--disable-extensions', '--disable-background-networking', '--disable-sync', '--no-first-run', '--font-render-hinting=none', '--force-color-profile=srgb'];
  // The Chromium sandbox stays on unless explicitly disabled or running as root in a container.
  if (process.env.ADI_CHROME_NO_SANDBOX === '1' || root) args.push('--no-sandbox', '--disable-setuid-sandbox');
  browserP = puppeteer.launch({ executablePath, headless: true, args });
  const b = await browserP;
  b.on('disconnected', () => { browserP = null; });
  return b;
}
export async function closeBrowser() {
  const p = browserP; browserP = null;
  if (p) await p.then((b) => b.close()).catch(() => undefined);
}

// Small semaphore so a burst of requests cannot spawn unbounded tabs.
const MAX = Number(process.env.ADI_RENDER_CONCURRENCY ?? 2);
let active = 0;
const waiters: (() => void)[] = [];
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= MAX) await new Promise<void>((r) => waiters.push(r));
  active++;
  try { return await fn(); } finally { active--; waiters.shift()?.(); }
}

const TIMEOUT = Number(process.env.ADI_RENDER_TIMEOUT_MS ?? 30000);

/**
 * Open untrusted HTML in an isolated page: its own incognito context, page JavaScript disabled,
 * and every network request blocked except data: URLs. Nothing a design contains can call out.
 */
async function withPage<T>(html: string, vp: Viewport, fn: (page: Page) => Promise<T>): Promise<T> {
  return slot(async () => {
    const browser = await getBrowser();
    const ctx = await browser.createBrowserContext();
    try {
      const page = await ctx.newPage();
      page.setDefaultTimeout(TIMEOUT);
      await page.setJavaScriptEnabled(false);
      await page.setRequestInterception(true);
      page.on('request', (req) => { const u = req.url(); if (u.startsWith('data:') || u === 'about:blank') void req.continue(); else void req.abort(); });
      await page.setViewport({ width: Math.round(vp.width), height: Math.round(vp.height), deviceScaleFactor: vp.deviceScaleFactor ?? 1 });
      await page.setContent(html, { waitUntil: 'load', timeout: TIMEOUT });
      await page.evaluate('document.fonts ? document.fonts.ready.then(() => true) : true').catch(() => undefined);
      return await fn(page);
    } catch (e) {
      if (e instanceof AdiError) throw e;
      throw new AdiError('render_failed', `Browser rendering failed: ${(e as Error).message}`, { hint: 'Retry once; if it persists check that Chrome can start on this host (ADI_CHROME_PATH, ADI_CHROME_NO_SANDBOX=1 in containers).' });
    } finally {
      await ctx.close().catch(() => undefined);
    }
  });
}

export interface ShotOptions { viewport: Viewport; fullPage?: boolean; format?: 'png' | 'jpeg' | 'webp'; quality?: number; maxHeight?: number }
export interface Shot { data: Buffer; width: number; height: number; mime: string; viewport: Viewport; pageHeight: number }

export async function screenshotHtml(html: string, o: ShotOptions): Promise<Shot> {
  return withPage(html, o.viewport, async (page) => {
    const pageHeight = Number(await page.evaluate('Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0)'));
    const format = o.format ?? 'png';
    const dpr = o.viewport.deviceScaleFactor ?? 1;
    const height = o.fullPage ? Math.min(pageHeight, o.maxHeight ?? 14000) : o.viewport.height;
    const data = await page.screenshot({ type: format, ...(format === 'png' ? {} : { quality: o.quality ?? 88 }), clip: { x: 0, y: 0, width: o.viewport.width, height }, captureBeyondViewport: true });
    return { data: Buffer.from(data), width: Math.round(o.viewport.width * dpr), height: Math.round(height * dpr), mime: `image/${format}`, viewport: o.viewport, pageHeight };
  });
}

/** Vector PDF of an HTML page sized exactly to width x height CSS pixels. */
export async function pdfFromHtml(html: string, size: { width: number; height: number }): Promise<Buffer> {
  return withPage(html, { width: Math.min(size.width, 4000), height: Math.min(size.height, 4000) }, async (page) => {
    const pdf = await page.pdf({ width: `${size.width}px`, height: `${size.height}px`, printBackground: true, pageRanges: '1', margin: { top: 0, right: 0, bottom: 0, left: 0 } });
    return Buffer.from(pdf);
  });
}

/** Evaluate a read-only measurement script (passed as source text) inside the isolated page. */
export async function evaluateInPage<T>(html: string, viewport: Viewport, script: string): Promise<T> {
  return withPage(html, viewport, async (page) => (await page.evaluate(script)) as T);
}
