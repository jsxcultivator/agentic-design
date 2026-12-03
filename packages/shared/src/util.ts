import { customAlphabet } from 'nanoid';

const alpha = customAlphabet('0123456789abcdefghijklmnopqrstuvwxyz', 10);
/** Short prefixed ids that are easy for agents to quote back: `dsn_k3j2…`, `el_…`. */
export const newId = (prefix: string): string => `${prefix}_${alpha()}`;

export type ErrorCode =
  | 'invalid_input' | 'not_found' | 'unauthorized' | 'forbidden' | 'rate_limited' | 'conflict'
  | 'provider_unavailable' | 'render_failed' | 'unsupported' | 'payload_too_large' | 'cancelled' | 'internal';

const STATUS: Record<ErrorCode, number> = {
  invalid_input: 400, not_found: 404, unauthorized: 401, forbidden: 403, rate_limited: 429, conflict: 409,
  provider_unavailable: 503, render_failed: 500, unsupported: 422, payload_too_large: 413, cancelled: 499, internal: 500,
};

/** Error with a stable machine code and a hint telling the agent how to recover. */
export class AdiError extends Error {
  readonly code: ErrorCode;
  readonly hint?: string;
  readonly details?: unknown;
  constructor(code: ErrorCode, message: string, opts: { hint?: string; details?: unknown } = {}) {
    super(message);
    this.name = 'AdiError';
    this.code = code;
    this.hint = opts.hint;
    this.details = opts.details;
  }
  get status(): number { return STATUS[this.code] ?? 500; }
  toJSON() { return { code: this.code, message: this.message, ...(this.hint ? { hint: this.hint } : {}), ...(this.details ? { details: this.details } : {}) }; }
}
export const notFound = (what: string, id: string, hint?: string) => new AdiError('not_found', `${what} "${id}" was not found.`, { hint });
export const invalid = (message: string, hint?: string, details?: unknown) => new AdiError('invalid_input', message, { hint, details });

/** Deterministic PRNG so the same brief + seed always produces the same design. */
export function rng(seed: number) {
  let a = (seed >>> 0) || 0x9e3779b9;
  const next = () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (lo: number, hi: number) => lo + next() * (hi - lo),
    int: (lo: number, hi: number) => Math.floor(lo + next() * (hi - lo + 1)),
    pick: <T>(arr: readonly T[]): T => arr[Math.floor(next() * arr.length)],
    chance: (p: number) => next() < p,
  };
}
export type Rng = ReturnType<typeof rng>;
export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const round = (v: number, p = 2) => { const m = 10 ** p; return Math.round(v * m) / m; };
export const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'design';
export const titleCase = (s: string) => s.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
export const deepClone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
export const pascal = (s: string) => titleCase(s.replace(/[^a-zA-Z0-9]+/g, ' ')).replace(/\s+/g, '') || 'Component';
