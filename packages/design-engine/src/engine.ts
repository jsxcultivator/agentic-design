import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import sharp from 'sharp';
import {
  type Asset, type Design, type DesignDoc, type GraphicContent, type GraphicDoc, type Task, type Theme, type UIDoc, type Viewport,
  AdiError, VIEWPORTS, slugify, titleCase,
} from '@adi/shared';
import { resolveTheme, type ThemeOverrides } from '@adi/design-system';
import { flatten, listFonts, resolveFamily, type GraphicBrief } from '@adi/graphics-engine';
import { renderBoardHtml, renderScreenHtml, findScreen, type UiBrief } from '@adi/ui-engine';
import { browserAvailable, closeBrowser, renderArtboard, screenshotHtml } from '@adi/renderer';
import { GRAPHIC_FORMATS, UI_FORMATS } from '@adi/export-engine';
import { analyzeImage, createStorage, fetchRemote, validateUpload, type ImageAnalysis, type StorageDriver } from '@adi/asset-manager';
import { createDb, type Db } from './db.ts';
import { Store } from './store.ts';
import { ProviderRegistry, parseJsonLoose } from './providers.ts';

export interface EngineConfig {
  dataDir?: string;
  databaseUrl?: string;
  memoryDb?: boolean;
  /** Public origin of the REST API (e.g. https://design.example.com). Enables signed download URLs. */
  publicBaseUrl?: string;
  secret?: string;
  /** Allow tools to read local file paths (only sensible for a local stdio MCP server). */
  allowLocalPaths?: boolean;
  env?: NodeJS.ProcessEnv;
  storage?: StorageDriver;
  /** Upload size limit in bytes. Default: ADI_MAX_UPLOAD_BYTES or 15 MB. */
  maxUploadBytes?: number;
}
export interface Ctx { projectId: string; apiKeyId?: string; requestId?: string; signal?: AbortSignal; progress?: (fraction: number, message?: string) => void }
export interface ToolImage { data: Buffer; mime: string; label?: string }
export interface ToolOutput { data: Record<string, unknown>; images?: ToolImage[]; designId?: string }

export const DEFAULT_PROJECT_ID = 'prj_default';

export class Engine {
  readonly events = new EventEmitter();
  readonly providers: ProviderRegistry;
  private constructor(readonly store: Store, readonly storage: StorageDriver, readonly config: Required<Pick<EngineConfig, 'dataDir' | 'secret'>> & EngineConfig, readonly db: Db) {
    this.providers = new ProviderRegistry(store, config.secret, config.env ?? process.env);
    this.events.setMaxListeners(200);
  }

  static async create(cfg: EngineConfig = {}): Promise<Engine> {
    const env = cfg.env ?? process.env;
    const dataDir = path.resolve(cfg.dataDir ?? env.ADI_DATA_DIR ?? '.adi-data');
    const databaseUrl = cfg.databaseUrl ?? env.DATABASE_URL;
    if (!cfg.memoryDb || !cfg.storage) fs.mkdirSync(dataDir, { recursive: true });
    let secret = cfg.secret ?? env.ADI_SECRET;
    if (!secret) {
      // Local/dev convenience: persist a generated secret next to the data. Production must set ADI_SECRET.
      const f = path.join(dataDir, 'secret');
      if (cfg.memoryDb) secret = crypto.randomBytes(32).toString('hex');
      else if (fs.existsSync(f)) secret = fs.readFileSync(f, 'utf8').trim();
      else { secret = crypto.randomBytes(32).toString('hex'); fs.writeFileSync(f, secret, { mode: 0o600 }); }
    }
    const db = await createDb({ url: databaseUrl, dataDir, memory: cfg.memoryDb });
    const store = new Store(db);
    await store.failOrphanTasks();
    const engine = new Engine(store, cfg.storage ?? createStorage(env, dataDir), { ...cfg, dataDir, secret, publicBaseUrl: (cfg.publicBaseUrl ?? env.ADI_PUBLIC_URL)?.replace(/\/$/, '') }, db);
    if (!(await store.listProjects()).some((p) => p.id === DEFAULT_PROJECT_ID)) await store.createProject('Default project', 'Created automatically on first start.', DEFAULT_PROJECT_ID);
    return engine;
  }

  /** Ensure an admin API key exists. Returns the plaintext key only when it was just created. */
  async bootstrapAdminKey(): Promise<string | null> {
    const env = this.config.env ?? process.env;
    if (env.ADI_ADMIN_KEY) {
      if (!(await this.store.findApiKey(env.ADI_ADMIN_KEY))) await this.store.createApiKey({ projectId: null, name: 'Admin (from ADI_ADMIN_KEY)', role: 'admin', secret: env.ADI_ADMIN_KEY });
      return null;
    }
    if ((await this.store.countApiKeys()) > 0) return null;
    const { key } = await this.store.createApiKey({ projectId: null, name: 'Admin (generated on first start)', role: 'admin' });
    try { fs.writeFileSync(path.join(this.config.dataDir, 'admin-key.txt'), `${key}\n`, { mode: 0o600 }); } catch { /* read-only FS: the key is still printed once */ }
    return key;
  }

  async close() { await closeBrowser(); await this.db.close().catch(() => undefined); }

  // ------------------------------------------------------------------ files & assets
  /** HMAC-signed, expiring download link so previews and exports can be fetched without sending the API key. */
  signFile(key: string, ttlSeconds = 7 * 86400): string | undefined {
    if (!this.config.publicBaseUrl) return undefined;
    const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
    const sig = crypto.createHmac('sha256', this.config.secret).update(`${key}:${exp}`).digest('base64url');
    return `${this.config.publicBaseUrl}/v1/files/${key}?exp=${exp}&sig=${sig}`;
  }
  verifyFile(key: string, exp: string | undefined, sig: string | undefined): boolean {
    if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
    const want = crypto.createHmac('sha256', this.config.secret).update(`${key}:${exp}`).digest('base64url');
    return sig.length === want.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want));
  }
  locate(asset: Pick<Asset, 'storageKey'>): { url?: string; path?: string } {
    return { ...(this.signFile(asset.storageKey) ? { url: this.signFile(asset.storageKey) } : {}), ...(this.storage.localPath ? { path: this.storage.localPath(asset.storageKey) } : {}) };
  }
  assetView(a: Asset) { return { asset_id: a.id, name: a.name, kind: a.kind, mime: a.mime, size_bytes: a.size, ...(a.width ? { width: a.width, height: a.height } : {}), tags: a.tags, created_at: a.createdAt, ...this.locate(a) }; }

  async saveFile(ctx: Ctx, f: { data: Buffer; mime: string; name: string; kind: Asset['kind']; source: Asset['source']; ext: string; width?: number; height?: number; tags?: string[]; folder?: string; meta?: unknown }): Promise<Asset> {
    const id = `ast_${crypto.randomBytes(8).toString('hex')}`;
    const key = `p/${ctx.projectId}/${f.folder ?? `${f.kind}s`}/${id}-${slugify(f.name).slice(0, 40)}.${f.ext}`;
    await this.storage.put(key, f.data, f.mime);
    return this.store.createAsset({ id, projectId: ctx.projectId, name: f.name, kind: f.kind, mime: f.mime, size: f.data.length, width: f.width, height: f.height, tags: f.tags ?? [], storageKey: key, source: f.source, meta: f.meta });
  }

  /** Validate and store an image supplied as a URL, base64 string or (local mode) file path. */
  async importImage(ctx: Ctx, src: { url?: string; data_base64?: string; path?: string; name?: string; tags?: string[] }, source: Asset['source'] = 'import'): Promise<Asset> {
    let raw: Buffer, name = src.name;
    if (src.data_base64) raw = Buffer.from(src.data_base64.replace(/^data:[^;]+;base64,/, ''), 'base64');
    else if (src.url) { raw = await fetchRemote(src.url); name ??= decodeURIComponent(new URL(src.url).pathname.split('/').pop() || 'image').replace(/\.[a-z0-9]+$/i, ''); }
    else if (src.path) {
      if (!this.config.allowLocalPaths) throw new AdiError('forbidden', 'Reading local file paths is disabled on this server.', { hint: 'Send the file as `data_base64` or a public `url` instead.' });
      try { raw = fs.readFileSync(src.path); } catch { throw new AdiError('not_found', `File "${src.path}" could not be read.`); }
      name ??= path.basename(src.path).replace(/\.[a-z0-9]+$/i, '');
    } else throw new AdiError('invalid_input', 'Provide one of `url`, `data_base64` or `path`.');
    const v = await validateUpload(raw, this.config.maxUploadBytes);
    return this.saveFile(ctx, { data: v.data, mime: v.mime, ext: v.ext, name: name ?? 'image', kind: v.mime === 'image/svg+xml' ? 'svg' : 'image', source, width: v.width, height: v.height, tags: src.tags, folder: 'assets' });
  }

  /** Build a synchronous image resolver for a graphic by preloading every referenced asset as a data URL. */
  async imageResolver(ctx: Ctx, doc: GraphicDoc): Promise<(src: string) => string | undefined> {
    const map = new Map<string, string>();
    const ids = new Set(doc.artboards.flatMap((a) => flatten(a.elements)).flatMap((e) => (e.type === 'image' && /^ast_/.test(e.src) ? [e.src] : [])));
    for (const id of ids) {
      try {
        const a = await this.store.getAsset(ctx.projectId, id);
        let buf = await this.storage.get(a.storageKey), mime = a.mime;
        if (mime !== 'image/svg+xml' && Math.max(a.width ?? 0, a.height ?? 0) > 2400) { buf = await sharp(buf).resize(2400, 2400, { fit: 'inside' }).toBuffer(); }
        if (mime === 'image/gif') { buf = await sharp(buf).png().toBuffer(); mime = 'image/png'; }
        map.set(id, `data:${mime};base64,${buf.toString('base64')}`);
      } catch { /* unresolved assets render as a placeholder and are reported by inspection */ }
    }
    return (src) => map.get(src);
  }

  // ------------------------------------------------------------------ themes, copy, references
  async themeFor(ctx: Ctx, o: ThemeOverrides & { style?: string; description?: string; seed?: number; variant?: number; design_system_id?: string; reference_asset_id?: string }, notes: string[]): Promise<Theme | undefined> {
    // Only bundled fonts can be set. Say so instead of silently falling back, so the agent can pick a real one.
    for (const [slot, family] of Object.entries(o.fonts ?? {})) {
      if (typeof family === 'string' && family && resolveFamily(family).toLowerCase() !== family.toLowerCase().replace(/["']/g, '').trim()) notes.push(`Font "${family}" (${slot}) is not bundled, so ${resolveFamily(family)} was used. Bundled families: ${listFonts().map((f) => f.family).join(', ')}.`);
    }
    if (o.design_system_id) return (await this.store.getDesignSystem(ctx.projectId, o.design_system_id)).theme;
    if (o.reference_asset_id) {
      const a = await this.analyzeAsset(ctx, o.reference_asset_id);
      // What the caller states outright (palette, dark) beats what was measured from the picture.
      const explicit = !!o.palette?.length;
      notes.push(`Style reference analysed: ${a.dark ? 'dark' : 'light'} scheme, dominant ${a.background}, accents ${a.accents.join(', ') || 'none'}. ${explicit ? 'Your `palette` was kept; the reference set the light or dark scheme' : 'Its palette and tone inform the theme'}; nothing from the reference is copied.`);
      return resolveTheme({ ...o, dark: o.dark ?? a.dark, palette: explicit ? o.palette : [...a.accents.slice(0, 2), ...(a.accents.length ? [] : [a.foreground])] });
    }
    return undefined;
  }
  async analyzeAsset(ctx: Ctx, assetId: string): Promise<ImageAnalysis> {
    const a = await this.store.getAsset(ctx.projectId, assetId);
    return analyzeImage(await this.storage.get(a.storageKey));
  }

  /** Ask the configured LLM to write copy. Returns null (and adds a note) when no provider is set or it fails. */
  async writeCopy<T>(instruction: string, notes: string[], signal?: AbortSignal): Promise<T | null> {
    const llm = await this.providers.llm().catch(() => null);
    if (!llm) return null;
    try {
      const out = await llm.complete({ system: 'You are a senior brand copywriter. Write specific, concrete, natural copy. No cliches, no exclamation marks, no emojis. Respond with JSON only.', prompt: instruction, json: true, maxTokens: 1500, signal });
      const parsed = parseJsonLoose<T>(out);
      if (parsed) { notes.push(`Copy written by ${llm.id} (${llm.model}).`); return parsed; }
    } catch (e) { notes.push(`The ${llm.id} provider could not write copy (${(e as Error).message.slice(0, 120)}); the built-in copy was used instead.`); }
    return null;
  }
  async graphicCopy(brief: GraphicBrief, notes: string[], signal?: AbortSignal): Promise<GraphicContent | undefined> {
    if (brief.content?.headline || !brief.description) return brief.content;
    const c = await this.writeCopy<GraphicContent>(`Write copy for a ${titleCase(brief.type ?? 'graphic')}.\nBrief: ${brief.description}\nStyle: ${brief.style ?? 'unspecified'}\nReturn JSON with keys: headline (max 7 words), subheadline (max 20 words), cta (max 3 words), eyebrow (max 4 words), brand (only if the brief names one).`, notes, signal);
    return c ? { ...c, ...brief.content } : brief.content;
  }
  async uiCopy(brief: UiBrief, notes: string[], signal?: AbortSignal): Promise<UiBrief['content']> {
    if (brief.content && Object.keys(brief.content).length) return brief.content;
    if (!brief.description || /mobile|dashboard|app/.test(brief.type ?? '')) return brief.content;
    const c = await this.writeCopy<Record<string, Record<string, unknown>>>(`Write website copy.\nBrief: ${brief.description}\nStyle: ${brief.style ?? 'unspecified'}\nReturn JSON: {"hero":{"headline":"max 9 words","text":"max 30 words","note":"max 6 words"},"features":{"title":"max 8 words","text":"max 18 words","items":[6 x {"title":"max 4 words","text":"max 22 words"}]},"cta":{"title":"max 9 words","text":"max 16 words"}}`, notes, signal);
    if (!c) return brief.content;
    // Keep the engine's icons: the model only supplies words.
    if (Array.isArray(c.features?.items)) { const icons = ['sparkles', 'plug', 'bell', 'users', 'shield-check', 'workflow']; c.features.items = (c.features.items as Record<string, unknown>[]).slice(0, 6).map((it, i) => ({ icon: icons[i], ...it })); }
    return c;
  }
  /** Generate a raster image through the configured provider and store it. Null when unavailable. */
  async generateImage(ctx: Ctx, prompt: string, size: { width: number; height: number }, notes: string[]): Promise<Asset | null> {
    const p = await this.providers.image().catch(() => null);
    if (!p) { notes.push('No image generation provider is configured, so native procedural art was used. Configure one in Settings > Providers (or OPENAI_API_KEY / GEMINI_API_KEY) for generated imagery.'); return null; }
    try {
      const img = await p.generate({ prompt, ...size, signal: ctx.signal });
      const v = await validateUpload(img.data);
      notes.push(`Image generated by ${p.id} (${p.model}).`);
      return await this.saveFile(ctx, { data: v.data, mime: v.mime, ext: v.ext, name: `generated ${prompt.slice(0, 40)}`, kind: 'image', source: 'generated', width: v.width, height: v.height, folder: 'assets', tags: ['generated'], meta: { prompt, provider: p.id, model: p.model } });
    } catch (e) { notes.push(`Image generation failed (${(e as Error).message.slice(0, 140)}); native procedural art was used instead.`); return null; }
  }

  // ------------------------------------------------------------------ previews
  /** Render previews, store them as assets, and return downscaled copies for the agent to look at. */
  async preview(ctx: Ctx, design: Design, o: { artboardId?: string; screenId?: string; maxImages?: number } = {}): Promise<{ previews: Record<string, unknown>[]; images: ToolImage[]; notes: string[] }> {
    const notes: string[] = [], previews: Record<string, unknown>[] = [], images: ToolImage[] = [];
    const folder = `renders/${design.id}`;
    if (design.doc.kind === 'graphic') {
      const doc = design.doc;
      const resolve = await this.imageResolver(ctx, doc);
      const boards = o.artboardId ? doc.artboards.filter((a) => a.id === o.artboardId) : doc.artboards;
      for (const ab of boards.slice(0, o.maxImages ?? 4)) {
        ctx.signal?.throwIfAborted();
        const full = await renderArtboard(ab, { resolveImage: resolve, maxSide: 1600 });
        const asset = await this.saveFile(ctx, { data: full.data, mime: full.mime, ext: 'png', name: `${design.name} ${ab.name} v${design.version}`, kind: 'render', source: 'render', width: full.width, height: full.height, folder });
        previews.push({ ...this.assetView(asset), artboard_id: ab.id, name: ab.name });
        const small = full.width > 1024 || full.height > 1024 ? await sharp(full.data).resize(1024, 1024, { fit: 'inside' }).png().toBuffer() : full.data;
        images.push({ data: small, mime: 'image/png', label: ab.name });
      }
      return { previews, images, notes };
    }
    const doc = design.doc as UIDoc;
    if (!browserAvailable()) { notes.push('Preview skipped: no Chrome/Chromium found on this host (set ADI_CHROME_PATH). The design document and code exports are still available.'); return { previews, images, notes }; }
    const mobile = doc.screens[0]?.layout === 'mobile';
    try {
      if (mobile && doc.screens.length > 1 && !o.screenId) {
        const b = await renderBoardHtml(doc);
        const shot = await screenshotHtml(b.html, { viewport: { width: b.width, height: b.height } });
        const asset = await this.saveFile(ctx, { data: shot.data, mime: 'image/png', ext: 'png', name: `${design.name} all screens v${design.version}`, kind: 'render', source: 'render', width: shot.width, height: shot.height, folder });
        previews.push({ view: 'all_screens', screens: doc.screens.map((s) => s.name), ...this.assetView(asset) });
        images.push({ data: await sharp(shot.data).resize(1800, 1800, { fit: 'inside' }).jpeg({ quality: 86 }).toBuffer(), mime: 'image/jpeg', label: 'All screens' });
      } else {
        const screen = findScreen(doc, o.screenId);
        const vp: Viewport = mobile ? VIEWPORTS.mobile : VIEWPORTS.desktop;
        const shot = await screenshotHtml(await renderScreenHtml(doc, screen.id), { viewport: vp, fullPage: !mobile });
        const asset = await this.saveFile(ctx, { data: shot.data, mime: 'image/png', ext: 'png', name: `${design.name} ${screen.name} v${design.version}`, kind: 'render', source: 'render', width: shot.width, height: shot.height, folder });
        previews.push({ ...this.assetView(asset), screen_id: screen.id, name: screen.name, viewport: vp.name });
        images.push({ data: await fitForAgent(shot.data, shot.width, shot.height), mime: 'image/jpeg', label: `${screen.name} (${vp.name})` });
      }
    } catch (e) { notes.push(`Preview could not be rendered: ${(e as Error).message}`); }
    return { previews, images, notes };
  }

  /** Standard response for anything that creates or changes a design. */
  async designOutput(ctx: Ctx, design: Design, o: { notes?: string[]; preview?: boolean; extra?: Record<string, unknown>; artboardId?: string; screenId?: string } = {}): Promise<ToolOutput> {
    const notes = [...(o.notes ?? [])];
    const p = o.preview === false ? { previews: [], images: [], notes: [] } : await this.preview(ctx, design, o);
    notes.push(...p.notes);
    return {
      designId: design.id,
      data: {
        design_id: design.id, name: design.name, kind: design.kind, type: design.type, version: design.version,
        ...describeDoc(design.doc),
        previews: p.previews,
        export_formats: design.kind === 'graphic' ? GRAPHIC_FORMATS : UI_FORMATS,
        ...(o.extra ?? {}),
        ...(notes.length ? { notes } : {}),
        next_steps: design.kind === 'graphic'
          ? ['inspect_design to check for layout/contrast problems', 'edit_graphic to change individual elements', 'export_design (png, jpeg, svg, pdf)']
          : ['inspect_design to check responsiveness and accessibility', 'edit_ui_component to change blocks or the theme', 'take_design_screenshot for other viewports', 'export_design format="react" for code'],
      },
      images: p.images,
    };
  }
}

/** Tall page screenshots are shrunk so they stay readable but cheap for a vision model. */
export async function fitForAgent(png: Buffer, width: number, height: number): Promise<Buffer> {
  const maxW = 1100, maxH = 7000;
  const s = Math.min(1, maxW / width, maxH / height);
  return sharp(png).resize(Math.round(width * s), Math.round(height * s)).jpeg({ quality: 84 }).toBuffer();
}

export function describeDoc(doc: DesignDoc): Record<string, unknown> {
  const t = doc.theme;
  const theme = { name: t.name, dark: t.dark, colors: { bg: t.colors.bg, ink: t.colors.ink, brand: t.colors.brand, accent: t.colors.accent }, fonts: { display: t.fonts.display, body: t.fonts.body }, radius: t.radius };
  if (doc.kind === 'graphic') return { theme, layout: doc.meta.recipe, artboards: doc.artboards.map((a) => ({ artboard_id: a.id, name: a.name, width: a.width, height: a.height, elements: flatten(a.elements).length })) };
  return { theme, platform: doc.platform, screens: doc.screens.map((s) => ({ screen_id: s.id, name: s.name, layout: s.layout, blocks: s.blocks.map((b) => ({ block_id: b.id, type: b.type, ...(b.variant ? { variant: b.variant } : {}) })) })) };
}

export type { Task };
