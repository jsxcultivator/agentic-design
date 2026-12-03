import { z } from 'zod';
import { AdiError, type Task } from '@adi/shared';
import type { Ctx, Engine, ToolOutput } from './engine.ts';

export interface ToolDef<S extends z.ZodRawShape = z.ZodRawShape> {
  name: string;
  title: string;
  description: string;
  group: 'graphic' | 'ui' | 'general';
  shape: S;
  /** Read-only tools are not recorded in task history. */
  readOnly?: boolean;
  /** Long-running tools accept `async: true` and return a task id immediately. */
  longRunning?: boolean;
  destructive?: boolean;
  handler: (engine: Engine, ctx: Ctx, input: z.infer<z.ZodObject<S>>) => Promise<ToolOutput>;
}
export const defineTool = <S extends z.ZodRawShape>(t: ToolDef<S>): ToolDef => t as unknown as ToolDef;

// ---- shared schema fragments
export const hex = z.string().regex(/^#([0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/, 'must be a hex colour like #2440E6');
export const dimensions = z.object({ width: z.number().int().min(16).max(10000), height: z.number().int().min(16).max(10000) }).describe('Canvas size in pixels.');
export const content = z.object({
  headline: z.string().max(200), subheadline: z.string().max(400), body: z.string().max(1200), eyebrow: z.string().max(80), cta: z.string().max(40),
  brand: z.string().max(60), footer: z.string().max(120), stat: z.string().max(24), bullets: z.array(z.string().max(200)).max(8), date: z.string().max(60), url: z.string().max(120),
}).partial().describe('Exact words to typeset. Anything omitted is written by the engine (or by the configured LLM). For best results always pass at least headline.');
export const themeShape = {
  style: z.string().max(200).optional().describe('Free-form style words, e.g. "minimal, editorial, sophisticated" or "bold dark tech". Drives palette, typography and layout.'),
  theme: z.string().optional().describe('Force a built-in theme by name (see get_design_capabilities).'),
  palette: z.array(hex).max(4).optional().describe('Brand colours, most important first: [brand, accent, background].'),
  fonts: z.object({ display: z.string().optional(), body: z.string().optional() }).optional().describe('Font family names from get_design_capabilities.'),
  dark: z.boolean().optional().describe('Force a dark (true) or light (false) scheme.'),
  design_system_id: z.string().optional().describe('Use a saved design system (from create_design_system) so this design matches others.'),
  reference_asset_id: z.string().optional().describe('Asset id of a screenshot/design to take visual inspiration (palette, tone) from.'),
};
export const asyncFlag = z.boolean().optional().describe('Return immediately with a task_id and poll get_task_status. Default false (wait for the result).');
export const seed = z.number().int().optional().describe('Seed for deterministic output. Same inputs + seed = same design.');

// ---- task runner
interface Job { engine: Engine; task: Task; run: (signal: AbortSignal) => Promise<ToolOutput>; }
const controllers = new Map<string, AbortController>();
const queue: Job[] = [];
let running = 0;
const CONCURRENCY = Number(process.env.ADI_TASK_CONCURRENCY ?? 2);

function pump() {
  while (running < CONCURRENCY && queue.length) {
    const job = queue.shift()!;
    const ac = controllers.get(job.task.id);
    if (!ac || ac.signal.aborted) continue;
    running++;
    // Each job runs on the engine that queued it (several engines can share this process).
    void execute(job.engine, job.task, job.run, ac).catch(() => undefined).finally(() => { running--; pump(); });
  }
}
const emit = (engine: Engine, task: Task) => engine.events.emit('task', task);
const errJson = (e: unknown) => (e instanceof AdiError ? e.toJSON() : { code: 'internal', message: (e as Error)?.message ?? 'Unexpected error' });

async function execute(engine: Engine, task: Task, run: (signal: AbortSignal) => Promise<ToolOutput>, ac: AbortController): Promise<ToolOutput> {
  emit(engine, await engine.store.updateTask(task.id, { status: 'running', progress: 0.05 }));
  try {
    const out = await run(ac.signal);
    ac.signal.throwIfAborted();
    emit(engine, await engine.store.updateTask(task.id, { status: 'succeeded', progress: 1, result: out.data, ...(out.designId ? { designId: out.designId } : {}) }));
    return out;
  } catch (e) {
    const cancelled = ac.signal.aborted;
    emit(engine, await engine.store.updateTask(task.id, cancelled ? { status: 'cancelled', message: 'Cancelled.' } : { status: 'failed', error: errJson(e) as Task['error'] }));
    throw cancelled ? new AdiError('cancelled', 'The task was cancelled.') : e;
  } finally { controllers.delete(task.id); }
}

export function cancelTask(taskId: string): boolean {
  const ac = controllers.get(taskId);
  if (!ac) return false;
  ac.abort();
  return true;
}

function validate(tool: ToolDef, raw: unknown): Record<string, unknown> {
  const schema = z.object(tool.shape).strict();
  const r = schema.safeParse(raw ?? {});
  if (r.success) return r.data as Record<string, unknown>;
  const problems = r.error.issues.slice(0, 8).map((i) => {
    if (i.code === 'unrecognized_keys') return `unknown parameter(s): ${i.keys.join(', ')}`;
    return `${i.path.join('.') || '(root)'}: ${i.message}`;
  });
  throw new AdiError('invalid_input', `Invalid input for ${tool.name}: ${problems.join('; ')}.`, { hint: `Accepted parameters: ${Object.keys(tool.shape).join(', ')}.`, details: r.error.issues.slice(0, 8) });
}

/**
 * Single entry point used by MCP, REST and tests: validates input, records task history and usage,
 * and runs long tools in the background when `async: true`.
 */
export async function runTool(engine: Engine, tools: Map<string, ToolDef>, name: string, raw: unknown, ctx: Ctx): Promise<ToolOutput> {
  const tool = tools.get(name);
  if (!tool) throw new AdiError('not_found', `Unknown tool "${name}".`, { hint: `Available tools: ${[...tools.keys()].join(', ')}.` });
  const started = Date.now();
  let ok = false;
  try {
    const input = validate(tool, raw);
    if (tool.readOnly) { const out = await tool.handler(engine, ctx, input); ok = true; return out; }
    const { async: background, ...rest } = input as { async?: boolean };
    const task = await engine.store.createTask({ projectId: ctx.projectId, tool: name, input: redact(rest) });
    const ac = new AbortController();
    controllers.set(task.id, ac);
    if (ctx.signal) ctx.signal.addEventListener('abort', () => ac.abort(), { once: true });
    const run = (signal: AbortSignal) => tool.handler(engine, {
      ...ctx, signal,
      progress: (fraction, message) => { void engine.store.updateTask(task.id, { progress: Math.min(0.99, fraction), ...(message ? { message } : {}) }).then((t) => emit(engine, t)).catch(() => undefined); },
    }, input);
    if (background && tool.longRunning) {
      const job: Job = { engine, task, run };
      queue.push(job);
      // Cancelled while still waiting: it will never reach execute(), so settle it here.
      ac.signal.addEventListener('abort', () => {
        const at = queue.indexOf(job);
        if (at < 0) return;
        queue.splice(at, 1);
        controllers.delete(task.id);
        void engine.store.updateTask(task.id, { status: 'cancelled', message: 'Cancelled before it started.' }).then((t) => emit(engine, t)).catch(() => undefined);
      }, { once: true });
      emit(engine, task);
      pump();
      ok = true;
      return { data: { task_id: task.id, status: 'queued', tool: name, poll_with: 'get_task_status', message: 'Task queued. Call get_task_status with this task_id until status is "succeeded".' } };
    }
    const out = await execute(engine, task, run, ac);
    ok = true;
    return { ...out, data: { ...out.data, task_id: task.id } };
  } finally {
    void engine.store.recordUsage({ projectId: ctx.projectId, apiKeyId: ctx.apiKeyId, tool: name, ok, durationMs: Date.now() - started });
  }
}

/** Keep task history small and free of binary payloads. */
function redact(v: unknown): unknown {
  if (typeof v === 'string') return v.length > 600 ? `${v.slice(0, 200)}… (${v.length} chars)` : v;
  if (Array.isArray(v)) return v.slice(0, 50).map(redact);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, redact(x)]));
  return v;
}
