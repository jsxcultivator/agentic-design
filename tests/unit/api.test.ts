/**
 * REST API: authentication, project scoping, rate limiting, uploads, persistence and MCP over HTTP.
 * Requests go through the real Hono app (app.request), the real engine and an in-memory Postgres (PGlite).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MemoryRateLimiter } from '@adi/design-engine';
import { createApp } from '../../apps/api/src/app.ts';
import { imageInfo, solidPng, testEngine } from '../helpers.ts';

let env: Awaited<ReturnType<typeof testEngine>>;
let app: ReturnType<typeof createApp>;
let admin = '';
const logs: Record<string, unknown>[] = [];

type Json = Record<string, any>;
const req = async (method: string, url: string, opts: { key?: string | null; body?: unknown; headers?: Record<string, string>; raw?: BodyInit } = {}) => {
  const headers: Record<string, string> = { ...(opts.key === null ? {} : { authorization: `Bearer ${opts.key ?? admin}` }), ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}), ...opts.headers };
  const body = opts.raw ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined);
  if (typeof body === 'string') headers['content-length'] = String(Buffer.byteLength(body));
  const res = await app.request(url, { method, headers, body });
  return res;
};
const json = async (method: string, url: string, opts: Parameters<typeof req>[2] = {}) => { const res = await req(method, url, opts); return { status: res.status, headers: res.headers, body: (await res.json()) as Json }; };

beforeAll(async () => {
  env = await testEngine();
  admin = (await env.engine.bootstrapAdminKey())!;
  app = createApp(env.engine, { rateLimiter: new MemoryRateLimiter(10_000, 60_000), log: (e) => logs.push(e), corsOrigins: ['http://localhost:3000'] });
});
afterAll(async () => { await env.cleanup(); });

describe('authentication', () => {
  it('serves health without a key and rejects everything else', async () => {
    expect((await json('GET', '/health', { key: null })).body.ok).toBe(true);
    const none = await json('GET', '/v1/designs', { key: null });
    expect(none.status).toBe(401);
    expect(none.body).toMatchObject({ ok: false, error: { code: 'unauthorized', hint: expect.stringContaining('Authorization: Bearer') } });
    expect((await json('GET', '/v1/designs', { key: 'adi_not_a_real_key' })).status).toBe(401);
    expect((await json('POST', '/mcp', { key: null, body: {} })).status).toBe(401);
  });
  it('accepts Bearer and x-api-key and returns a request id', async () => {
    const me = await json('GET', '/v1/me');
    expect(me.body).toMatchObject({ ok: true, key: { role: 'admin' }, project: { id: 'prj_default' } });
    expect(me.headers.get('x-request-id')).toBe(me.body.request_id);
    expect((await json('GET', '/v1/me', { key: null, headers: { 'x-api-key': admin } })).status).toBe(200);
    const traced = await json('GET', '/v1/me', { headers: { 'x-request-id': 'trace-123' } });
    expect(traced.body.request_id).toBe('trace-123');
    expect(logs.at(-1)).toMatchObject({ request_id: 'trace-123', path: '/v1/me', status: 200 });
  });
  it('stores only a hash of each key and shows the plaintext once', async () => {
    const created = await json('POST', '/v1/keys', { body: { name: 'ci' } });
    expect(created.status).toBe(201);
    expect(created.body.key).toMatch(/^adi_/);
    const listed = await json('GET', '/v1/keys');
    expect(JSON.stringify(listed.body)).not.toContain(created.body.key);
    expect(listed.body.keys.find((k: Json) => k.id === created.body.record.id)).toMatchObject({ name: 'ci', role: 'project', prefix: created.body.record.prefix });
    expect(created.body.key.startsWith(created.body.record.prefix)).toBe(true);
    expect(created.body.record.prefix.length).toBeLessThan(created.body.key.length / 2);
    const rows = await env.engine.db.query<{ hash: string }>('select hash from api_keys');
    for (const r of rows) expect(r.hash).toMatch(/^[0-9a-f]{64}$/);
    expect((await json('GET', '/v1/me', { key: created.body.key })).status).toBe(200);
    expect((await json('DELETE', `/v1/keys/${created.body.record.id}`)).body.revoked).toBe(true);
    expect((await json('GET', '/v1/me', { key: created.body.key })).status).toBe(401);
  });
});

describe('project-level access control', () => {
  it('keeps one project invisible to keys of another', async () => {
    const a = (await json('POST', '/v1/projects', { body: { name: 'Alpha' } })).body.project;
    const b = (await json('POST', '/v1/projects', { body: { name: 'Beta' } })).body.project;
    const keyA = (await json('POST', '/v1/keys', { body: { name: 'a', project_id: a.id } })).body.key as string;
    const keyB = (await json('POST', '/v1/keys', { body: { name: 'b', project_id: b.id } })).body.key as string;
    const made = await json('POST', '/v1/tools/create_graphic', { key: keyA, body: { description: 'Alpha launch graphic', content: { headline: 'Alpha only' } } });
    expect(made.status).toBe(200);
    const id = made.body.result.design_id as string;
    expect((await json('GET', `/v1/designs/${id}`, { key: keyA })).status).toBe(200);
    expect((await json('GET', `/v1/designs/${id}`, { key: keyB })).status).toBe(404);
    expect((await json('POST', '/v1/tools/get_design', { key: keyB, body: { design_id: id } })).body.error.code).toBe('not_found');
    expect((await json('DELETE', `/v1/designs/${id}`, { key: keyB })).status).toBe(404);
    expect((await json('GET', '/v1/designs', { key: keyB })).body.designs).toHaveLength(0);
    // A project key cannot hop projects with the header, cannot do admin things, and only sees its own keys.
    expect((await json('GET', '/v1/designs', { key: keyB, headers: { 'x-adi-project': a.id } })).status).toBe(403);
    expect((await json('POST', '/v1/projects', { key: keyB, body: { name: 'x' } })).status).toBe(403);
    expect((await json('PUT', '/v1/providers', { key: keyB, body: { llm: null } })).status).toBe(403);
    expect((await json('POST', '/v1/keys', { key: keyB, body: { role: 'admin' } })).status).toBe(403);
    expect((await json('GET', '/v1/keys', { key: keyB })).body.keys.every((k: Json) => k.projectId === b.id)).toBe(true);
    expect((await json('GET', '/v1/projects', { key: keyB })).body.projects.map((p: Json) => p.id)).toEqual([b.id]);
    // Admin can address the project explicitly.
    expect((await json('GET', '/v1/designs', { headers: { 'x-adi-project': a.id } })).body.designs).toHaveLength(1);
    expect((await json('GET', '/v1/designs', { headers: { 'x-adi-project': 'prj_nope' } })).status).toBe(404);
  });
});

describe('rate limiting', () => {
  it('returns 429 with retry-after once the limit is hit', async () => {
    const limited = createApp(env.engine, { rateLimiter: new MemoryRateLimiter(2, 60_000), log: () => undefined });
    const hit = () => limited.request('/v1/me', { headers: { authorization: `Bearer ${admin}` } });
    expect((await hit()).headers.get('x-ratelimit-remaining')).toBe('1');
    expect((await hit()).status).toBe(200);
    const third = await hit();
    expect(third.status).toBe(429);
    expect(Number(third.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(((await third.json()) as Json).error.code).toBe('rate_limited');
  });
});

describe('tools over REST', () => {
  it('publishes the catalog as JSON Schema', async () => {
    const { body } = await json('GET', '/v1/tools');
    expect(body.count).toBeGreaterThanOrEqual(36);
    const t = body.tools.find((x: Json) => x.name === 'create_ui_design');
    expect(t).toMatchObject({ group: 'ui', supports_async: true, input_schema: { type: 'object' } });
    expect(Object.keys(t.input_schema.properties)).toEqual(expect.arrayContaining(['type', 'description', 'style', 'sections', 'responsive']));
  });
  it('creates a graphic, returns the image inline on request and serves it through a signed URL', async () => {
    const made = await json('POST', '/v1/tools/create_graphic?images=inline', { body: { type: 'instagram_post', description: 'A premium promotional graphic for a technology brand', style: 'modern, bold, editorial' } });
    expect(made.body.ok).toBe(true);
    expect(made.body.images).toHaveLength(1);
    expect((await imageInfo(Buffer.from(made.body.images[0].data_base64, 'base64'))).format).toBe('png');
    const url = new URL(made.body.result.previews[0].url);
    const file = await req('GET', url.pathname + url.search, { key: null });
    expect(file.status).toBe(200);
    expect(file.headers.get('content-type')).toBe('image/png');
    expect((await imageInfo(Buffer.from(await file.arrayBuffer()))).variation).toBeGreaterThan(10);
    // Tampered or unsigned links are refused.
    expect((await req('GET', url.pathname, { key: null })).status).toBe(403);
    expect((await req('GET', `${url.pathname}?exp=${url.searchParams.get('exp')}&sig=${'0'.repeat(64)}`, { key: null })).status).toBe(403);
    expect((await req('GET', `${url.pathname}?exp=1&sig=${url.searchParams.get('sig')}`, { key: null })).status).toBe(403);
  });
  it('maps errors to status codes with hints', async () => {
    expect((await json('POST', '/v1/tools/no_such_tool', { body: {} })).status).toBe(404);
    const invalid = await json('POST', '/v1/tools/create_graphic', { body: { description: 'x' } });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error).toMatchObject({ code: 'invalid_input', hint: expect.any(String) });
    expect((await json('POST', '/v1/tools/create_graphic', { raw: '{not json', headers: { 'content-type': 'application/json' } })).status).toBe(400);
    expect((await json('GET', '/v1/nothing-here')).status).toBe(404);
  });
});

describe('design persistence and editing', () => {
  it('persists documents, versions edits, and supports undo/redo through the editor endpoints', async () => {
    const made = (await json('POST', '/v1/tools/create_graphic', { body: { description: 'Launch post for Northwind', style: 'bold tech', content: { headline: 'Meet the new Northwind', cta: 'Try it free' } } })).body.result;
    const id = made.design_id as string;
    const first = (await json('GET', `/v1/designs/${id}`)).body;
    expect(first.design).toMatchObject({ id, kind: 'graphic', version: 1 });
    const headline = first.design.doc.artboards[0].elements.find((e: Json) => e.role === 'headline');

    const svg = await json('GET', `/v1/designs/${id}/svg?format=json`);
    expect(svg.body.svg).toContain(`data-id="${headline.id}"`);
    expect(svg.body.artboard).toMatchObject({ width: 1080, height: 1350 });
    expect((await req('GET', `/v1/designs/${id}/svg`)).headers.get('content-type')).toContain('image/svg+xml');
    expect((await json('GET', `/v1/designs/${id}/html`)).status).toBe(400);

    const edited = await json('POST', `/v1/designs/${id}/ops`, { body: { operations: [{ op: 'transform_element', id: headline.id, dx: 25, dy: -10 }, { op: 'update_element', id: headline.id, props: { text: 'Hello from the editor' } }] } });
    expect(edited.body.design.version).toBe(2);
    const moved = edited.body.design.doc.artboards[0].elements.find((e: Json) => e.id === headline.id);
    expect(moved).toMatchObject({ x: headline.x + 25, text: 'Hello from the editor' });
    // The headline is bottom-anchored: shorter copy re-fits the box and keeps the bottom edge where the move put it.
    expect(moved.y + moved.height).toBeCloseTo(headline.y + headline.height - 10, 3);

    // Reads come from the database, not from memory.
    const [row] = await env.engine.db.query<{ version: number; doc: Json }>('select version, doc from designs where id = $1', [id]);
    expect(row.version).toBe(2);
    expect(JSON.stringify(row.doc)).toContain('Hello from the editor');
    expect((await env.engine.db.query('select version from design_versions where design_id = $1 order by version', [id])).map((r) => (r as Json).version)).toEqual([1, 2]);

    expect((await json('POST', `/v1/designs/${id}/undo`)).body.design.version).toBe(1);
    expect(JSON.stringify((await json('GET', `/v1/designs/${id}`)).body.design.doc)).toContain('Meet the new Northwind');
    expect((await json('POST', `/v1/designs/${id}/redo`)).body.design.version).toBe(2);
    const nothing = await json('POST', `/v1/designs/${id}/redo`);
    expect(nothing.status).toBe(400);
    expect(nothing.body.error.message).toContain('Nothing to redo');
    // Editing after an undo discards the redo branch.
    await json('POST', `/v1/designs/${id}/undo`);
    const branched = await json('POST', `/v1/designs/${id}/ops`, { body: { operations: [{ op: 'set_background', fill: '#101010' }] } });
    expect(branched.body.design.version).toBe(2);
    expect(JSON.stringify(branched.body.design.doc)).not.toContain('Hello from the editor');

    const list = (await json('GET', '/v1/designs?kind=graphic&query=Northwind')).body.designs;
    expect(list.find((d: Json) => d.id === id).thumbnail.url).toContain('/v1/files/');
    expect((await json('DELETE', `/v1/designs/${id}`)).body.deleted).toBe(true);
    expect((await json('GET', `/v1/designs/${id}`)).status).toBe(404);
  });
  it('serves UI designs as sandboxed HTML and edits blocks', async () => {
    const made = (await json('POST', '/v1/tools/create_ui_component', { body: { component: 'pricing' } })).body.result;
    const res = await req('GET', `/v1/designs/${made.design_id}/html`);
    expect(res.headers.get('content-security-policy')).toContain('sandbox');
    const html = await res.text();
    expect(html).toContain('data-adi-block=');
    expect(html).not.toContain('<script');
    const blockId = made.screens[0].blocks[0].block_id;
    const edited = await json('POST', `/v1/designs/${made.design_id}/ops`, { body: { operations: [{ op: 'set_prop', block_id: blockId, path: 'title', value: 'Plans that scale' }] } });
    expect(edited.body.design.doc.screens[0].blocks[0].props.title).toBe('Plans that scale');
  });
});

describe('asset uploads', () => {
  it('accepts multipart, JSON base64 and raw uploads, and serves the content back', async () => {
    const png = await solidPng(64, 48, '#22aa66');
    const form = new FormData();
    form.set('file', new File([new Uint8Array(png)], 'swatch.png', { type: 'image/png' }));
    form.set('tags', 'green, swatch');
    const up = await app.request('/v1/assets', { method: 'POST', headers: { authorization: `Bearer ${admin}` }, body: form });
    expect(up.status).toBe(201);
    const asset = ((await up.json()) as Json).asset;
    expect(asset).toMatchObject({ name: 'swatch', kind: 'image', mime: 'image/png', width: 64, height: 48, tags: ['green', 'swatch'] });
    const content = await req('GET', `/v1/assets/${asset.asset_id}/content`);
    expect(Buffer.from(await content.arrayBuffer()).equals(png)).toBe(true);
    expect((await json('POST', '/v1/assets', { body: { data_base64: png.toString('base64'), name: 'b64' } })).status).toBe(201);
    expect((await json('POST', '/v1/assets?name=rawfile', { raw: new Uint8Array(png), headers: { 'content-type': 'image/png' } })).body.asset.name).toBe('rawfile');
    expect((await json('GET', '/v1/assets?query=swatch')).body.assets.map((a: Json) => a.asset_id)).toEqual([asset.asset_id]);
    expect((await json('DELETE', `/v1/assets/${asset.asset_id}`)).body.deleted).toBe(true);
    expect((await req('GET', `/v1/assets/${asset.asset_id}/content`)).status).toBe(404);
  });
  it('rejects disguised, oversized and path-based uploads, and private URLs', async () => {
    const form = new FormData();
    form.set('file', new File([new TextEncoder().encode('<html><script>alert(1)</script></html>')], 'totally-a.png', { type: 'image/png' }));
    const fake = await app.request('/v1/assets', { method: 'POST', headers: { authorization: `Bearer ${admin}` }, body: form });
    expect(fake.status).toBe(422);
    expect(((await fake.json()) as Json).error.code).toBe('unsupported');
    const small = await testEngine({ maxUploadBytes: 100 });
    try {
      const k = (await small.engine.bootstrapAdminKey())!;
      const res = await createApp(small.engine, { log: () => undefined }).request('/v1/assets', { method: 'POST', headers: { authorization: `Bearer ${k}`, 'content-type': 'application/json' }, body: JSON.stringify({ data_base64: (await solidPng(300, 300, '#123456', { left: 3, top: 3, width: 200, height: 100, color: '#fedcba' })).toString('base64') }) });
      expect(res.status).toBe(413);
    } finally { await small.cleanup(); }
    expect((await json('POST', '/v1/assets', { body: { path: 'C:/Windows/win.ini' } })).status).toBe(403);
    expect((await json('POST', '/v1/tools/import_asset', { body: { path: '/etc/passwd' } })).body.error.code).toBe('forbidden');
    expect((await json('POST', '/v1/assets', { body: { url: 'http://169.254.169.254/latest/meta-data/' } })).status).toBe(403);
  });
  it('sanitises uploaded SVG and never serves it as an active document', async () => {
    const up = await json('POST', '/v1/assets', { body: { name: 'logo', data_base64: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><script>alert(1)</script><rect width="20" height="20" onclick="x()"/></svg>').toString('base64') } });
    expect(up.body.asset).toMatchObject({ kind: 'svg', mime: 'image/svg+xml' });
    const res = await req('GET', `/v1/assets/${up.body.asset.asset_id}/content`);
    expect(res.headers.get('content-security-policy')).toContain('sandbox');
    const text = await res.text();
    expect(text).not.toMatch(/script|onclick/);
  });
});

describe('tasks, events, providers and usage', () => {
  it('records tasks, streams progress over SSE and reports usage', async () => {
    const queued = (await json('POST', '/v1/tools/create_poster', { body: { description: 'Jazz festival poster for Blue Note Lisbon', async: true } })).body.result;
    const stream = await req('GET', `/v1/tasks/${queued.task_id}/events`);
    expect(stream.headers.get('content-type')).toContain('text/event-stream');
    const text = await stream.text(); // the stream closes itself when the task finishes
    const events = [...text.matchAll(/^data: (.+)$/gm)].map((m) => JSON.parse(m[1]) as Json).filter((e) => e.id);
    expect(events.at(-1)).toMatchObject({ id: queued.task_id, status: 'succeeded', progress: 1 });
    const task = (await json('GET', `/v1/tasks/${queued.task_id}`)).body.task;
    expect(task).toMatchObject({ tool: 'create_poster', status: 'succeeded', designId: events.at(-1)!.design_id });
    expect((await json('GET', '/v1/tasks')).body.tasks.length).toBeGreaterThan(1);
    expect((await json('POST', `/v1/tasks/${queued.task_id}/cancel`)).body).toMatchObject({ cancelled: false, status: 'succeeded' });
    const usage = (await json('GET', '/v1/usage')).body.usage;
    expect(usage.totals.calls).toBeGreaterThan(3);
    expect(usage.byTool.find((t: Json) => t.tool === 'create_graphic').calls).toBeGreaterThan(0);
  });
  it('cancels a queued task', async () => {
    // The queue runs two tasks at a time, so the last of several is still waiting when it is cancelled.
    const post = async (url: string, body: unknown) => (await json('POST', url, { body })).body;
    const ids: string[] = [];
    for (const name of ['First', 'Second', 'Third', 'Fourth']) ids.push((await post('/v1/tools/create_logo', { name, async: true })).result.task_id);
    const last = ids.at(-1)!;
    expect((await post(`/v1/tasks/${last}/cancel`, {})).cancelled).toBe(true);
    const status = async (id: string) => (await post('/v1/tools/get_task_status', { task_id: id })).result.status as string;
    for (let i = 0; i < 150 && !['succeeded', 'failed'].includes(await status(ids[2])); i++) await new Promise((r) => setTimeout(r, 100));
    expect(await Promise.all(ids.slice(0, 3).map(status))).toEqual(['succeeded', 'succeeded', 'succeeded']);
    expect(await status(last)).toBe('cancelled'); // settled, not left "queued" forever
    expect((await json('GET', '/v1/designs?query=Fourth')).body.designs).toHaveLength(0);
  });
  it('configures providers without ever echoing the secret', async () => {
    const put = await json('PUT', '/v1/providers', { body: { llm: { provider: 'anthropic', apiKey: 'sk-ant-secret-value-0001' } } });
    expect(put.body.providers.llm).toMatchObject({ provider: 'anthropic', configured: true });
    const got = await json('GET', '/v1/providers');
    expect(JSON.stringify(got.body)).not.toContain('secret-value');
    expect(got.body.providers.native).toBeTruthy();
    await json('PUT', '/v1/providers', { body: { llm: null } });
    expect((await json('GET', '/v1/providers')).body.providers.llm.configured).toBe(false);
  });
});

describe('browser-facing behaviour', () => {
  it('answers CORS preflight for allowed origins only', async () => {
    const okRes = await app.request('/v1/designs', { method: 'OPTIONS', headers: { origin: 'http://localhost:3000', 'access-control-request-method': 'GET', 'access-control-request-headers': 'authorization' } });
    expect(okRes.headers.get('access-control-allow-origin')).toBe('http://localhost:3000');
    const no = await app.request('/v1/designs', { method: 'OPTIONS', headers: { origin: 'http://evil.example', 'access-control-request-method': 'GET' } });
    expect(no.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('MCP over Streamable HTTP', () => {
  const rpc = (body: unknown, key: string | null = admin) => app.request('/mcp', { method: 'POST', headers: { ...(key ? { authorization: `Bearer ${key}` } : {}), 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify(body) });
  it('initialises, lists tools and calls a tool with the key\'s project', async () => {
    const init = (await (await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' } } })).json()) as Json;
    expect(init.result.serverInfo.name).toBe('adi-design');
    expect(init.result.capabilities.tools).toBeTruthy();
    const list = (await (await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' })).json()) as Json;
    expect(list.result.tools.length).toBeGreaterThanOrEqual(36);
    const p = (await json('POST', '/v1/projects', { body: { name: 'Mcp project' } })).body.project;
    const key = (await json('POST', '/v1/keys', { body: { name: 'mcp', project_id: p.id } })).body.key as string;
    const called = (await (await rpc({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'create_logo', arguments: { name: 'Remote' } } }, key)).json()) as Json;
    expect(called.result.isError).toBeFalsy();
    const id = called.result.structuredContent.design_id;
    expect((await json('GET', `/v1/designs/${id}`, { key })).status).toBe(200);
    expect((await json('GET', `/v1/designs/${id}`)).status).toBe(404); // admin is looking at the default project
    expect((await app.request('/mcp', { headers: { authorization: `Bearer ${admin}` } })).status).toBe(405);
  });
});
