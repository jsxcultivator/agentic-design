import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { CallToolRequestSchema, ListToolsRequestSchema, type CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { AdiError } from '@adi/shared';
import { TOOLS, runTool, toolCatalog, type Ctx, type Engine, type ToolOutput } from '@adi/design-engine';

export const SERVER_INFO = { name: 'adi-design', title: 'Agentic Design Infrastructure', version: '0.1.0' };

export const INSTRUCTIONS = `ADI is a design engine for agents: it turns briefs into real, editable graphics and user interfaces and shows you the rendered result.

How to work:
1. CREATE with one call: create_graphic / create_social_media_design / create_poster / create_logo ... for graphics, create_ui_design / create_landing_page / create_dashboard_design / create_mobile_app_design for interfaces. Pass the exact words you want in \`content\`; describe the look in \`style\`. You get a design_id and a rendered image.
2. LOOK at the returned image. Then call inspect_design for a machine-readable quality report (overflow, contrast, alignment, responsiveness).
3. REFINE with small edits, never by regenerating: edit_graphic (elements) or edit_ui_component (blocks, theme). get_design detail="outline" lists ids to target. update_design can undo.
4. EXPORT with export_design (png, jpeg, svg, pdf for graphics; react, html, tailwind, tokens for UI).

Consistency: create_design_system once, then pass design_system_id to every create call.
Discovery: get_design_capabilities lists types, layouts, themes, fonts and blocks. search_assets finds icons, fonts and imported images.
Long jobs: pass async=true and poll get_task_status.`;

export function toCallResult(out: ToolOutput): CallToolResult {
  return {
    content: [
      { type: 'text', text: JSON.stringify(out.data, null, 2) },
      ...(out.images ?? []).map((im) => ({ type: 'image' as const, data: im.data.toString('base64'), mimeType: im.mime })),
    ],
    structuredContent: out.data,
  };
}
export function toErrorResult(e: unknown): CallToolResult {
  const err = e instanceof AdiError ? e.toJSON() : { code: 'internal', message: (e as Error)?.message ?? 'Unexpected error', hint: 'Retry; if it persists check the server logs.' };
  return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: err }, null, 2) }], structuredContent: { error: err } };
}

/**
 * MCP server backed directly by an engine instance. `ctx` is resolved per call so an HTTP
 * deployment can bind each session to the project of its API key.
 *
 * Built on the low-level Server on purpose: arguments are validated by runTool (the same path
 * REST uses), so agents get ADI's structured errors with a recovery hint instead of the SDK's
 * generic "Input validation error" text.
 */
export function createMcpServer(engine: Engine | (() => Promise<Engine>), ctx: () => Ctx | Promise<Ctx>): Server {
  // The engine may still be starting (database init): discovery answers at once, the first call waits for it.
  const ready = typeof engine === 'function' ? engine : () => Promise.resolve(engine);
  const server = new Server(SERVER_INFO, { instructions: INSTRUCTIONS, capabilities: { tools: {} } });
  const byName = new Map(TOOLS.map((t) => [t.name, t]));
  const listed = toolCatalog().map((t) => {
    const def = byName.get(t.name)!;
    return {
      name: t.name, title: t.title, description: t.description, inputSchema: t.input_schema as { type: 'object' },
      annotations: { title: t.title, readOnlyHint: !!def.readOnly && t.name !== 'cancel_task', destructiveHint: !!def.destructive, idempotentHint: !!def.readOnly, openWorldHint: ['import_asset', 'analyze_design_reference', 'remove_image_background'].includes(t.name) },
    };
  });
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: listed }));
  server.setRequestHandler(CallToolRequestSchema, async (req, extra) => {
    try { return toCallResult(await runTool(await ready(), req.params.name, (req.params.arguments ?? {}) as Record<string, unknown>, { ...(await ctx()), signal: extra.signal })); }
    catch (e) { return toErrorResult(e); }
  });
  return server;
}

/**
 * MCP server that forwards every call to a remote ADI REST API. Lets a local stdio client
 * (Hermes, Claude Code, Cursor, ...) use a hosted ADI instance with just a URL and API key.
 */
export function createProxyServer(apiUrl: string, apiKey: string, project?: string): Server {
  const base = apiUrl.replace(/\/$/, '');
  const headers = { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json', ...(project ? { 'x-adi-project': project } : {}) };
  const server = new Server(SERVER_INFO, { instructions: INSTRUCTIONS, capabilities: { tools: {} } });
  let cache: { name: string; title: string; description: string; input_schema: Record<string, unknown>; read_only: boolean }[] | null = null;
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    if (!cache) {
      const res = await fetch(`${base}/v1/tools`, { headers });
      if (!res.ok) throw new Error(`ADI API responded ${res.status} to /v1/tools. Check ADI_API_URL and ADI_API_KEY.`);
      cache = ((await res.json()) as { tools: NonNullable<typeof cache> }).tools;
    }
    return { tools: cache.map((t) => ({ name: t.name, title: t.title, description: t.description, inputSchema: t.input_schema as { type: 'object' }, annotations: { title: t.title, readOnlyHint: t.read_only } })) };
  });
  server.setRequestHandler(CallToolRequestSchema, async (req, extra) => {
    try {
      const res = await fetch(`${base}/v1/tools/${encodeURIComponent(req.params.name)}?images=inline`, { method: 'POST', headers, body: JSON.stringify(req.params.arguments ?? {}), signal: extra.signal });
      const body = (await res.json()) as { ok: boolean; result?: Record<string, unknown>; images?: { mime: string; data_base64: string }[]; error?: { code: string; message: string; hint?: string } };
      if (!body.ok) return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error: body.error }, null, 2) }], structuredContent: { error: body.error } };
      return { content: [{ type: 'text', text: JSON.stringify(body.result, null, 2) }, ...(body.images ?? []).map((im) => ({ type: 'image' as const, data: im.data_base64, mimeType: im.mime }))], structuredContent: body.result };
    } catch (e) { return toErrorResult(new AdiError('provider_unavailable', `Could not reach the ADI API at ${base}: ${(e as Error).message}`, { hint: 'Check ADI_API_URL and that the server is running.' })); }
  });
  return server;
}
