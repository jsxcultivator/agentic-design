import crypto from 'node:crypto';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { cors } from 'hono/cors';
import { bodyLimit } from 'hono/body-limit';
import { streamSSE } from 'hono/streaming';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { AdiError, type GraphicDoc, type Task, type UIDoc } from '@adi/shared';
import { artboardToSvg } from '@adi/graphics-engine';
import { renderScreenHtml } from '@adi/ui-engine';
import { DEFAULT_PROJECT_ID, type ApiKey, type Ctx, type Engine, type RateLimiter, createRateLimiter, rateLimited, runTool, toolCatalog, cancelTask } from '@adi/design-engine';
import { createMcpServer } from '@adi/mcp-server';

type Vars = { key: ApiKey; projectId: string; requestId: string };
type Env = { Variables: Vars };
export interface AppOptions { rateLimiter?: RateLimiter; log?: (entry: Record<string, unknown>) => void; corsOrigins?: string[] }

const MAX_BODY = Number(process.env.ADI_MAX_BODY_BYTES ?? 25 * 1024 * 1024);

export function createApp(engine: Engine, opts: AppOptions = {}) {
  const app = new Hono<Env>();
  const limiter = opts.rateLimiter ?? createRateLimiter();
  const log = opts.log ?? ((e) => process.stdout.write(`${JSON.stringify(e)}\n`));
  const origins = opts.corsOrigins ?? (process.env.ADI_CORS_ORIGINS ?? 'http://localhost:3000,http://127.0.0.1:3000').split(',').map((s) => s.trim()).filter(Boolean);

  // ---- request id, structured access log, security headers
  app.use('*', async (c, next) => {
    const id = c.req.header('x-request-id')?.slice(0, 64) || crypto.randomUUID();
    c.set('requestId', id);
    const t = Date.now();
    await next();
    c.header('x-request-id', id);
    c.header('x-content-type-options', 'nosniff');
    c.header('referrer-policy', 'no-referrer');
    if (c.req.path !== '/health') log({ t: new Date().toISOString(), level: c.res.status >= 500 ? 'error' : 'info', request_id: id, method: c.req.method, path: c.req.path, status: c.res.status, ms: Date.now() - t, key: c.get('key')?.id, project: c.get('projectId') });
  });
  app.use('*', cors({ origin: (o) => (origins.includes('*') ? o || '*' : origins.includes(o) ? o : null), allowHeaders: ['authorization', 'content-type', 'x-api-key', 'x-adi-project', 'x-request-id', 'mcp-session-id', 'mcp-protocol-version', 'accept'], exposeHeaders: ['x-request-id', 'x-ratelimit-remaining', 'mcp-session-id'], maxAge: 600 }));
  app.use('*', bodyLimit({ maxSize: MAX_BODY, onError: () => { throw new AdiError('payload_too_large', `Request body exceeds ${(MAX_BODY / 1048576).toFixed(0)} MB.`); } }));

  app.onError((err, c) => {
    const e = err instanceof AdiError ? err : new AdiError('internal', 'Internal server error.', { hint: `Quote request id ${c.get('requestId')} when reporting this.` });
    if (!(err instanceof AdiError)) log({ t: new Date().toISOString(), level: 'error', request_id: c.get('requestId'), error: (err as Error).message, stack: (err as Error).stack?.split('\n').slice(0, 6).join(' | ') });
    return c.json({ ok: false, error: e.toJSON(), request_id: c.get('requestId') }, e.status as 400);
  });
  app.notFound((c) => c.json({ ok: false, error: { code: 'not_found', message: `No route for ${c.req.method} ${c.req.path}.`, hint: 'See GET /v1 for the route list.' }, request_id: c.get('requestId') }, 404));

  // ---- auth: API key -> project. Admin keys may address any project via x-adi-project.
  const auth: MiddlewareHandler<Env> = async (c, next) => {
    const raw = c.req.header('authorization')?.replace(/^Bearer\s+/i, '') ?? c.req.header('x-api-key');
    if (!raw) throw new AdiError('unauthorized', 'Missing API key.', { hint: 'Send "Authorization: Bearer <key>". Create keys in the dashboard (API keys) or with POST /v1/keys.' });
    const key = await engine.store.findApiKey(raw.trim());
    if (!key) throw new AdiError('unauthorized', 'Invalid or revoked API key.');
    const wanted = c.req.header('x-adi-project') ?? c.req.query('project');
    let projectId = key.projectId ?? wanted ?? DEFAULT_PROJECT_ID;
    if (key.role !== 'admin' && wanted && wanted !== key.projectId) throw new AdiError('forbidden', 'This API key cannot access that project.', { hint: 'Project keys are bound to one project. Use an admin key to switch projects.' });
    if (key.role === 'admin' && wanted) projectId = (await engine.store.getProject(wanted)).id;
    c.set('key', key); c.set('projectId', projectId);
    const rl = await limiter.hit(key.id);
    c.header('x-ratelimit-limit', String(rl.limit)); c.header('x-ratelimit-remaining', String(rl.remaining));
    if (!rl.allowed) { c.header('retry-after', String(rl.resetSeconds)); throw rateLimited(rl.resetSeconds); }
    await next();
  };
  const admin: MiddlewareHandler<Env> = async (c, next) => { if (c.get('key').role !== 'admin') throw new AdiError('forbidden', 'This action needs an admin API key.'); await next(); };
  const ctxOf = (c: Context<Env>): Ctx => ({ projectId: c.get('projectId'), apiKeyId: c.get('key').id, requestId: c.get('requestId') });
  const body = async <T = Record<string, unknown>>(c: Context<Env>): Promise<T> => {
    const text = await c.req.text();
    if (!text.trim()) return {} as T; // an empty body means "no arguments"
    let parsed: unknown;
    try { parsed = JSON.parse(text); } catch { throw new AdiError('invalid_input', 'Request body must be valid JSON.'); }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new AdiError('invalid_input', 'Request body must be a JSON object.');
    return parsed as T;
  };
  const ok = (c: Context<Env>, data: Record<string, unknown>, status = 200) => c.json({ ok: true, ...data, request_id: c.get('requestId') }, status as 200);

  // ---- public
  app.get('/health', (c) => c.json({ ok: true, service: 'adi-api', version: '0.1.0' }));
  app.get('/v1', (c) => c.json({
    ok: true, service: 'Agentic Design Infrastructure', version: '0.1.0', docs: 'https://github.com/ (see docs/api.md in the repository)',
    auth: 'Authorization: Bearer <api key>',
    routes: ['GET /v1/tools', 'POST /v1/tools/{name}', 'POST|GET /mcp (MCP Streamable HTTP)', 'GET /v1/designs', 'GET /v1/designs/{id}', 'POST /v1/designs/{id}/ops', 'GET /v1/assets', 'POST /v1/assets', 'GET /v1/tasks', 'GET /v1/tasks/{id}/events (SSE)', 'GET /v1/events (SSE)', 'GET /v1/keys', 'GET /v1/providers', 'GET /v1/usage'],
  }));
  // Signed, expiring file links: previews and exports can be opened without an API key header.
  app.get('/v1/files/*', async (c) => {
    const key = decodeURIComponent(c.req.path.slice('/v1/files/'.length));
    if (!engine.verifyFile(key, c.req.query('exp'), c.req.query('sig'))) throw new AdiError('forbidden', 'This file link is invalid or has expired.', { hint: 'Fetch a fresh URL from the tool that produced it (e.g. render_design or export_design).' });
    const asset = await engine.store.findAssetByKey(key);
    const data = await engine.storage.get(key);
    return fileResponse(data, asset?.mime ?? 'application/octet-stream', key.split('/').pop()!, c.req.query('download') === '1');
  });

  const v1 = new Hono<Env>();
  v1.use('*', auth);
  v1.get('/me', async (c) => ok(c, { key: { id: c.get('key').id, name: c.get('key').name, role: c.get('key').role }, project: await engine.store.getProject(c.get('projectId')) }));

  // ---- tools (the generic agent surface for non-MCP clients)
  v1.get('/tools', (c) => ok(c, { count: toolCatalog().length, tools: toolCatalog() }));
  v1.post('/tools/:name', async (c) => {
    const out = await runTool(engine, c.req.param('name'), await body(c), { ...ctxOf(c), signal: c.req.raw.signal });
    return ok(c, { result: out.data, ...(c.req.query('images') === 'inline' ? { images: (out.images ?? []).map((i) => ({ mime: i.mime, label: i.label, data_base64: i.data.toString('base64') })) } : { image_count: out.images?.length ?? 0 }) });
  });

  // ---- projects & keys
  v1.get('/projects', async (c) => { const all = await engine.store.listProjects(); return ok(c, { projects: c.get('key').role === 'admin' ? all : all.filter((p) => p.id === c.get('projectId')) }); });
  v1.post('/projects', admin, async (c) => { const b = await body<{ name?: string; description?: string }>(c); if (!b.name?.trim()) throw new AdiError('invalid_input', 'Project `name` is required.'); return ok(c, { project: await engine.store.createProject(b.name.trim().slice(0, 80), b.description?.slice(0, 400)) }, 201); });
  v1.delete('/projects/:id', admin, async (c) => { if (c.req.param('id') === DEFAULT_PROJECT_ID) throw new AdiError('invalid_input', 'The default project cannot be deleted.'); await engine.store.getProject(c.req.param('id')); await engine.store.deleteProject(c.req.param('id')); return ok(c, { deleted: true }); });
  v1.get('/keys', async (c) => ok(c, { keys: await engine.store.listApiKeys(c.get('key').role === 'admin' ? undefined : c.get('projectId')) }));
  v1.post('/keys', async (c) => {
    const b = await body<{ name?: string; project_id?: string; role?: string }>(c);
    const isAdmin = c.get('key').role === 'admin';
    const role = b.role === 'admin' ? 'admin' : 'project';
    if (role === 'admin' && !isAdmin) throw new AdiError('forbidden', 'Only an admin key can create admin keys.');
    const projectId = role === 'admin' ? null : isAdmin ? (await engine.store.getProject(b.project_id ?? c.get('projectId'))).id : c.get('projectId');
    const { key, record } = await engine.store.createApiKey({ projectId, name: (b.name ?? 'API key').slice(0, 80), role });
    return ok(c, { key, record, note: 'Store this key now. It is shown only once; only a hash is kept.' }, 201);
  });
  v1.delete('/keys/:id', async (c) => {
    const keys = await engine.store.listApiKeys(c.get('key').role === 'admin' ? undefined : c.get('projectId'));
    if (!keys.some((k) => k.id === c.req.param('id'))) throw new AdiError('not_found', 'API key not found.');
    if (c.req.param('id') === c.get('key').id) throw new AdiError('invalid_input', 'A key cannot revoke itself.', { hint: 'Use a different key to revoke this one.' });
    await engine.store.revokeApiKey(c.req.param('id'));
    return ok(c, { revoked: true });
  });

  // ---- designs (dashboard + editor)
  v1.get('/designs', async (c) => {
    const rows = await engine.store.listDesigns(c.get('projectId'), { kind: c.req.query('kind') || undefined, query: c.req.query('query') || undefined, limit: Number(c.req.query('limit') ?? 60), offset: Number(c.req.query('offset') ?? 0) });
    // Attach the newest stored render of each design as its thumbnail.
    const renders = await engine.store.listAssets(c.get('projectId'), { kinds: ['render'], limit: 200 });
    const thumb = (id: string) => { const a = renders.find((r) => r.storageKey.includes(`/renders/${id}/`)); return a ? { asset_id: a.id, width: a.width, height: a.height, ...engine.locate(a) } : null; };
    return ok(c, { designs: rows.map((d) => ({ ...d, thumbnail: thumb(d.id) })) });
  });
  v1.get('/designs/:id', async (c) => { const d = await engine.store.getDesign(c.get('projectId'), c.req.param('id')); return ok(c, { design: d, versions: await engine.store.listVersions(d.id) }); });
  v1.delete('/designs/:id', async (c) => { await engine.store.deleteDesign(c.get('projectId'), c.req.param('id')); return ok(c, { deleted: true }); });
  /** Editor canvas: SVG with data-id on every element. */
  v1.get('/designs/:id/svg', async (c) => {
    const d = await engine.store.getDesign(c.get('projectId'), c.req.param('id'));
    if (d.doc.kind !== 'graphic') throw new AdiError('invalid_input', 'SVG is available for graphic designs. Use /html for UI designs.');
    const doc = d.doc as GraphicDoc;
    const ab = doc.artboards.find((a) => a.id === c.req.query('artboard')) ?? doc.artboards[0];
    const svg = artboardToSvg(ab, { ids: true, resolveImage: await engine.imageResolver(ctxOf(c), doc) });
    return c.req.query('format') === 'json' ? ok(c, { svg, artboard: { id: ab.id, name: ab.name, width: ab.width, height: ab.height }, version: d.version }) : new Response(svg, { headers: { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'no-store' } });
  });
  /** Preview iframe: the screen as a self-contained HTML document (rendered in a sandboxed iframe by the dashboard). */
  v1.get('/designs/:id/html', async (c) => {
    const d = await engine.store.getDesign(c.get('projectId'), c.req.param('id'));
    if (d.doc.kind !== 'ui') throw new AdiError('invalid_input', 'HTML is available for UI designs. Use /svg for graphics.');
    const html = await renderScreenHtml(d.doc as UIDoc, c.req.query('screen') || undefined, { annotate: true });
    return c.req.query('format') === 'json' ? ok(c, { html, version: d.version }) : new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; sandbox" } });
  });
  /** Fast element/block edits for the visual editor (no preview render). */
  v1.post('/designs/:id/ops', async (c) => {
    const d = await engine.store.getDesign(c.get('projectId'), c.req.param('id'));
    const b = await body<{ operations?: unknown[] }>(c);
    const out = await runTool(engine, d.kind === 'graphic' ? 'edit_graphic' : 'edit_ui_component', { design_id: d.id, operations: b.operations ?? [], render: false }, ctxOf(c));
    return ok(c, { result: out.data, design: await engine.store.getDesign(c.get('projectId'), d.id) });
  });
  for (const action of ['undo', 'redo'] as const) v1.post(`/designs/:id/${action}`, async (c) => {
    await runTool(engine, 'update_design', { design_id: c.req.param('id'), action, render: false }, ctxOf(c));
    return ok(c, { design: await engine.store.getDesign(c.get('projectId'), c.req.param('id')) });
  });
  v1.get('/design-systems', async (c) => ok(c, { design_systems: await engine.store.listDesignSystems(c.get('projectId')) }));

  // ---- assets
  v1.get('/assets', async (c) => {
    const kind = c.req.query('kind');
    const assets = await engine.store.listAssets(c.get('projectId'), { query: c.req.query('query') || undefined, kinds: kind ? kind.split(',') : ['image', 'svg'], limit: Number(c.req.query('limit') ?? 80) });
    return ok(c, { assets: assets.map((a) => engine.assetView(a)) });
  });
  v1.post('/assets', async (c) => {
    const type = c.req.header('content-type') ?? '';
    let input: { url?: string; data_base64?: string; name?: string; tags?: string[] };
    if (type.startsWith('multipart/form-data')) {
      const form = await c.req.parseBody();
      const file = form.file;
      if (!(file instanceof File)) throw new AdiError('invalid_input', 'Multipart uploads need a `file` field.');
      input = { data_base64: Buffer.from(await file.arrayBuffer()).toString('base64'), name: String(form.name ?? file.name).replace(/\.[a-z0-9]+$/i, ''), tags: form.tags ? String(form.tags).split(',').map((t) => t.trim()).filter(Boolean) : undefined };
    } else if (type.startsWith('application/json')) {
      const b = await body<{ url?: string; data_base64?: string; name?: string; tags?: string[]; path?: string }>(c);
      if (b.path) throw new AdiError('forbidden', 'File paths are not accepted over HTTP.', { hint: 'Send `data_base64`, a `url`, or a multipart upload.' });
      input = b;
    } else input = { data_base64: Buffer.from(await c.req.arrayBuffer()).toString('base64'), name: c.req.query('name') ?? 'upload' };
    const asset = await engine.importImage(ctxOf(c), input, input.url ? 'import' : 'upload');
    return ok(c, { asset: engine.assetView(asset) }, 201);
  });
  v1.get('/assets/:id/content', async (c) => { const a = await engine.store.getAsset(c.get('projectId'), c.req.param('id')); return fileResponse(await engine.storage.get(a.storageKey), a.mime, a.storageKey.split('/').pop()!, c.req.query('download') === '1'); });
  v1.delete('/assets/:id', async (c) => { const a = await engine.store.deleteAsset(c.get('projectId'), c.req.param('id')); await engine.storage.delete(a.storageKey).catch(() => undefined); return ok(c, { deleted: true }); });

  // ---- tasks + live updates
  v1.get('/tasks', async (c) => ok(c, { tasks: await engine.store.listTasks(c.get('projectId'), Number(c.req.query('limit') ?? 60)) }));
  v1.get('/tasks/:id', async (c) => ok(c, { task: await engine.store.getTask(c.get('projectId'), c.req.param('id')) }));
  v1.post('/tasks/:id/cancel', async (c) => {
    const t = await engine.store.getTask(c.get('projectId'), c.req.param('id'));
    if (!['queued', 'running'].includes(t.status)) return ok(c, { cancelled: false, status: t.status });
    if (!cancelTask(t.id)) await engine.store.updateTask(t.id, { status: 'cancelled', message: 'Cancelled.' });
    return ok(c, { cancelled: true });
  });
  const sse = (c: Context<Env>, filter: (t: Task) => boolean, first?: Task) => streamSSE(c, async (stream) => {
    const send = (t: Task) => { if (filter(t)) void stream.writeSSE({ event: 'task', data: JSON.stringify({ id: t.id, tool: t.tool, status: t.status, progress: t.progress, message: t.message, design_id: t.designId, error: t.error, updated_at: t.updatedAt }) }).catch(() => undefined); };
    if (first) send(first);
    engine.events.on('task', send);
    const done = new Promise<void>((resolve) => {
      stream.onAbort(resolve);
      if (first) engine.events.on('task', (t: Task) => { if (t.id === first.id && ['succeeded', 'failed', 'cancelled'].includes(t.status)) setTimeout(resolve, 50); });
      if (first && ['succeeded', 'failed', 'cancelled'].includes(first.status)) resolve();
    });
    const ping = setInterval(() => void stream.writeSSE({ event: 'ping', data: '{}' }).catch(() => undefined), 20000);
    await done;
    clearInterval(ping);
    engine.events.off('task', send);
  });
  v1.get('/tasks/:id/events', async (c) => { const t = await engine.store.getTask(c.get('projectId'), c.req.param('id')); return sse(c, (x) => x.id === t.id, t); });
  v1.get('/events', (c) => { const p = c.get('projectId'); return sse(c, (x) => x.projectId === p); });

  // ---- settings
  v1.get('/providers', async (c) => ok(c, { providers: await engine.providers.status() }));
  v1.put('/providers', admin, async (c) => ok(c, { providers: await engine.providers.update(await body(c)) }));
  v1.get('/usage', async (c) => ok(c, { usage: await engine.store.usageSummary(c.get('projectId'), Math.min(365, Number(c.req.query('days') ?? 30))) }));
  app.route('/v1', v1);

  // ---- MCP over Streamable HTTP (stateless: one server per request, bound to the key's project)
  app.all('/mcp', auth, async (c) => {
    if (c.req.method !== 'POST') return c.json({ jsonrpc: '2.0', error: { code: -32000, message: 'This MCP endpoint is stateless: use POST.' }, id: null }, 405);
    const ctx = ctxOf(c);
    const server = createMcpServer(engine, () => ctx);
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    await server.connect(transport);
    const res = await transport.handleRequest(c.req.raw);
    void server.close().catch(() => undefined);
    return res;
  });
  return app;
}

function fileResponse(data: Buffer, mime: string, filename: string, download: boolean): Response {
  // User-supplied SVG/HTML is never served as an active document from the API origin.
  const active = /svg|html|xml/.test(mime);
  return new Response(new Uint8Array(data), { headers: {
    'content-type': mime, 'content-length': String(data.length), 'cache-control': 'private, max-age=3600',
    'content-disposition': `${download || (active && !mime.includes('svg')) ? 'attachment' : 'inline'}; filename="${filename.replace(/[^A-Za-z0-9._-]/g, '_')}"`,
    ...(active ? { 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; sandbox" } : {}),
    'x-content-type-options': 'nosniff',
  } });
}
