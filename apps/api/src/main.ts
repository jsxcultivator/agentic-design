import { serve } from '@hono/node-server';
import { Engine } from '@adi/design-engine';
import { createApp } from './app.ts';

const port = Number(process.env.PORT ?? process.env.ADI_PORT ?? 8787);
const host = process.env.ADI_HOST ?? '0.0.0.0';
const log = (level: string, msg: string, extra: Record<string, unknown> = {}) => process.stdout.write(`${JSON.stringify({ t: new Date().toISOString(), level, msg, ...extra })}\n`);

const engine = await Engine.create({ publicBaseUrl: process.env.ADI_PUBLIC_URL ?? `http://localhost:${port}` });
const adminKey = await engine.bootstrapAdminKey();
if (process.env.NODE_ENV === 'production' && !process.env.ADI_SECRET) log('warn', 'ADI_SECRET is not set; a generated secret stored in the data directory is being used. Set ADI_SECRET explicitly in production.');
const server = serve({ fetch: createApp(engine).fetch, port, hostname: host });
log('info', 'ADI API listening', { url: `http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`, mcp: `http://localhost:${port}/mcp`, database: process.env.DATABASE_URL ? 'postgres' : 'pglite (embedded)', storage: engine.storage.kind, redis: !!process.env.REDIS_URL });
if (adminKey) process.stderr.write(`\n  Admin API key (shown once, also saved to ${engine.config.dataDir}/admin-key.txt):\n\n    ${adminKey}\n\n`);

const shutdown = async (signal: string) => {
  log('info', `received ${signal}, shutting down`);
  server.close();
  await engine.close();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('unhandledRejection', (e) => log('error', 'unhandled rejection', { error: String((e as Error)?.stack ?? e) }));
