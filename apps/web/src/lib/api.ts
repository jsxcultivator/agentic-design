import type { Design, InspectionReport, Project, TaskStatus } from '@adi/shared';

export const DEFAULT_API_URL = process.env.NEXT_PUBLIC_ADI_API_URL || 'http://localhost:8787';

export interface Connection {
  baseUrl: string;
  apiKey: string;
  /** Only set when an admin key has picked a non-default project. */
  projectId?: string;
}

export interface Me {
  key: { id: string; name: string; role: 'admin' | 'project' };
  project: Project;
}

export interface Thumbnail {
  asset_id: string;
  width: number;
  height: number;
  url: string;
}

export interface DesignSummary {
  id: string;
  projectId: string;
  name: string;
  kind: 'graphic' | 'ui';
  type: string;
  version: number;
  headVersion: number;
  createdAt: string;
  updatedAt: string;
  thumbnail: Thumbnail | null;
}

export interface DesignVersion {
  version: number;
  summary: string;
  createdAt: string;
}

export interface AssetItem {
  asset_id: string;
  name: string;
  kind: 'image' | 'svg' | 'font' | 'render' | 'export';
  mime: string;
  size_bytes: number;
  width?: number;
  height?: number;
  tags: string[];
  created_at: string;
  url: string;
}

export interface TaskError {
  code: string;
  message: string;
  hint?: string;
}

export interface TaskItem {
  id: string;
  tool: string;
  status: TaskStatus;
  progress: number;
  message?: string;
  error?: TaskError;
  designId?: string;
  createdAt: string;
  updatedAt: string;
  input?: unknown;
  result?: unknown;
}

/** Payload of an SSE `task` event. */
export interface TaskEvent {
  id: string;
  tool: string;
  status: TaskStatus;
  progress: number;
  message?: string;
  design_id?: string;
  error?: TaskError;
  updated_at: string;
}

export interface KeyRecord {
  id: string;
  projectId: string | null;
  name: string;
  prefix: string;
  role: 'admin' | 'project';
  createdAt: string;
  lastUsedAt?: string | null;
  revokedAt?: string | null;
}

export interface ProjectItem extends Project {
  designs?: number;
}

export interface ProviderState {
  configured: boolean;
  provider?: string;
  model?: string;
  baseUrl?: string;
  [extra: string]: unknown;
}

export interface Providers {
  llm: ProviderState;
  image: ProviderState;
  supported: { llm: string[]; image: string[] };
  native: Record<string, unknown>;
}

export interface Usage {
  days: number;
  totals: { calls: number; errors: number; designs: number; assets: number; storageBytes: number; tasks: number };
  byTool: { tool: string; calls: number; errors: number; avgMs: number }[];
  byDay: { day: string; calls: number }[];
}

export interface JsonSchema {
  type?: string | string[];
  description?: string;
  enum?: unknown[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  anyOf?: JsonSchema[];
  [extra: string]: unknown;
}

export interface ToolInfo {
  name: string;
  title?: string;
  group: 'graphic' | 'ui' | 'general' | string;
  description: string;
  read_only: boolean;
  supports_async: boolean;
  input_schema: JsonSchema;
}

export interface FontInfo {
  family: string;
  category: string;
  weights: number[];
}

export interface BlockSpec {
  type: string;
  component?: string;
  layout: string;
  about?: string;
  props?: string[];
  variants?: string[];
}

export interface Capabilities {
  graphics: { types: Record<string, string>; layouts: Record<string, string>; logo_concepts?: string[] };
  ui: { types: Record<string, string>; blocks: BlockSpec[] };
  themes: { name: string; dark: boolean; brand: string; fonts: string }[];
  fonts: FontInfo[];
  export_formats: { graphic: string[]; ui: string[] };
  rendering: Record<string, string>;
  providers: Providers;
}

export interface ExportResult {
  design_id: string;
  format: string;
  filename: string;
  url: string;
  mime?: string;
  size_bytes?: number;
  note?: string;
  files?: string[];
  source_files?: Record<string, string>;
}

export interface AsyncAccepted {
  task_id: string;
  status: TaskStatus;
}

export type Operation = { op: string } & Record<string, unknown>;

export class ApiError extends Error {
  code: string;
  hint?: string;
  status: number;
  requestId?: string;

  constructor(message: string, opts: { code: string; hint?: string; status: number; requestId?: string }) {
    super(message);
    this.name = 'ApiError';
    this.code = opts.code;
    this.hint = opts.hint;
    this.status = opts.status;
    this.requestId = opts.requestId;
  }
}

/** Turn anything thrown into an ApiError so the UI can always show message + hint. */
export function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  if (err instanceof DOMException && err.name === 'AbortError') {
    return new ApiError('The request was cancelled.', { code: 'aborted', status: 0 });
  }
  const message = err instanceof Error ? err.message : String(err);
  return new ApiError(message, { code: 'client_error', status: 0 });
}

export function normaliseBaseUrl(input: string): string {
  let url = input.trim();
  if (!url) return '';
  if (!/^https?:\/\//i.test(url)) url = `http://${url}`;
  return url.replace(/\/+$/, '');
}

interface Envelope {
  ok?: boolean;
  error?: { code?: string; message?: string; hint?: string };
  request_id?: string;
}

export class AdiClient {
  readonly conn: Connection;

  constructor(conn: Connection) {
    this.conn = conn;
  }

  /** Changes whenever requests would hit a different server or project. */
  get scope(): string {
    return `${this.conn.baseUrl}|${this.conn.projectId ?? ''}`;
  }

  private headers(extra?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = { Authorization: `Bearer ${this.conn.apiKey}`, ...extra };
    if (this.conn.projectId) headers['x-adi-project'] = this.conn.projectId;
    return headers;
  }

  private async send(path: string, init: RequestInit): Promise<Response> {
    try {
      return await fetch(`${this.conn.baseUrl}${path}`, { cache: 'no-store', ...init });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      throw new ApiError(`Cannot reach the API at ${this.conn.baseUrl}.`, {
        code: 'network',
        status: 0,
        hint: 'Check that the API server is running, the URL is correct, and that it allows requests from this origin.',
      });
    }
  }

  async request<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
    const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
    const headers = this.headers(body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : undefined);
    const res = await this.send(path, {
      method,
      headers,
      signal,
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    });
    let payload: (Envelope & Record<string, unknown>) | null = null;
    try {
      payload = (await res.json()) as Envelope & Record<string, unknown>;
    } catch {
      payload = null;
    }
    if (!res.ok || !payload || payload.ok === false) {
      const error = payload?.error;
      let hint = error?.hint;
      if (res.status === 429) {
        const retry = res.headers.get('retry-after');
        hint = hint ?? (retry ? `Rate limit reached. Try again in ${retry} seconds.` : 'Rate limit reached. Try again shortly.');
      }
      throw new ApiError(error?.message ?? `The API answered with HTTP ${res.status}.`, {
        code: error?.code ?? (res.ok ? 'bad_response' : `http_${res.status}`),
        hint,
        status: res.status,
        requestId: payload?.request_id,
      });
    }
    return payload as unknown as T;
  }

  get<T>(path: string, signal?: AbortSignal): Promise<T> {
    return this.request<T>('GET', path, undefined, signal);
  }
  post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('POST', path, body ?? {});
  }
  put<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>('PUT', path, body);
  }
  del<T>(path: string): Promise<T> {
    return this.request<T>('DELETE', path);
  }

  /** Invoke a tool and return its `result`. */
  async tool<T>(name: string, input: Record<string, unknown> = {}): Promise<T> {
    const res = await this.post<{ result: T }>(`/v1/tools/${encodeURIComponent(name)}`, input);
    return res.result;
  }

  // ---- designs ----
  async getDesign(id: string): Promise<{ design: Design; versions: DesignVersion[] }> {
    return this.get(`/v1/designs/${id}`);
  }
  /** Apply edit operations. `affected` lists the element / block ids each operation touched. */
  async applyOps(id: string, operations: Operation[]): Promise<{ design: Design; affected: string[] }> {
    const res = await this.post<{ design: Design; result?: { applied?: { op: string; affected?: string[] }[] } }>(`/v1/designs/${id}/ops`, { operations });
    const affected = (res.result?.applied ?? []).flatMap((a) => a.affected ?? []);
    return { design: res.design, affected };
  }
  async undo(id: string): Promise<Design> {
    return (await this.post<{ design: Design }>(`/v1/designs/${id}/undo`)).design;
  }
  async redo(id: string): Promise<Design> {
    return (await this.post<{ design: Design }>(`/v1/designs/${id}/redo`)).design;
  }
  async getSvg(id: string, artboardId?: string) {
    const q = artboardId ? `artboard=${encodeURIComponent(artboardId)}&` : '';
    return this.get<{ svg: string; artboard: { id: string; name: string; width: number; height: number }; version: number }>(
      `/v1/designs/${id}/svg?${q}format=json`,
    );
  }
  async getHtml(id: string, screenId?: string) {
    const q = screenId ? `screen=${encodeURIComponent(screenId)}&` : '';
    return this.get<{ html: string; version: number }>(`/v1/designs/${id}/html?${q}format=json`);
  }
  inspect(designId: string, extra: Record<string, unknown> = {}): Promise<InspectionReport> {
    return this.tool<InspectionReport>('inspect_design', { design_id: designId, ...extra });
  }

  // ---- assets ----
  async uploadAsset(file: File): Promise<AssetItem> {
    const form = new FormData();
    form.append('file', file, file.name);
    form.append('name', file.name.replace(/\.[^.]+$/, ''));
    return (await this.request<{ asset: AssetItem }>('POST', '/v1/assets', form)).asset;
  }

  /**
   * Server-Sent Events over fetch (EventSource cannot send the Authorization header).
   * Resolves when the server closes the stream; rejects on network or auth errors.
   */
  async stream(path: string, onEvent: (event: string, data: unknown) => void, signal: AbortSignal, onOpen?: () => void): Promise<void> {
    const res = await this.send(path, { headers: this.headers({ Accept: 'text/event-stream' }), signal });
    if (!res.ok || !res.body) {
      let message = `The event stream answered with HTTP ${res.status}.`;
      let code = `http_${res.status}`;
      let hint: string | undefined;
      try {
        const payload = (await res.json()) as Envelope;
        message = payload.error?.message ?? message;
        code = payload.error?.code ?? code;
        hint = payload.error?.hint;
      } catch {
        /* not JSON */
      }
      throw new ApiError(message, { code, hint, status: res.status });
    }
    onOpen?.();
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      let cut = buffer.indexOf('\n\n');
      while (cut !== -1) {
        const chunk = buffer.slice(0, cut);
        buffer = buffer.slice(cut + 2);
        let event = 'message';
        const data: string[] = [];
        for (const line of chunk.split('\n')) {
          if (line.startsWith('event:')) event = line.slice(6).trim();
          else if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
        }
        if (data.length) {
          try {
            onEvent(event, JSON.parse(data.join('\n')));
          } catch {
            onEvent(event, data.join('\n'));
          }
        }
        cut = buffer.indexOf('\n\n');
      }
    }
  }
}
