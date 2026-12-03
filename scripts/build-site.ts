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
import { DEMOS, KILN_VARIANTS, UI_DEMOS, type Demo } from './demos.ts';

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

type Img = { src: string; width: number; height: number };
type Call = { tool: string; args: Record<string, unknown>; ms: number };
type Step = Call & { image: Img; says: string; version: number };
interface Work { id: string; type: 'graphic' | 'ui'; title: string; kind: string; image: Img; study?: Demo['study']; calls: Call[]; facts: string[]; score?: number }
const works: Work[] = [];
const dataUrl = async (file: string) => `data:image/webp;base64,${(await sharp(file).resize({ width: 520 }).webp({ quality: 80 }).toBuffer()).toString('base64')}`;
const short = (v: unknown): unknown => typeof v === 'string' && v.startsWith('data:') ? `${v.slice(0, 22)}... (render of the label, ${Math.round(v.length / 1370)} KB)` : Array.isArray(v) ? v.map(short) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, short(x)])) : v;

/** Runs one demo exactly as an agent would: import artwork, open a blank artboard, add elements, inspect. */
async function build(d: Demo, record?: Step[]) {
  const calls: Call[] = [];
  const run = async (tool: string, args: Record<string, unknown>, shown = args) => { const r = await call(tool, args); calls.push({ tool, args: shown, ms: r.ms }); return r; };
  const ids: Record<string, string> = {};
  for (const [k, file] of Object.entries(d.assets ?? {})) ids[k] = (await run('import_asset', { path: path.resolve(file), name: k }, { path: file, name: k })).data.asset_id;
  const created = await run('create_graphic', d.create);
  const id = created.data.design_id as string;
  let last = created.data;
  if (record) record.push({ ...calls[calls.length - 1], image: await webp(last.previews[0].path, `session-${record.length + 1}`, 1080), says: 'Open a blank artboard with the palette and typefaces decided from the reference', version: last.version });
  for (const s of d.steps) {
    const operations = s.elements.map((e) => ({ op: 'add_element', element: typeof e.src === 'string' && e.src.startsWith('$') ? { ...e, src: ids[e.src.slice(1)] } : e }));
    last = (await run('edit_graphic', { design_id: id, operations })).data;
    if (record) record.push({ ...calls[calls.length - 1], image: await webp(last.previews[0].path, `session-${record.length + 1}`, 1080), says: s.says, version: last.version });
  }
  const report = (await run('inspect_design', { design_id: id })).data;
  const ab = last.artboards[0];
  return { id, calls, preview: last.previews[0].path as string, score: report.score as number, facts: [`${ab.width} x ${ab.height}`, `${ab.elements} editable elements`, `inspection ${report.score}/100`] };
}

console.log('graphics');
const session: Step[] = [];
const built: Record<string, Awaited<ReturnType<typeof build>>> = {};
for (const d of DEMOS) {
  const b = built[d.id] = await build(d, d.id === 'exhibition-poster' ? session : undefined);
  works.push({ id: d.id, type: 'graphic', title: d.title, kind: d.kind, image: await webp(b.preview, d.id, 1200), study: d.study, calls: b.calls, facts: b.facts, score: b.score });
  console.log(`  ${d.id} (${b.calls.length} calls, score ${b.score})`);
}

// ---- the recorded session continues on the poster: one small edit, then a second size.
const posterId = built['exhibition-poster'].id;
async function step(tool: string, args: Record<string, unknown>, says: string, preview: (d: Out) => string) {
  const r = await call(tool, args);
  session.push({ tool, args, ms: r.ms, image: await webp(preview(r.data), `session-${session.length + 1}`, 1080), says, version: r.data.version });
  return r.data;
}
await step('edit_graphic', { design_id: posterId, operations: [{ op: 'update_element', where: { name: 'Dates' }, props: { text: 'Extended to 31 August 2027' } }, { op: 'update_element', where: { name: 'Name' }, props: { fill: '#B5341F' } }] }, 'The run is extended: change one line and turn the name seal red. Nothing else is touched', (d) => d.previews[0].path);
// The document the agent holds at this point: every element with its box and type properties.
const doc = (await call('get_design', { design_id: posterId, detail: 'full' })).data.document;
const ab0 = doc.artboards[0];
const layers: Out[] = [];
(function walk(els: Out[], depth: number) {
  for (const e of [...els].reverse()) {
    layers.push({ id: e.id, type: e.type, role: e.role ?? null, name: e.name ?? e.role ?? e.type, depth, x: Math.round(e.x), y: Math.round(e.y), w: Math.round(e.width), h: Math.round(e.height),
      ...(e.type === 'text' ? { text: e.text, fontFamily: e.fontFamily, fontSize: Math.round(e.fontSize), fontWeight: e.fontWeight } : {}), ...(typeof e.fill === 'string' ? { fill: e.fill } : {}), ...(e.stroke ? { fill: e.stroke } : {}) });
    if (e.type === 'group') walk(e.children, depth + 1);
  }
})(ab0.elements, 0);
const artboard = { name: ab0.name, width: ab0.width, height: ab0.height, image: session[session.length - 1].image };
await step('resize_design', { design_id: posterId, type: 'instagram_story', as_new_artboard: true }, 'Add a story-sized artboard of the same poster', (d) => d.previews[d.previews.length - 1].path);
console.log(`  session: ${session.length} steps`);

// ---- two more bags from the same label, one edit call each.
const labelPaths: Record<string, string> = { guji: built['coffee-bag'].preview };
const coffee = DEMOS.find((d) => d.id === 'coffee-bag')!;
for (const v of KILN_VARIANTS) {
  const b = await build(coffee);
  const args = { design_id: b.id, operations: [
    { op: 'update_element', where: { name: 'Ground' }, props: { fill: v.ground } }, { op: 'update_element', where: { name: 'Sun' }, props: { fill: v.sun } },
    { op: 'update_element', where: { type: 'text' }, props: { fill: v.ink } }, { op: 'update_element', where: { type: 'line' }, props: { stroke: v.ink } },
    ...Object.entries(v.facts).map(([name, text]) => ({ op: 'update_element', where: { name }, props: { text } })),
  ] };
  const r = await call('edit_graphic', args);
  const report = (await call('inspect_design', { design_id: b.id })).data;
  labelPaths[v.id] = r.data.previews[0].path;
  works.push({ id: `coffee-bag-${v.id}`, type: 'graphic', title: `Same label, ${v.name}`, kind: 'One edit call on the label above', image: await webp(r.data.previews[0].path, `coffee-bag-${v.id}`, 1200), calls: [{ tool: 'edit_graphic', args, ms: r.ms }], facts: ['1 call', `${args.operations.length} operations`, `inspection ${report.score}/100`], score: report.score });
  console.log(`  coffee-bag-${v.id} (score ${report.score})`);
}
// ---- the three bags on one shelf: the agent's own renders become assets for the next design.
{
  const calls: Call[] = [];
  const ids: string[] = [];
  for (const k of ['huila', 'guji', 'nyeri']) { const a = await call('import_asset', { path: labelPaths[k], name: `Kiln ${k} label` }); ids.push(a.data.asset_id); calls.push({ tool: 'import_asset', args: { path: `(render of the ${k} label)`, name: `Kiln ${k} label` }, ms: a.ms }); }
  const c = await call('create_graphic', { type: 'custom', layout: 'blank', dimensions: { width: 1600, height: 1200 }, description: 'Three coffee bags on a dark shelf', palette: ['#D8412F', '#F2B632'], dark: true });
  calls.push({ tool: 'create_graphic', args: { type: 'custom', layout: 'blank', dimensions: { width: 1600, height: 1200 }, description: 'Three coffee bags on a dark shelf', palette: ['#D8412F', '#F2B632'], dark: true }, ms: c.ms });
  const bag = (i: number, x: number, y: number, w: number, rot: number) => ({ op: 'add_element', element: { type: 'image', name: `Bag ${i + 1}`, role: 'image', src: ids[i], x, y, width: w, height: Math.round(w * 1.25), fit: 'cover', rotation: rot, radius: 10, shadow: { x: 0, y: 30, blur: 60, color: '#000000', opacity: 0.45 } } });
  const args = { design_id: c.data.design_id, operations: [{ op: 'add_element', element: { type: 'rect', name: 'Shelf', role: 'background', x: 0, y: 0, width: 1600, height: 1200, fill: '#17181E' } }, bag(0, 120, 330, 440, -7), bag(2, 1040, 330, 440, 7), bag(1, 540, 250, 520, 0)] };
  const r = await call('edit_graphic', args);
  calls.push({ tool: 'edit_graphic', args, ms: r.ms });
  labelPaths.shelf = r.data.previews[0].path;
  works.push({ id: 'coffee-shelf', type: 'graphic', title: 'Product shot', kind: 'Built from the three label renders', image: await webp(r.data.previews[0].path, 'coffee-shelf', 1200), calls, facts: ['1600 x 1200', 'uses three earlier renders as assets'] });
  console.log('  coffee-shelf');
}

// ---- inspect -> fix, on a second copy of the poster that is broken on purpose.
const copy = await build(DEMOS[0]);
const full = (await call('get_design', { design_id: copy.id, detail: 'full' })).data.document;
const named = (n: string) => full.artboards[0].elements.find((e: Out) => e.name === n);
const breakArgs = { design_id: copy.id, operations: [{ op: 'update_element', id: named('Line').id, props: { fill: '#D9CFB8' } }, { op: 'transform_element', id: named('Facts').id, x: 1010 }] };
const broken = (await call('edit_graphic', breakArgs)).data;
const brokenImage = await webp(broken.previews[0].path, 'inspect-before', 720);
const report = (await call('inspect_design', { design_id: copy.id })).data;
const fixed = (await call('inspect_design', { design_id: copy.id, auto_fix: true })).data;
const fixedImage = await webp((await call('render_design', { design_id: copy.id })).data.previews[0].path, 'inspect-after', 720);
const inspection = {
  broke: breakArgs.operations,
  before: { score: report.score, passed: report.passed, image: brokenImage, issues: report.issues.filter((i: Out) => i.severity !== 'info').slice(0, 4).map((i: Out) => ({ code: i.code, severity: i.severity, message: i.message, elementId: i.elementId, fix: i.fix })) },
  after: { score: fixed.score, passed: fixed.passed, image: fixedImage, applied: fixed.auto_fix?.applied, errors: fixed.counts.error },
};
console.log(`  inspection ${report.score} -> ${fixed.score}`);

console.log('interfaces');
const img: Record<string, string> = {};
for (const [k, file] of Object.entries(labelPaths)) img[k] = await dataUrl(file);
const uiIds: Record<string, string> = {};
for (const d of UI_DEMOS(img)) {
  const { data, ms } = await call(d.tool, d.args);
  uiIds[d.id] = data.design_id;
  const from = d.shot === 'board' ? data.previews[0].path : (await call('take_design_screenshot', { design_id: data.design_id, viewports: ['desktop'] })).data.screenshots[0].path;
  const blocks = data.screens.reduce((n: number, s: Out) => n + s.blocks.length, 0);
  const rep = (await call('inspect_design', { design_id: data.design_id })).data;
  works.push({ id: d.id, type: 'ui', title: d.title, kind: d.kind, image: await webp(from, d.id, 1440), study: d.study, calls: [{ tool: d.tool, args: short(d.args) as Record<string, unknown>, ms }], facts: [`${data.screens.length} ${data.screens.length === 1 ? 'screen' : 'screens'}`, `${blocks} blocks`, 'exports to React + Tailwind', `inspection ${rep.score}/100`], score: rep.score });
  console.log(`  ${d.id} (${d.tool}, ${ms} ms, score ${rep.score}) ${(data.notes ?? []).join(' | ').slice(0, 200)}`);
}
const storeMobile = await webp((await call('take_design_screenshot', { design_id: uiIds.store, viewports: ['mobile'] })).data.screenshots[0].path, 'store-mobile', 780);

// The store as the engine exports it: one self-contained HTML file, shown live in an iframe, and the React project.
const html = (await call('export_design', { design_id: uiIds.store, format: 'html' })).data;
fs.copyFileSync(html.path, path.join(assets, 'store.html'));
const react = (await call('export_design', { design_id: uiIds.store, format: 'react', inline: true })).data;
const reactFiles = Object.keys(react.source_files).sort();
const sample = reactFiles.find((f) => /screens\//.test(f)) ?? reactFiles[0];
const source = String(react.source_files[sample]).replace(/data:image\/webp;base64,[A-Za-z0-9+/=]+/g, 'data:image/webp;base64,...');

const tools = toolCatalog().map((t) => ({ name: t.name, group: t.group, summary: t.description.split(/(?<=\.)\s/)[0] }));
const data = { generatedAt: new Date().toISOString().slice(0, 10), session, artboard, layers, works, storeMobile, inspection, react: { files: reactFiles, sample, source }, tools };
fs.writeFileSync(path.join(site, 'data.js'), `// Generated by scripts/build-site.ts from real tool calls. Do not edit.\nwindow.ADI_DEMO = ${JSON.stringify(data, null, 1)};\n`);

// Brand files and fonts the page needs.
for (const f of ['logo.svg', 'logo.png', 'banner.png', 'mark-dark.svg']) fs.copyFileSync(path.resolve('docs/brand', f), path.join(assets, f));
const fonts = path.join(site, 'fonts');
fs.mkdirSync(fonts, { recursive: true });
const pkgDir = (pkg: string) => path.dirname(fs.realpathSync(path.resolve('packages/graphics-engine/node_modules', pkg, 'package.json')));
for (const f of fs.readdirSync(fonts)) fs.rmSync(path.join(fonts, f));
const faces: [string, string, number[]][] = [['@fontsource/bricolage-grotesque', 'bricolage-grotesque', [400, 500, 600, 700, 800]], ['@fontsource/dm-sans', 'dm-sans', [400, 500, 600]], ['@fontsource/ibm-plex-mono', 'ibm-plex-mono', [400, 500]]];
for (const [pkg, name, weights] of faces) for (const w of weights) fs.copyFileSync(path.join(pkgDir(pkg), 'files', `${name}-latin-${w}-normal.woff2`), path.join(fonts, `${name}-${w}.woff2`));

await closeBrowser();
await engine.close();
fs.rmSync(dataDir, { recursive: true, force: true });
const size = fs.readdirSync(assets).reduce((n, f) => n + fs.statSync(path.join(assets, f)).size, 0);
console.log(`site/ built: ${works.length} works, ${session.length} session steps, ${tools.length} tools, assets ${(size / 1048576).toFixed(1)} MB`);
