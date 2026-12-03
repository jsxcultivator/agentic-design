/**
 * Agent workflow demo.
 *
 * Connects to the ADI MCP server exactly as an agent would (MCP client over stdio, separate
 * process) and produces three deliverables in examples/output/:
 *   1. a social media graphic            -> PNG, SVG, PDF
 *   2. a premium SaaS landing page       -> React project, HTML, desktop + mobile screenshots
 *   3. a multi-screen banking app        -> board of all screens, per-screen PNG, React project
 *
 * Every step goes through tools; the script never touches engine internals.
 * Run with: pnpm demo
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, 'output');
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'adi-demo-'));
type R = { isError?: boolean; content: { type: string; text?: string; data?: string }[]; structuredContent?: Record<string, any> };

const client = new Client({ name: 'adi-demo-agent', version: '1.0.0' });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(here, '..', 'apps', 'mcp-server', 'bin', 'adi-mcp.mjs')], env: { ...process.env, ADI_DATA_DIR: dataDir } as Record<string, string>, stderr: 'inherit' }));

const log = (s: string) => console.log(s);
const summary: Record<string, unknown>[] = [];
async function tool(name: string, args: Record<string, unknown>) {
  const t = Date.now();
  const r = (await client.callTool({ name, arguments: args }, undefined, { timeout: 300_000 })) as R;
  if (r.isError) throw new Error(`${name} failed: ${r.content[0]?.text}`);
  log(`   ${name}  (${Date.now() - t} ms, ${r.content.filter((c) => c.type === 'image').length} image(s) returned)`);
  return r.structuredContent!;
}
/** Copy a file the server produced into the output folder and record it. */
function keep(from: string, to: string) {
  const dest = path.join(out, to);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(from, dest);
  log(`   -> examples/output/${to}  (${(fs.statSync(dest).size / 1024).toFixed(0)} KB)`);
  return dest;
}
async function exportTo(designId: string, format: string, to: string, extra: Record<string, unknown> = {}) {
  const r = await tool('export_design', { design_id: designId, format, ...extra });
  return keep(r.path, to);
}
/** Inspect; if anything fails, let the engine apply its suggested fixes and inspect again. */
async function review(designId: string) {
  let report = await tool('inspect_design', { design_id: designId });
  if (!report.passed) report = await tool('inspect_design', { design_id: designId, auto_fix: true });
  log(`   inspection: score ${report.score}, ${report.counts.error} error(s), ${report.counts.warning} warning(s)`);
  return { score: report.score, passed: report.passed, counts: report.counts, issues: (report.issues as { code: string; severity: string; message: string }[]).map((i) => `${i.severity} ${i.code}: ${i.message}`) };
}

try {
  const { tools } = await client.listTools();
  log(`Connected to ${client.getServerVersion()?.name}: ${tools.length} tools available.\n`);
  // Clear previous deliverables (only the folders this script owns).
  for (const dir of ['social', 'landing', 'mobile']) {
    const full = path.join(out, dir);
    // Empty the folder rather than removing it: on Windows a folder that another program has open cannot be deleted.
    for (const f of fs.existsSync(full) ? fs.readdirSync(full) : []) fs.rmSync(path.join(full, f), { recursive: true, force: true });
  }

  // ---------------------------------------------------------------- 1. social media graphic
  log('1. Social media graphic');
  const post = await tool('create_graphic', {
    type: 'instagram_post', dimensions: { width: 1080, height: 1350 },
    description: 'A premium promotional graphic for a technology brand',
    style: 'modern, bold, editorial',
    content: { brand: 'Lumen', eyebrow: 'New release', headline: 'See every signal sooner', subheadline: 'Lumen 3 turns raw product data into answers your whole team can act on.', cta: 'Start free' },
  });
  // A small, targeted edit: the agent changes one element instead of regenerating the design.
  await tool('edit_graphic', { design_id: post.design_id, operations: [{ op: 'update_element', where: { role: 'cta' }, props: { text: 'Try Lumen 3 free' } }] });
  const postReview = await review(post.design_id);
  await exportTo(post.design_id, 'png', 'social/lumen-instagram.png');
  await exportTo(post.design_id, 'svg', 'social/lumen-instagram.svg');
  await exportTo(post.design_id, 'pdf', 'social/lumen-instagram.pdf');
  summary.push({ deliverable: 'social media graphic', design_id: post.design_id, layout: post.layout, theme: post.theme?.name, inspection: postReview });

  // ---------------------------------------------------------------- 2. SaaS landing page
  log('\n2. SaaS landing page');
  const page = await tool('create_ui_design', {
    type: 'landing_page',
    description: 'A premium SaaS landing page for an AI analytics product',
    style: 'minimal, editorial, sophisticated',
    sections: ['hero', 'features', 'testimonials', 'pricing', 'faq', 'footer'],
    responsive: true, brand: 'Lumen',
  });
  const hero = page.screens[0].blocks.find((b: { type: string }) => b.type === 'hero');
  await tool('edit_ui_component', { design_id: page.design_id, operations: [{ op: 'set_prop', block_id: hero.block_id, path: 'headline', value: 'Answers before the meeting ends' }] });
  const shots = await tool('take_design_screenshot', { design_id: page.design_id, viewports: ['desktop', 'mobile'] });
  for (const s of shots.screenshots as { path: string; viewport: { name: string } }[]) keep(s.path, `landing/lumen-${s.viewport.name}.png`);
  const pageReview = await review(page.design_id);
  await exportTo(page.design_id, 'react', 'landing/lumen-react.zip');
  await exportTo(page.design_id, 'html', 'landing/lumen.html');
  await exportTo(page.design_id, 'tokens', 'landing/lumen-tokens.zip');
  summary.push({ deliverable: 'SaaS landing page', design_id: page.design_id, theme: page.theme?.name, sections: page.screens[0].blocks.map((b: { type: string }) => b.type), inspection: pageReview });

  // ---------------------------------------------------------------- 3. multi-screen mobile app
  log('\n3. Multi-screen mobile app');
  const system = await tool('create_design_system', { name: 'Kite', style: 'fintech trust', palette: ['#0B5FFF', '#FFB020'] });
  const app = await tool('create_mobile_app_design', {
    description: 'A banking application', brand: 'Kite', design_system_id: system.design_system_id,
    screens: ['Onboarding', 'Login', 'Registration', 'Home dashboard', 'Transaction history', 'Transaction details', 'Cards', 'Transfers', 'Profile', 'Settings'],
  });
  keep(app.previews[0].path, 'mobile/kite-all-screens.png');
  for (const name of ['Home', 'Cards', 'Transfer']) {
    const screen = app.screens.find((s: { name: string }) => s.name === name);
    const r = await tool('take_design_screenshot', { design_id: app.design_id, screen_id: screen.screen_id });
    keep(r.screenshots[0].path, `mobile/kite-${name.toLowerCase()}.png`);
  }
  const appReview = await review(app.design_id);
  await exportTo(app.design_id, 'react', 'mobile/kite-react.zip');
  summary.push({ deliverable: 'mobile application', design_id: app.design_id, design_system_id: system.design_system_id, screens: app.screens.map((s: { name: string }) => s.name), inspection: appReview });

  fs.writeFileSync(path.join(out, 'summary.json'), JSON.stringify(summary, null, 2));
  log('\nDone. Summary written to examples/output/summary.json');
} finally {
  await client.close().catch(() => undefined);
  fs.rmSync(dataDir, { recursive: true, force: true });
}
