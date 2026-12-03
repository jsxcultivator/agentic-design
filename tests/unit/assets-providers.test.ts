import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LocalStorage, analyzeImage, createStorage, fetchRemote, removeBackground, sanitizeSvg, sniffMime, validateUpload } from '@adi/asset-manager';
import { MemoryRateLimiter, ProviderRegistry, createImageProvider, createLlm, decryptSecret, encryptSecret, parseJsonLoose } from '@adi/design-engine';
import { solidPng, testEngine } from '../helpers.ts';

describe('upload validation', () => {
  it('identifies files by content, not by name', async () => {
    const png = await solidPng(20, 10, '#ff0000');
    expect(sniffMime(png)).toBe('image/png');
    expect(sniffMime(await sharp(png).jpeg().toBuffer())).toBe('image/jpeg');
    expect(sniffMime(await sharp(png).webp().toBuffer())).toBe('image/webp');
    expect(sniffMime(Buffer.from('<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"/>'))).toBe('image/svg+xml');
    expect(sniffMime(Buffer.from('MZ\x90\x00 this is an exe'))).toBeNull();
    expect(sniffMime(Buffer.from('<html><script>alert(1)</script></html>'))).toBeNull();
    expect(await validateUpload(png)).toMatchObject({ mime: 'image/png', ext: 'png', width: 20, height: 10 });
  });
  it('rejects empty, oversized, unknown and corrupt files', async () => {
    await expect(validateUpload(Buffer.alloc(0))).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(validateUpload(await solidPng(10, 10, '#000'), 10)).rejects.toMatchObject({ code: 'payload_too_large' });
    await expect(validateUpload(Buffer.from('%PDF-1.7 not an image'))).rejects.toMatchObject({ code: 'unsupported' });
    await expect(validateUpload(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('garbage')]))).rejects.toMatchObject({ code: 'invalid_input' });
  });
  it('strips scripts, event handlers and external references from SVG', async () => {
    const dirty = `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" onload="steal()"><script>alert(1)</script><foreignObject><iframe src="http://evil"/></foreignObject><image href="http://evil.test/x.png"/><a href="javascript:alert(1)"><rect width="10" height="10" fill="url(http://evil/a)" onclick="x()"/></a><use href="#ok"/><style>@import url(http://evil/c.css);</style></svg>`;
    const clean = sanitizeSvg(dirty);
    for (const bad of ['<script', 'onload', 'onclick', 'foreignObject', 'iframe', 'evil', 'javascript:', '@import']) expect(clean, bad).not.toContain(bad);
    expect(clean).toContain('href="#ok"');
    const v = await validateUpload(Buffer.from(dirty));
    expect(v.mime).toBe('image/svg+xml');
    expect(v.data.toString()).not.toContain('<script');
  });
  it('blocks private, loopback and non-http URLs (SSRF)', async () => {
    for (const u of ['http://127.0.0.1/x.png', 'http://localhost/x.png', 'http://10.0.0.5/x.png', 'http://169.254.169.254/latest/meta-data', 'http://192.168.1.1/a.png', 'http://[::1]/a.png', 'http://[::ffff:127.0.0.1]/a.png', 'http://[::ffff:a9fe:a9fe]/a.png', 'http://[fd00::1]/a.png', 'http://[fe80::1]/a.png', 'http://0.0.0.0/a.png']) await expect(fetchRemote(u, 1000, false), u).rejects.toMatchObject({ code: 'forbidden' });
    await expect(fetchRemote('file:///etc/passwd')).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(fetchRemote('not a url')).rejects.toMatchObject({ code: 'invalid_input' });
  });
});

describe('storage', () => {
  it('stores, reads and deletes files and refuses path traversal', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'adi-store-'));
    const s = new LocalStorage(dir);
    await s.put('p/x/a.png', Buffer.from('hello'), 'image/png');
    expect((await s.get('p/x/a.png')).toString()).toBe('hello');
    expect(await s.exists('p/x/a.png')).toBe(true);
    await s.delete('p/x/a.png');
    expect(await s.exists('p/x/a.png')).toBe(false);
    await expect(s.get('p/x/a.png')).rejects.toMatchObject({ code: 'not_found' });
    await expect(s.put('../escape.txt', Buffer.from('x'), 'text/plain')).rejects.toMatchObject({ code: 'invalid_input' });
    fs.rmSync(dir, { recursive: true, force: true });
  });
  it('selects the driver from the environment', () => {
    expect(createStorage({}, os.tmpdir()).kind).toBe('local');
    expect(createStorage({ S3_BUCKET: 'b', S3_ENDPOINT: 'http://minio:9000' }, os.tmpdir()).kind).toBe('s3');
  });
});

describe('image processing', () => {
  it('removes a plain background and keeps the subject', async () => {
    const src = await solidPng(200, 200, '#ffffff', { left: 60, top: 60, width: 80, height: 80, color: '#d0021b' });
    const r = await removeBackground(src);
    expect(r.background.toLowerCase()).toBe('#ffffff');
    expect(r.removedRatio).toBeGreaterThan(0.75);
    expect(r.removedRatio).toBeLessThan(0.9);
    const { data, info } = await sharp(r.data).raw().toBuffer({ resolveWithObject: true });
    const alpha = (x: number, y: number) => data[(y * info.width + x) * 4 + 3];
    expect(alpha(5, 5)).toBe(0);
    expect(alpha(100, 100)).toBe(255);
  });
  it('extracts palette and tone from a reference image', async () => {
    const dark = await analyzeImage(await solidPng(120, 120, '#0a0f1f', { left: 20, top: 20, width: 60, height: 30, color: '#4d7cff' }));
    expect(dark.dark).toBe(true);
    expect(dark.background.toLowerCase()).toMatch(/^#0[0-9a-f]0[0-9a-f][12][0-9a-f]$/);
    expect(dark.accents.length).toBeGreaterThan(0);
    const light = await analyzeImage(await solidPng(120, 120, '#f8f8f8'));
    expect(light.dark).toBe(false);
    expect(light.saturation).toBeLessThan(0.02);
  });
});

describe('providers', () => {
  afterEach(() => vi.unstubAllGlobals());
  const stub = (body: unknown, status = 200) => { const f = vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })); vi.stubGlobal('fetch', f); return f; };
  const sent = (f: ReturnType<typeof stub>) => { const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]; return { url, headers: init.headers as Record<string, string>, body: JSON.parse(init.body as string) }; };

  it('speaks each LLM vendor dialect', async () => {
    let f = stub({ choices: [{ message: { content: 'hi from openai' } }] });
    expect(await createLlm({ provider: 'openai', apiKey: 'sk-1' }).complete({ prompt: 'x', system: 's', json: true })).toBe('hi from openai');
    expect(sent(f)).toMatchObject({ url: 'https://api.openai.com/v1/chat/completions', headers: { authorization: 'Bearer sk-1' }, body: { model: 'gpt-4o-mini', response_format: { type: 'json_object' } } });
    f = stub({ content: [{ type: 'text', text: 'hi from claude' }] });
    expect(await createLlm({ provider: 'anthropic', apiKey: 'ak' }).complete({ prompt: 'x', images: [{ mime: 'image/png', data: Buffer.from('a') }] })).toBe('hi from claude');
    expect(sent(f).url).toBe('https://api.anthropic.com/v1/messages');
    expect(sent(f).headers['x-api-key']).toBe('ak');
    expect(sent(f).body.messages[0].content[0].type).toBe('image');
    f = stub({ candidates: [{ content: { parts: [{ text: 'hi from gemini' }] } }] });
    expect(await createLlm({ provider: 'gemini', apiKey: 'gk', model: 'gemini-x' }).complete({ prompt: 'x' })).toBe('hi from gemini');
    expect(sent(f).url).toContain('/models/gemini-x:generateContent');
    f = stub({ message: { content: 'hi from ollama' } });
    expect(await createLlm({ provider: 'ollama', baseUrl: 'http://box:11434' }).complete({ prompt: 'x' })).toBe('hi from ollama');
    expect(sent(f).url).toBe('http://box:11434/api/chat');
    f = stub({ choices: [{ message: { content: 'hi from local' } }] });
    expect(await createLlm({ provider: 'openai-compatible', baseUrl: 'http://vllm:8000/v1/', model: 'qwen' }).complete({ prompt: 'x' })).toBe('hi from local');
    expect(sent(f)).toMatchObject({ url: 'http://vllm:8000/v1/chat/completions', body: { model: 'qwen' } });
  });
  it('turns provider failures into provider_unavailable with a hint', async () => {
    stub({ error: 'bad key' }, 401);
    await expect(createLlm({ provider: 'openai', apiKey: 'bad' }).complete({ prompt: 'x' })).rejects.toMatchObject({ code: 'provider_unavailable', hint: expect.stringContaining('API key was rejected') });
    expect(() => createLlm({ provider: 'nope' })).toThrow(/Unknown LLM provider/);
    expect(() => createImageProvider({ provider: 'anthropic' })).toThrow(/Unknown image provider/);
  });
  it('requests images and decodes base64 output', async () => {
    const png = await solidPng(4, 4, '#00ff00');
    const f = stub({ data: [{ b64_json: png.toString('base64') }] });
    const out = await createImageProvider({ provider: 'openai', apiKey: 'k' }).generate({ prompt: 'a cat', width: 1600, height: 900 });
    expect(out.data.equals(png)).toBe(true);
    expect(sent(f).body).toMatchObject({ model: 'gpt-image-1', size: '1536x1024' });
  });
  it('encrypts secrets and never returns them from status()', async () => {
    const blob = encryptSecret('sk-super-secret-123456', 's3cret');
    expect(blob).not.toContain('super-secret');
    expect(decryptSecret(blob, 's3cret')).toBe('sk-super-secret-123456');
    expect(decryptSecret(blob, 'wrong')).toBeNull();
    const { engine, cleanup } = await testEngine();
    try {
      expect((await engine.providers.status()).llm.configured).toBe(false);
      expect(await engine.providers.llm()).toBeNull();
      await engine.providers.update({ llm: { provider: 'openai', apiKey: 'sk-super-secret-123456', model: 'gpt-4o' } });
      const status = await engine.providers.status();
      expect(JSON.stringify(status)).not.toContain('super-secret');
      expect(status.llm).toMatchObject({ provider: 'openai', model: 'gpt-4o', configured: true, apiKey: 'sk-s…3456', source: 'settings' });
      expect(JSON.stringify(await engine.store.getSetting('providers'))).not.toContain('super-secret');
      expect((await engine.providers.llm())!.model).toBe('gpt-4o');
      // Updating the model without resending the key keeps the stored key.
      await engine.providers.update({ llm: { provider: 'openai', model: 'gpt-4.1' } });
      expect((await engine.providers.status()).llm).toMatchObject({ model: 'gpt-4.1', configured: true });
      await engine.providers.update({ llm: null });
      expect((await engine.providers.status()).llm.configured).toBe(false);
      await expect(engine.providers.update({ image: { provider: 'bogus' } })).rejects.toMatchObject({ code: 'invalid_input' });
    } finally { await cleanup(); }
  });
  it('reads providers from the environment as a fallback', async () => {
    const { engine, cleanup } = await testEngine();
    try {
      const reg = new ProviderRegistry(engine.store, 'x', { ANTHROPIC_API_KEY: 'ak-env-1234567', OPENAI_API_KEY: 'sk-env-7654321' });
      const s = await reg.status();
      expect(s.llm).toMatchObject({ provider: 'anthropic', source: 'env', configured: true });
      expect(s.image).toMatchObject({ provider: 'openai', configured: true });
    } finally { await cleanup(); }
  });
  it('parses JSON out of chatty model output', () => {
    expect(parseJsonLoose('Sure! ```json\n{"headline":"Hi"}\n``` hope that helps')).toEqual({ headline: 'Hi' });
    expect(parseJsonLoose('no json here')).toBeNull();
  });
});

describe('rate limiting', () => {
  it('allows up to the limit per window and reports remaining', async () => {
    const rl = new MemoryRateLimiter(3, 60_000);
    expect((await rl.hit('a')).remaining).toBe(2);
    await rl.hit('a');
    expect((await rl.hit('a')).allowed).toBe(true);
    const over = await rl.hit('a');
    expect(over).toMatchObject({ allowed: false, remaining: 0 });
    expect((await rl.hit('b')).allowed).toBe(true);
  });
});
