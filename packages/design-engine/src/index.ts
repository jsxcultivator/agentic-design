import { zodToJsonSchema } from 'zod-to-json-schema';
import { z } from 'zod';
import { graphicTools } from './tools-graphic.ts';
import { uiTools } from './tools-ui.ts';
import { generalTools } from './tools-general.ts';
import { runTool as run, type ToolDef } from './tooling.ts';
import type { Ctx, Engine, ToolOutput } from './engine.ts';

export * from './engine.ts';
export * from './store.ts';
export * from './db.ts';
export * from './providers.ts';
export * from './ratelimit.ts';
export { cancelTask, type ToolDef } from './tooling.ts';

const ORDER = ['graphic', 'ui', 'general'];
/** Every tool exposed to agents, in a stable order. MCP, REST and the dashboard all read this one list. */
export const TOOLS: ToolDef[] = [...graphicTools, ...uiTools, ...generalTools].sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group));
export const TOOL_MAP = new Map(TOOLS.map((t) => [t.name, t]));

export const runTool = (engine: Engine, name: string, input: unknown, ctx: Ctx): Promise<ToolOutput> => run(engine, TOOL_MAP, name, input, ctx);

export function toolCatalog() {
  return TOOLS.map((t) => ({ name: t.name, title: t.title, group: t.group, description: t.description, read_only: !!t.readOnly, supports_async: !!t.longRunning, input_schema: zodToJsonSchema(z.object(t.shape).strict(), { target: 'jsonSchema7', $refStrategy: 'none' }) }));
}
