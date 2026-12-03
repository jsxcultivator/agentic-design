#!/usr/bin/env node
/**
 * ADI MCP server over stdio.
 *
 *   Local mode (default): runs the whole design engine in this process. No server, no API key.
 *     Data lives in ADI_DATA_DIR (default ~/.adi).
 *   Remote mode: set ADI_API_URL and ADI_API_KEY to forward to a hosted ADI API.
 *
 * stdout is reserved for the MCP protocol; all logging goes to stderr.
 */
import os from 'node:os';
import path from 'node:path';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { DEFAULT_PROJECT_ID, Engine } from '@adi/design-engine';
import { createMcpServer, createProxyServer } from './index.ts';

const log = (...a: unknown[]) => process.stderr.write(`[adi-mcp] ${a.join(' ')}\n`);

async function main() {
  const transport = new StdioServerTransport();
  if (process.env.ADI_API_URL) {
    if (!process.env.ADI_API_KEY) { log('ADI_API_URL is set but ADI_API_KEY is missing.'); process.exit(1); }
    await createProxyServer(process.env.ADI_API_URL, process.env.ADI_API_KEY, process.env.ADI_PROJECT).connect(transport);
    log(`remote mode -> ${process.env.ADI_API_URL}`);
    return;
  }
  const dataDir = process.env.ADI_DATA_DIR ?? path.join(os.homedir(), '.adi');
  const projectId = process.env.ADI_PROJECT ?? DEFAULT_PROJECT_ID;
  // Answer the MCP handshake immediately; the database starts in the background (a first run takes a while).
  const starting = Engine.create({ dataDir, allowLocalPaths: true }).then(async (engine) => { await engine.store.getProject(projectId); return engine; });
  starting.then(() => log('engine ready'), (e) => log('engine failed to start:', e?.message ?? e));
  await createMcpServer(() => starting, () => ({ projectId })).connect(transport);
  log(`local mode, data in ${dataDir}`);
  const stop = async () => { await starting.then((engine) => engine.close()).catch(() => undefined); process.exit(0); };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
  process.stdin.on('close', stop);
}
main().catch((e) => { log('fatal:', e?.stack ?? e); process.exit(1); });
