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
// ---- one recorded agent session: create, then three small edits. Each step keeps its call and its render.
type Step = { tool: string; args: Record<string, unknown>; image: { src: string; width: number; height: number }; ms: number; says: string; version: number };
const session: Step[] = [];
const createArgs = {
  type: 'instagram_post', description: 'A premium promotional graphic for a technology brand', style: 'modern, bold, editorial',
  content: { brand: 'Lumen', eyebrow: 'New release', headline: 'See every signal sooner', subheadline: 'Lumen 3 turns raw product data into answers your whole team can act on.', cta: 'Start free' },
};
const created = await call('create_graphic', createArgs);
const post = created.data;
const id = post.design_id as string;
session.push({ tool: 'create_graphic', args: createArgs, image: await webp(post.previews[0].path, 'session-1', 1080), ms: created.ms, says: 'Compose the post from a brief', version: post.version });
console.log(`  session 1 create_graphic (${created.ms} ms)`);

// The document the agent now holds: every element with its role, box and type properties.
const doc = (await call('get_design', { design_id: id, detail: 'full' })).data.document;
const ab0 = doc.artboards[0];
const layers: Out[] = [];
(function walk(els: Out[], depth: number) {
  for (const e of [...els].reverse()) {
    layers.push({ id: e.id, type: e.type, role: e.role ?? null, name: e.name ?? e.role ?? e.type, depth, x: Math.round(e.x), y: Math.round(e.y), w: Math.round(e.width), h: Math.round(e.height),
      ...(e.type === 'text' ? { text: e.text, fontFamily: e.fontFamily, fontSize: Math.round(e.fontSize), fontWeight: e.fontWeight } : {}), ...(typeof e.fill === 'string' ? { fill: e.fill } : e.fill ? { fill: `${e.fill.type} gradient` } : {}), ...(e.opacity !== undefined ? { opacity: e.opacity } : {}) });
    if (e.type === 'group') walk(e.children, depth + 1);
  }
})(ab0.elements, 0);
const artboard = { name: ab0.name, width: ab0.width, height: ab0.height, background: typeof ab0.background === 'string' ? ab0.background : 'gradient' };

async function step(n: number, tool: string, args: Record<string, unknown>, says: string, preview: (d: Out) => string) {
  const r = await call(tool, args);
  session.push({ tool, args, image: await webp(preview(r.data), `session-${n}`, 1080), ms: r.ms, says, version: r.data.version });
  console.log(`  session ${n} ${tool} (${r.ms} ms)`);
  return r.data;
}
await step(2, 'edit_graphic', { design_id: id, operations: [{ op: 'update_element', where: { role: 'headline' }, props: { text: 'Know before the meeting ends' } }, { op: 'update_element', where: { role: 'cta' }, props: { text: 'Try Lumen 3 free' } }] }, 'Rewrite two elements, nothing else moves', (d) => d.previews[0].path);
await step(3, 'update_design', { design_id: id, theme: { palette: ['#FF5A1F', '#FFD9C7'], fonts: { display: 'Bricolage Grotesque' } } }, 'Re-theme: new palette and display face', (d) => d.previews[0].path);
await step(4, 'resize_design', { design_id: id, type: 'instagram_story', as_new_artboard: true }, 'Add a story-sized artboard for the same design', (d) => d.previews[d.previews.length - 1].path);

await graphic('poster', 'Poster', 'create_poster', { description: 'Jazz festival poster for Blue Note Lisbon', style: 'retro vintage', content: { headline: 'Blue Note Lisbon', subheadline: 'Three nights of live jazz on the river', eyebrow: 'Summer sessions', date: 'June 12 to 14' } });
await graphic('logo', 'Logo system', 'create_logo', { name: 'Northwind', tagline: 'Analytics for humans', style: 'minimal' });
await graphic('banner', 'Web banner', 'create_banner', { description: 'Summer sale banner for Solstice outdoor gear', style: 'sport energy', content: { headline: 'Summer sale: up to 40% off', cta: 'Shop now', brand: 'Solstice' } });
await graphic('advertisement', 'Advertisement', 'create_advertisement', { description: 'Launch ad for Aurum, a private members card', style: 'luxury gold', content: { headline: 'Membership has its moments', subheadline: 'Aurum opens doors in 140 cities.', cta: 'Request an invitation', brand: 'Aurum' } });
await graphic('slide', 'Presentation slide', 'create_presentation_slide', { title: 'Q3 in three numbers', bullets: ['Revenue grew 38%', 'Net retention reached 124%', 'Payback fell to 9 months'], stat: '38%', brand: 'Northwind', style: 'swiss poster' });
await graphic('illustration', 'Illustration', 'create_illustration', { description: 'Calm abstract landscape at dusk for a wellness app', style: 'organic wellness', dimensions: { width: 1600, height: 1000 } });

// The inspect -> fix loop, on a deliberately broken second copy of the same brief.
const copy = (await call('create_graphic', createArgs)).data;
const full = (await call('get_design', { design_id: copy.design_id, detail: 'full' })).data.document;
const sub = full.artboards[0].elements.find((e: Out) => e.role === 'subheadline');
const breakArgs = { design_id: copy.design_id, operations: [{ op: 'update_element', id: sub.id, props: { fill: full.artboards[0].background } }, { op: 'transform_element', id: sub.id, x: 700 }] };
const broken = (await call('edit_graphic', breakArgs)).data;
const brokenImage = await webp(broken.previews[0].path, 'inspect-before', 720);
const report = (await call('inspect_design', { design_id: copy.design_id })).data;
const fixed = (await call('inspect_design', { design_id: copy.design_id, auto_fix: true })).data;
const fixedImage = await webp((await call('render_design', { design_id: copy.design_id })).data.previews[0].path, 'inspect-after', 720);
const inspection = {
  broke: breakArgs.operations,
  before: { score: report.score, passed: report.passed, image: brokenImage, issues: report.issues.slice(0, 4).map((i: Out) => ({ code: i.code, severity: i.severity, message: i.message, elementId: i.elementId, fix: i.fix })) },
  after: { score: fixed.score, passed: fixed.passed, image: fixedImage, applied: fixed.auto_fix?.applied, errors: fixed.counts.error },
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
const data = { generatedAt: new Date().toISOString().slice(0, 10), session, artboard, layers, examples, inspection, react: { files: reactFiles, sample, source: react.source_files[sample] }, tools };
fs.writeFileSync(path.join(site, 'data.js'), `// Generated by scripts/build-site.ts from real tool calls. Do not edit.\nwindow.ADI_DEMO = ${JSON.stringify(data, null, 1)};\n`);

// Brand files and fonts the page needs.
for (const f of ['logo.svg', 'logo.png', 'banner.png', 'mark-dark.svg']) fs.copyFileSync(path.resolve('docs/brand', f), path.join(assets, f));
const fonts = path.join(site, 'fonts');
fs.mkdirSync(fonts, { recursive: true });
const pkgDir = (pkg: string) => path.dirname(fs.realpathSync(path.resolve('packages/graphics-engine/node_modules', pkg, 'package.json')));
for (const f of fs.readdirSync(fonts)) fs.rmSync(path.join(fonts, f));
const faces: [string, string, number[]][] = [['@fontsource/bricolage-grotesque', 'bricolage-grotesque', [500, 600, 700]], ['@fontsource/dm-sans', 'dm-sans', [400, 500, 600]], ['@fontsource/ibm-plex-mono', 'ibm-plex-mono', [400, 500]]];
for (const [pkg, name, weights] of faces) for (const w of weights) fs.copyFileSync(path.join(pkgDir(pkg), 'files', `${name}-latin-${w}-normal.woff2`), path.join(fonts, `${name}-${w}.woff2`));

await closeBrowser();
await engine.close();
fs.rmSync(dataDir, { recursive: true, force: true });
const size = fs.readdirSync(assets).reduce((n, f) => n + fs.statSync(path.join(assets, f)).size, 0);
console.log(`site/ built: ${examples.length} examples, ${tools.length} tools, assets ${(size / 1048576).toFixed(1)} MB`);
