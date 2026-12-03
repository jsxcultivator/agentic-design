/**
 * Builds the static showcase in site/ (deployed to GitHub Pages).
 * Every image and snippet on the page comes from real tool calls made here, through the same
 * runTool() entry point that MCP and REST use. Run: node_modules/.bin/tsx scripts/build-site.ts
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { DEFAULT_PROJECT_ID, Engine, runTool, toolCatalog } from '@adi/design-engine';
import { closeBrowser } from '@adi/renderer';

const site = path.resolve('site');
const assets = path.join(site, 'assets');
fs.mkdirSync(assets, { recursive: true });
for (const f of fs.readdirSync(assets)) fs.rmSync(path.join(assets, f), { recursive: true, force: true });

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'adi-site-'));
const engine = await Engine.create({ memoryDb: true, dataDir, allowLocalPaths: true, env: {} });
const ctx = { projectId: DEFAULT_PROJECT_ID };
type Out = Record<string, any>;
const call = async (tool: string, args: Record<string, unknown>) => { const t = Date.now(); const r = await runTool(engine, tool, args, ctx); return { data: r.data as Out, ms: Date.now() - t }; };
async function webp(from: string, name: string, maxWidth: number) {
  const img = sharp(from).resize({ width: maxWidth, withoutEnlargement: true });
  const info = await img.webp({ quality: 86 }).toFile(path.join(assets, `${name}.webp`));
  return { src: `assets/${name}.webp`, width: info.width, height: info.height };
}

interface Example { id: string; kind: 'graphic' | 'ui'; title: string; tool: string; args: Record<string, unknown>; image: { src: string; width: number; height: number }; ms: number; facts: string[] }
const examples: Example[] = [];

async function graphic(id: string, title: string, tool: string, args: Record<string, unknown>, artboard = 0) {
  const { data, ms } = await call(tool, args);
  const image = await webp(data.previews[artboard].path, id, 1200);
  const ab = data.artboards[artboard];
  examples.push({ id, kind: 'graphic', title, tool, args, image, ms, facts: [`${ab.width} x ${ab.height}`, `${ab.elements ?? data.artboards.length} ${ab.elements ? 'editable elements' : 'artboards'}`, ...(data.layout ? [`layout: ${data.layout}`] : []), `theme: ${data.theme.name}`] });
  console.log(`  ${id} (${tool}, ${ms} ms)`);
  return data;
}

console.log('graphics');
const post = await graphic('instagram-post', 'Instagram post', 'create_graphic', {
  type: 'instagram_post', description: 'A premium promotional graphic for a technology brand', style: 'modern, bold, editorial',
  content: { brand: 'Lumen', eyebrow: 'New release', headline: 'See every signal sooner', subheadline: 'Lumen 3 turns raw product data into answers your whole team can act on.', cta: 'Start free' },
});
await graphic('poster', 'Poster', 'create_poster', { description: 'Jazz festival poster for Blue Note Lisbon', style: 'retro vintage', content: { headline: 'Blue Note Lisbon', subheadline: 'Three nights of live jazz on the river', eyebrow: 'Summer sessions', date: 'June 12 to 14' } });
await graphic('logo', 'Logo system', 'create_logo', { name: 'Northwind', tagline: 'Analytics for humans', style: 'minimal' });
await graphic('banner', 'Web banner', 'create_banner', { description: 'Summer sale banner for Solstice outdoor gear', style: 'sport energy', content: { headline: 'Summer sale: up to 40% off', cta: 'Shop now', brand: 'Solstice' } });
await graphic('advertisement', 'Advertisement', 'create_advertisement', { description: 'Launch ad for Aurum, a private members card', style: 'luxury gold', content: { headline: 'Membership has its moments', subheadline: 'Aurum opens doors in 140 cities.', cta: 'Request an invitation', brand: 'Aurum' } });
await graphic('slide', 'Presentation slide', 'create_presentation_slide', { title: 'Q3 in three numbers', bullets: ['Revenue grew 38%', 'Net retention reached 124%', 'Payback fell to 9 months'], stat: '38%', brand: 'Northwind', style: 'swiss poster' });
await graphic('illustration', 'Illustration', 'create_illustration', { description: 'Calm abstract landscape at dusk for a wellness app', style: 'organic wellness', dimensions: { width: 1600, height: 1000 } });

// The inspect -> fix loop, on a deliberately broken copy of the first graphic.
const copy = (await call('duplicate_design', { design_id: post.design_id })).data;
const full = (await call('get_design', { design_id: copy.design_id, detail: 'full' })).data.document;
const sub = full.artboards[0].elements.find((e: Out) => e.role === 'subheadline');
const breakArgs = { design_id: copy.design_id, render: false, operations: [{ op: 'update_element', id: sub.id, props: { fill: full.artboards[0].background } }, { op: 'transform_element', id: sub.id, x: 700 }] };
await call('edit_graphic', breakArgs);
const report = (await call('inspect_design', { design_id: copy.design_id })).data;
const fixed = (await call('inspect_design', { design_id: copy.design_id, auto_fix: true })).data;
const inspection = {
  broke: breakArgs.operations,
  before: { score: report.score, passed: report.passed, issues: report.issues.slice(0, 4).map((i: Out) => ({ code: i.code, severity: i.severity, message: i.message, elementId: i.elementId, fix: i.fix })) },
  after: { score: fixed.score, passed: fixed.passed, applied: fixed.auto_fix?.applied, errors: fixed.counts.error },
};

console.log('interfaces');
async function ui(id: string, title: string, tool: string, args: Record<string, unknown>, shot: 'screenshot' | 'board') {
  const { data, ms } = await call(tool, args);
  let from: string;
  if (shot === 'board') from = data.previews[0].path;
  else from = (await call('take_design_screenshot', { design_id: data.design_id, viewports: ['desktop'] })).data.screenshots[0].path;
  const image = await webp(from, id, 1440);
  const blocks = data.screens.reduce((n: number, s: Out) => n + s.blocks.length, 0);
  examples.push({ id, kind: 'ui', title, tool, args, image, ms, facts: [`${data.screens.length} ${data.screens.length === 1 ? 'screen' : 'screens'}`, `${blocks} blocks`, `theme: ${data.theme.name}`, 'exports to React + Tailwind'] });
  console.log(`  ${id} (${tool}, ${ms} ms)`);
  return data;
}
const landing = await ui('landing-page', 'SaaS landing page', 'create_ui_design', { type: 'landing_page', description: 'A premium SaaS landing page for an AI analytics product', style: 'minimal, editorial, sophisticated', sections: ['hero', 'features', 'testimonials', 'pricing', 'faq', 'footer'], responsive: true, brand: 'Lumen' }, 'screenshot');
await ui('dashboard', 'Analytics dashboard', 'create_dashboard_design', { description: 'Analytics dashboard for a SaaS product', variant: 'analytics', brand: 'Lumen' }, 'screenshot');
await ui('mobile-app', 'Banking app, ten screens', 'create_mobile_app_design', { description: 'A banking application', brand: 'Kite', style: 'fintech trust', palette: ['#0B5FFF', '#FFB020'], screens: ['Onboarding', 'Login', 'Registration', 'Home dashboard', 'Transaction history', 'Transaction details', 'Cards', 'Transfers', 'Profile', 'Settings'] }, 'board');

// The landing page as the engine exports it: one self-contained HTML file, shown live in an iframe.
const html = (await call('export_design', { design_id: landing.design_id, format: 'html' })).data;
fs.copyFileSync(html.path, path.join(assets, 'landing-page.html'));
const react = (await call('export_design', { design_id: landing.design_id, format: 'react', inline: true })).data;
const reactFiles = Object.keys(react.source_files).sort();
const sample = 'src/screens/LandingPagePage.tsx';

const tools = toolCatalog().map((t) => ({ name: t.name, group: t.group, summary: t.description.split(/(?<=\.)\s/)[0] }));
const data = { generatedAt: new Date().toISOString().slice(0, 10), examples, inspection, react: { files: reactFiles, sample, source: react.source_files[sample] }, tools };
fs.writeFileSync(path.join(site, 'data.js'), `// Generated by scripts/build-site.ts from real tool calls. Do not edit.\nwindow.ADI_DEMO = ${JSON.stringify(data, null, 1)};\n`);

// Brand files and fonts the page needs.
for (const f of ['logo.svg', 'logo.png', 'banner.png']) fs.copyFileSync(path.resolve('docs/brand', f), path.join(assets, f));
const fonts = path.join(site, 'fonts');
fs.mkdirSync(fonts, { recursive: true });
const pkgDir = (pkg: string) => path.dirname(fs.realpathSync(path.resolve('packages/graphics-engine/node_modules', pkg, 'package.json')));
for (const [pkg, file] of [['@fontsource/inter', 'inter-latin-400-normal.woff2'], ['@fontsource/inter', 'inter-latin-500-normal.woff2'], ['@fontsource/inter', 'inter-latin-600-normal.woff2'], ['@fontsource/inter', 'inter-latin-700-normal.woff2'], ['@fontsource/jetbrains-mono', 'jetbrains-mono-latin-400-normal.woff2']] as const) fs.copyFileSync(path.join(pkgDir(pkg), 'files', file), path.join(fonts, file));

await closeBrowser();
await engine.close();
fs.rmSync(dataDir, { recursive: true, force: true });
const size = fs.readdirSync(assets).reduce((n, f) => n + fs.statSync(path.join(assets, f)).size, 0);
console.log(`site/ built: ${examples.length} examples, ${tools.length} tools, assets ${(size / 1048576).toFixed(1)} MB`);
