import crypto from 'node:crypto';
import { AdiError } from '@adi/shared';
import type { Store } from './store.ts';

/**
 * Provider-independent AI interfaces. The core engine never imports a vendor SDK:
 * every provider is a small fetch adapter behind these two interfaces, and the native
 * structured engine keeps working when none is configured.
 */
export interface LlmRequest { system?: string; prompt: string; images?: { mime: string; data: Buffer }[]; json?: boolean; maxTokens?: number; signal?: AbortSignal }
export interface LlmProvider { readonly id: string; readonly model: string; complete(req: LlmRequest): Promise<string> }
export interface ImageRequest { prompt: string; width: number; height: number; signal?: AbortSignal }
export interface ImageProvider { readonly id: string; readonly model: string; generate(req: ImageRequest): Promise<{ data: Buffer; mime: string }> }

export const LLM_PROVIDERS = ['openai', 'anthropic', 'gemini', 'ollama', 'openai-compatible'] as const;
export const IMAGE_PROVIDERS = ['openai', 'gemini', 'openai-compatible'] as const;
export type LlmProviderId = (typeof LLM_PROVIDERS)[number];
export type ImageProviderId = (typeof IMAGE_PROVIDERS)[number];
export interface ProviderSettings { provider: string; model?: string; apiKey?: string; baseUrl?: string }
export interface ProvidersConfig { llm?: ProviderSettings; image?: ProviderSettings }

const DEFAULTS: Record<string, { model: string; baseUrl: string; imageModel?: string }> = {
  openai: { model: 'gpt-4o-mini', baseUrl: 'https://api.openai.com/v1', imageModel: 'gpt-image-1' },
  anthropic: { model: 'claude-sonnet-4-5', baseUrl: 'https://api.anthropic.com/v1' },
  gemini: { model: 'gemini-2.5-flash', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', imageModel: 'gemini-2.5-flash-image' },
  ollama: { model: 'llama3.2', baseUrl: 'http://localhost:11434' },
  'openai-compatible': { model: 'default', baseUrl: 'http://localhost:8000/v1', imageModel: 'default' },
};

async function call(url: string, init: RequestInit, provider: string, signal?: AbortSignal): Promise<unknown> {
  let res: Response;
  try { res = await fetch(url, { ...init, signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(120000)]) : AbortSignal.timeout(120000) }); }
  catch (e) { throw new AdiError('provider_unavailable', `${provider} request failed: ${(e as Error).message}`, { hint: 'Check network access and the provider base URL. The native design engine works without any provider.' }); }
  if (!res.ok) {
    const body = (await res.text().catch(() => '')).slice(0, 300);
    throw new AdiError('provider_unavailable', `${provider} returned HTTP ${res.status}${body ? `: ${body}` : ''}`, { hint: res.status === 401 || res.status === 403 ? 'The API key was rejected. Update it in Settings > Providers or the environment.' : 'Retry later or switch provider.' });
  }
  return res.json();
}
const b64 = (b: Buffer) => b.toString('base64');
type J = Record<string, never> & Record<string, unknown>;

export function createLlm(s: ProviderSettings): LlmProvider {
  const d = DEFAULTS[s.provider];
  if (!d) throw new AdiError('invalid_input', `Unknown LLM provider "${s.provider}".`, { hint: `Supported: ${LLM_PROVIDERS.join(', ')}.` });
  const model = s.model || d.model, base = (s.baseUrl || d.baseUrl).replace(/\/$/, '');
  const id = s.provider;
  if (id === 'anthropic') return { id, model, async complete(r) {
    const content: unknown[] = [...(r.images ?? []).map((i) => ({ type: 'image', source: { type: 'base64', media_type: i.mime, data: b64(i.data) } })), { type: 'text', text: r.prompt + (r.json ? '\n\nRespond with a single JSON object and nothing else.' : '') }];
    const j = (await call(`${base}/messages`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': s.apiKey ?? '', 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model, max_tokens: r.maxTokens ?? 2000, system: r.system, messages: [{ role: 'user', content }] }) }, id, r.signal)) as J;
    return ((j.content as { type: string; text?: string }[]) ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('');
  } };
  if (id === 'gemini') return { id, model, async complete(r) {
    const parts: unknown[] = [...(r.images ?? []).map((i) => ({ inline_data: { mime_type: i.mime, data: b64(i.data) } })), { text: r.prompt }];
    const j = (await call(`${base}/models/${model}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': s.apiKey ?? '' }, body: JSON.stringify({ ...(r.system ? { system_instruction: { parts: [{ text: r.system }] } } : {}), contents: [{ role: 'user', parts }], generationConfig: { maxOutputTokens: r.maxTokens ?? 2000, ...(r.json ? { responseMimeType: 'application/json' } : {}) } }) }, id, r.signal)) as J;
    return (((j.candidates as { content?: { parts?: { text?: string }[] } }[])?.[0]?.content?.parts) ?? []).map((p) => p.text ?? '').join('');
  } };
  if (id === 'ollama') return { id, model, async complete(r) {
    const j = (await call(`${base}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model, stream: false, ...(r.json ? { format: 'json' } : {}), messages: [...(r.system ? [{ role: 'system', content: r.system }] : []), { role: 'user', content: r.prompt, ...(r.images?.length ? { images: r.images.map((i) => b64(i.data)) } : {}) }] }) }, id, r.signal)) as J;
    return ((j.message as { content?: string })?.content) ?? '';
  } };
  // OpenAI and anything that speaks its chat-completions dialect (vLLM, LM Studio, Together, Groq, Qwen/DashScope, ...).
  return { id, model, async complete(r) {
    const content = r.images?.length ? [{ type: 'text', text: r.prompt }, ...r.images.map((i) => ({ type: 'image_url', image_url: { url: `data:${i.mime};base64,${b64(i.data)}` } }))] : r.prompt;
    const j = (await call(`${base}/chat/completions`, { method: 'POST', headers: { 'content-type': 'application/json', ...(s.apiKey ? { authorization: `Bearer ${s.apiKey}` } : {}) }, body: JSON.stringify({ model, max_tokens: r.maxTokens ?? 2000, ...(r.json ? { response_format: { type: 'json_object' } } : {}), messages: [...(r.system ? [{ role: 'system', content: r.system }] : []), { role: 'user', content }] }) }, id, r.signal)) as J;
    return ((j.choices as { message?: { content?: string } }[])?.[0]?.message?.content) ?? '';
  } };
}

export function createImageProvider(s: ProviderSettings): ImageProvider {
  const d = DEFAULTS[s.provider];
  if (!d?.imageModel) throw new AdiError('invalid_input', `Unknown image provider "${s.provider}".`, { hint: `Supported: ${IMAGE_PROVIDERS.join(', ')}.` });
  const model = s.model || d.imageModel, base = (s.baseUrl || d.baseUrl).replace(/\/$/, '');
  const id = s.provider;
  if (id === 'gemini') return { id, model, async generate(r) {
    const j = (await call(`${base}/models/${model}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': s.apiKey ?? '' }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: `${r.prompt}\nAspect ratio ${r.width}:${r.height}.` }] }], generationConfig: { responseModalities: ['IMAGE'] } }) }, id, r.signal)) as J;
    const part = ((j.candidates as { content?: { parts?: { inlineData?: { data: string; mimeType: string }; inline_data?: { data: string; mime_type: string } }[] } }[])?.[0]?.content?.parts ?? []).map((p) => p.inlineData ?? (p.inline_data ? { data: p.inline_data.data, mimeType: p.inline_data.mime_type } : undefined)).find(Boolean);
    if (!part) throw new AdiError('provider_unavailable', 'Gemini returned no image data.', { hint: 'Check that the configured model supports image output.' });
    return { data: Buffer.from(part.data, 'base64'), mime: part.mimeType || 'image/png' };
  } };
  return { id, model, async generate(r) {
    const ratio = r.width / r.height;
    const size = ratio > 1.2 ? '1536x1024' : ratio < 0.83 ? '1024x1536' : '1024x1024';
    const j = (await call(`${base}/images/generations`, { method: 'POST', headers: { 'content-type': 'application/json', ...(s.apiKey ? { authorization: `Bearer ${s.apiKey}` } : {}) }, body: JSON.stringify({ model, prompt: r.prompt, size, n: 1 }) }, id, r.signal)) as J;
    const item = (j.data as { b64_json?: string; url?: string }[])?.[0];
    if (item?.b64_json) return { data: Buffer.from(item.b64_json, 'base64'), mime: 'image/png' };
    if (item?.url) { const res = await fetch(item.url, { signal: AbortSignal.timeout(60000) }); return { data: Buffer.from(await res.arrayBuffer()), mime: res.headers.get('content-type') ?? 'image/png' }; }
    throw new AdiError('provider_unavailable', `${id} returned no image data.`);
  } };
}

// ---- secret storage (AES-256-GCM); keys never leave the server in plaintext
export function encryptSecret(plain: string, secret: string): string {
  const iv = crypto.randomBytes(12), key = crypto.createHash('sha256').update(secret).digest();
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return `v1:${iv.toString('base64')}:${c.getAuthTag().toString('base64')}:${enc.toString('base64')}`;
}
export function decryptSecret(blob: string, secret: string): string | null {
  try {
    const [v, iv, tag, enc] = blob.split(':');
    if (v !== 'v1') return null;
    const d = crypto.createDecipheriv('aes-256-gcm', crypto.createHash('sha256').update(secret).digest(), Buffer.from(iv, 'base64'));
    d.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()]).toString('utf8');
  } catch { return null; }
}
const mask = (k?: string) => (k ? `${k.slice(0, 4)}…${k.slice(-4)}` : undefined);

function fromEnv(env: NodeJS.ProcessEnv): ProvidersConfig {
  const keyOf = (p: string) => ({ openai: env.OPENAI_API_KEY, anthropic: env.ANTHROPIC_API_KEY, gemini: env.GEMINI_API_KEY ?? env.GOOGLE_API_KEY, 'openai-compatible': env.ADI_LLM_API_KEY, ollama: undefined } as Record<string, string | undefined>)[p];
  const llmP = env.ADI_LLM_PROVIDER ?? (env.ANTHROPIC_API_KEY ? 'anthropic' : env.OPENAI_API_KEY ? 'openai' : env.GEMINI_API_KEY || env.GOOGLE_API_KEY ? 'gemini' : env.OLLAMA_BASE_URL ? 'ollama' : undefined);
  const imgP = env.ADI_IMAGE_PROVIDER ?? (env.OPENAI_API_KEY ? 'openai' : env.GEMINI_API_KEY || env.GOOGLE_API_KEY ? 'gemini' : undefined);
  return {
    llm: llmP ? { provider: llmP, model: env.ADI_LLM_MODEL, apiKey: keyOf(llmP), baseUrl: env.ADI_LLM_BASE_URL ?? (llmP === 'ollama' ? env.OLLAMA_BASE_URL : undefined) } : undefined,
    image: imgP ? { provider: imgP, model: env.ADI_IMAGE_MODEL, apiKey: imgP === 'openai-compatible' ? env.ADI_IMAGE_API_KEY : keyOf(imgP), baseUrl: env.ADI_IMAGE_BASE_URL } : undefined,
  };
}

/** Resolves the active providers from dashboard settings (encrypted in the database) with environment variables as fallback. */
export class ProviderRegistry {
  constructor(private readonly store: Store, private readonly secret: string, private readonly env: NodeJS.ProcessEnv = process.env) {}
  private async config(): Promise<ProvidersConfig & { source: { llm?: 'settings' | 'env'; image?: 'settings' | 'env' } }> {
    const saved = (await this.store.getSetting<ProvidersConfig>('providers')) ?? {};
    const env = fromEnv(this.env);
    const dec = (s?: ProviderSettings) => (s ? { ...s, apiKey: s.apiKey ? decryptSecret(s.apiKey, this.secret) ?? undefined : undefined } : undefined);
    return { llm: dec(saved.llm) ?? env.llm, image: dec(saved.image) ?? env.image, source: { llm: saved.llm ? 'settings' : env.llm ? 'env' : undefined, image: saved.image ? 'settings' : env.image ? 'env' : undefined } };
  }
  private usable(s?: ProviderSettings) { return !!s && (s.provider === 'ollama' || s.provider === 'openai-compatible' || !!s.apiKey); }
  async llm(): Promise<LlmProvider | null> { const c = await this.config(); return this.usable(c.llm) ? createLlm(c.llm!) : null; }
  async image(): Promise<ImageProvider | null> { const c = await this.config(); return this.usable(c.image) ? createImageProvider(c.image!) : null; }
  /** Safe-to-display status: API keys are masked and never returned in full. */
  async status() {
    const c = await this.config();
    const view = (s: ProviderSettings | undefined, src?: string) => (s ? { provider: s.provider, model: s.model || DEFAULTS[s.provider]?.model, baseUrl: s.baseUrl, apiKey: mask(s.apiKey), configured: this.usable(s), source: src } : { configured: false });
    return { llm: view(c.llm, c.source.llm), image: c.image ? { ...view(c.image, c.source.image), model: c.image.model || DEFAULTS[c.image.provider]?.imageModel } : { configured: false }, supported: { llm: LLM_PROVIDERS, image: IMAGE_PROVIDERS }, native: { graphics: true, illustration: 'procedural vector art (always available)', backgroundRemoval: 'colour-key flood fill (always available)' } };
  }
  async update(patch: { llm?: ProviderSettings | null; image?: ProviderSettings | null }) {
    const saved = (await this.store.getSetting<ProvidersConfig>('providers')) ?? {};
    for (const k of ['llm', 'image'] as const) {
      const p = patch[k];
      if (p === null) delete saved[k];
      else if (p) {
        if (!(k === 'llm' ? LLM_PROVIDERS : IMAGE_PROVIDERS).includes(p.provider as never)) throw new AdiError('invalid_input', `Unknown ${k} provider "${p.provider}".`, { hint: `Supported: ${(k === 'llm' ? LLM_PROVIDERS : IMAGE_PROVIDERS).join(', ')}.` });
        // An omitted key keeps the stored one, so the dashboard never has to echo secrets back.
        saved[k] = { provider: p.provider, model: p.model || undefined, baseUrl: p.baseUrl || undefined, apiKey: p.apiKey ? encryptSecret(p.apiKey, this.secret) : saved[k]?.provider === p.provider ? saved[k]?.apiKey : undefined };
      }
    }
    await this.store.setSetting('providers', saved);
    return this.status();
  }
}

/** Extract the first JSON object from model output (models often wrap it in prose or fences). */
export function parseJsonLoose<T>(text: string): T | null {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]) as T; } catch { return null; }
}
