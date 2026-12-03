/**
 * End-to-end agent workflows over the Model Context Protocol.
 * A real MCP client talks to the real MCP server; nothing is mocked.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { GraphicDoc, UIDoc } from '@adi/shared';
import { createMcpServer } from '@adi/mcp-server';
import { hasBrowser, imageInfo, solidPng, testEngine, unzip } from '../helpers.ts';

type Content = { type: string; text?: string; data?: string; mimeType?: string };
type Result = { isError?: boolean; content: Content[]; structuredContent?: Record<string, any> };
let client: Client;
let env: Awaited<ReturnType<typeof testEngine>>;

const call = async (name: string, args: Record<string, unknown> = {}) => (await client.callTool({ name, arguments: args })) as Result;
const ok = async (name: string, args: Record<string, unknown> = {}) => {
  const r = await call(name, args);
  if (r.isError) throw new Error(`${name} failed: ${r.content[0].text}`);
  return { data: r.structuredContent!, images: r.content.filter((c) => c.type === 'image').map((c) => Buffer.from(c.data!, 'base64')), text: r.content[0].text! };
};

beforeAll(async () => {
  env = await testEngine({ allowLocalPaths: true });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await createMcpServer(env.engine, () => env.ctx).connect(a);
  client = new Client({ name: 'e2e-agent', version: '1.0.0' });
  await client.connect(b);
});
afterAll(async () => { await client?.close(); await env?.cleanup(); });

const REQUIRED = [
  'create_graphic', 'edit_graphic', 'generate_design_variations', 'create_social_media_design', 'create_advertisement', 'create_logo', 'create_poster', 'create_banner', 'create_presentation_slide', 'create_illustration', 'remove_image_background', 'resize_design', 'inspect_graphic',
  'create_ui_design', 'create_website_design', 'create_mobile_app_design', 'create_dashboard_design', 'create_landing_page', 'create_ui_component', 'edit_ui_component', 'create_design_system', 'generate_design_tokens', 'generate_component_variations', 'inspect_ui_design',
  'import_asset', 'search_assets', 'create_artboard', 'get_design', 'update_design', 'duplicate_design', 'delete_design', 'render_design', 'take_design_screenshot', 'inspect_design', 'export_design', 'get_task_status',
];

describe('MCP discovery', () => {
  it('announces itself with usage instructions', () => {
    expect(client.getServerVersion()).toMatchObject({ name: 'adi-design' });
    expect(client.getInstructions()).toContain('inspect_design');
  });
  it('lists every required tool with a description and an object input schema', async () => {
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name);
    for (const n of REQUIRED) expect(names, n).toContain(n);
    for (const t of tools) {
      expect(t.description!.length, t.name).toBeGreaterThan(40);
      expect(t.inputSchema.type, t.name).toBe('object');
      expect(t.title, t.name).toBeTruthy();
    }
    const cg = tools.find((t) => t.name === 'create_graphic')!;
    expect(Object.keys(cg.inputSchema.properties!)).toEqual(expect.arrayContaining(['type', 'description', 'dimensions', 'style', 'content']));
    expect(cg.inputSchema.required).toEqual(['description']);
    expect(tools.find((t) => t.name === 'get_design')!.annotations?.readOnlyHint).toBe(true);
    expect(tools.find((t) => t.name === 'delete_design')!.annotations?.destructiveHint).toBe(true);
  });
});

describe('MCP error handling', () => {
  it('returns structured, actionable errors instead of throwing', async () => {
    const bad = await call('create_graphic', { description: 'ok ok', dimensions: { width: 5, height: 99999 }, colour: 'red' });
    expect(bad.isError).toBe(true);
    expect(bad.structuredContent!.error).toMatchObject({ code: 'invalid_input' });
    expect(bad.structuredContent!.error.message).toMatch(/dimensions\.width|unknown parameter/);
    expect(bad.structuredContent!.error.hint).toContain('Accepted parameters');
    const missing = await call('edit_graphic', { design_id: 'dsn_missing', content: { headline: 'x' } });
    expect(missing.structuredContent!.error).toMatchObject({ code: 'not_found', hint: expect.stringContaining('list_designs') });
    const g = await ok('create_graphic', { description: 'Minimal test graphic for errors', content: { headline: 'Hello there' } });
    const wrongKind = await call('edit_ui_component', { design_id: g.data.design_id, operations: [{ op: 'update_theme', theme: {} }] });
    expect(wrongKind.structuredContent!.error.hint).toContain('edit_graphic');
    const badOp = await call('edit_graphic', { design_id: g.data.design_id, operations: [{ op: 'update_element', id: 'el_nope', props: { fill: '#fff' } }] });
    expect(badOp.structuredContent!.error.message).toContain('Operation #1 (update_element) failed');
    // A failed edit must not create a version.
    expect((await ok('get_design', { design_id: g.data.design_id, detail: 'summary' })).data.version).toBe(1);
    const fmt = await call('export_design', { design_id: g.data.design_id, format: 'docx' });
    expect(fmt.structuredContent!.error.hint).toContain('png');
  });
});

describe('TEST A: Instagram promotional graphic -> render -> PNG export', () => {
  it('creates, renders and exports a usable PNG', async () => {
    const created = await ok('create_graphic', { type: 'instagram_post', description: 'A premium promotional graphic for a technology brand', dimensions: { width: 1080, height: 1350 }, style: 'modern, bold, editorial' });
    expect(created.data).toMatchObject({ kind: 'graphic', type: 'instagram_post', version: 1 });
    expect(created.data.artboards[0]).toMatchObject({ width: 1080, height: 1350 });
    expect(created.data.export_formats).toEqual(expect.arrayContaining(['png', 'jpeg', 'svg', 'pdf']));
    // The agent receives an actual image, not a description of one.
    expect(created.images).toHaveLength(1);
    const seen = await imageInfo(created.images[0]);
    expect(seen.format).toBe('png');
    expect(seen.width / seen.height).toBeCloseTo(1080 / 1350, 2);
    expect(seen.variation).toBeGreaterThan(10);

    const rendered = await ok('render_design', { design_id: created.data.design_id });
    expect(rendered.images).toHaveLength(1);
    expect(fs.existsSync(rendered.data.previews[0].path)).toBe(true);
    expect(rendered.data.previews[0].url).toMatch(/^http:\/\/adi\.test\/v1\/files\/.+sig=/);

    const report = await ok('inspect_design', { design_id: created.data.design_id });
    expect(report.data).toMatchObject({ passed: true });
    expect(report.data.counts.error).toBe(0);

    const exported = await ok('export_design', { design_id: created.data.design_id, format: 'png' });
    expect(exported.data).toMatchObject({ format: 'png', mime: 'image/png', width: 1080, height: 1350 });
    const file = fs.readFileSync(exported.data.path);
    expect(await imageInfo(file)).toMatchObject({ format: 'png', width: 1080, height: 1350 });
    expect((await imageInfo(file)).variation).toBeGreaterThan(10);
    expect(file.length).toBe(exported.data.size_bytes);

    const x2 = await ok('export_design', { design_id: created.data.design_id, format: 'jpeg', scale: 2, quality: 80 });
    expect(await imageInfo(fs.readFileSync(x2.data.path))).toMatchObject({ format: 'jpeg', width: 2160, height: 2700 });
    const svg = await ok('export_design', { design_id: created.data.design_id, format: 'svg', text: 'live', inline: true });
    expect(svg.data.content).toContain('<text');
    expect(svg.data.content).toContain('@font-face');
    const pdf = await ok('export_design', { design_id: created.data.design_id, format: 'pdf' });
    expect(fs.readFileSync(pdf.data.path).subarray(0, 5).toString()).toBe('%PDF-');
    const figma = unzip(fs.readFileSync((await ok('export_design', { design_id: created.data.design_id, format: 'figma' })).data.path));
    expect(Object.keys(figma)).toEqual(expect.arrayContaining(['tokens.json', 'README.md', 'document.adi.json']));
    expect(Object.keys(figma).some((k) => k.startsWith('frames/') && k.endsWith('.svg'))).toBe(true);
  });
});

describe('TEST B: SaaS landing page -> React implementation -> desktop and mobile screenshots', () => {
  it('creates the page, exports working React code and captures both viewports', async () => {
    const created = await ok('create_ui_design', { type: 'landing_page', description: 'A premium SaaS landing page for an AI analytics product', style: 'minimal, editorial, sophisticated', sections: ['hero', 'features', 'testimonials', 'pricing', 'faq', 'footer'], responsive: true });
    expect(created.data).toMatchObject({ kind: 'ui', type: 'landing_page', platform: 'web' });
    expect(created.data.screens[0].blocks.map((b: { type: string }) => b.type)).toEqual(['nav', 'hero', 'features', 'testimonials', 'pricing', 'faq', 'footer']);
    expect(created.data.export_formats).toEqual(expect.arrayContaining(['react', 'html', 'tailwind', 'tokens', 'json']));
    if (hasBrowser) expect(created.images.length).toBe(1);

    const react = await ok('export_design', { design_id: created.data.design_id, format: 'react', inline: true });
    const files = react.data.source_files as Record<string, string>;
    expect(Object.keys(files)).toEqual(expect.arrayContaining(['package.json', 'src/App.tsx', 'src/index.css', 'src/components/web.tsx', 'src/screens/LandingPagePage.tsx']));
    expect(files['src/screens/LandingPagePage.tsx']).toContain('<Pricing {...content.pricing} />');
    expect(files['src/components/web.tsx']).toContain('export function Hero(');
    const zipped = unzip(fs.readFileSync(react.data.path));
    expect(Object.keys(zipped).sort()).toEqual(Object.keys(files).sort());
    expect(zipped['src/App.tsx'].toString()).toBe(files['src/App.tsx']);

    const html = await ok('export_design', { design_id: created.data.design_id, format: 'html', inline: true });
    expect(html.data.content).toContain('<!doctype html>');
    const tokens = await ok('generate_design_tokens', { design_id: created.data.design_id, format: 'tailwind' });
    expect(tokens.data.tailwind).toContain('@theme');
  });
  it.skipIf(!hasBrowser)('captures real desktop and mobile screenshots and passes responsive inspection', async () => {
    const created = await ok('create_landing_page', { description: 'A premium SaaS landing page for an AI analytics product', style: 'minimal, editorial, sophisticated', sections: ['hero', 'features', 'pricing', 'faq', 'footer'] });
    const shots = await ok('take_design_screenshot', { design_id: created.data.design_id, viewports: ['desktop', 'mobile'] });
    expect(shots.data.screenshots.map((s: { viewport: { name: string } }) => s.viewport.name)).toEqual(['desktop', 'mobile']);
    expect(shots.images).toHaveLength(2);
    const [desktop, mobile] = shots.data.screenshots;
    const d = await imageInfo(fs.readFileSync(desktop.path)), m = await imageInfo(fs.readFileSync(mobile.path));
    expect(d.width).toBe(1440);
    expect(m.width).toBe(780); // 390 CSS px at 2x
    expect(d.height).toBeGreaterThan(1800);
    expect(m.height / 2).toBeGreaterThan(d.height); // content stacks on mobile: the layout really is responsive
    expect(d.variation).toBeGreaterThan(8);
    const report = await ok('inspect_design', { design_id: created.data.design_id });
    expect(report.data.checked).toContain('responsiveness');
    expect(report.data.counts.error).toBe(0);
    expect(report.data.passed).toBe(true);
    const pdf = await ok('export_design', { design_id: created.data.design_id, format: 'pdf' });
    expect(fs.readFileSync(pdf.data.path).subarray(0, 5).toString()).toBe('%PDF-');
  });
});

describe('TEST C: create -> change typography and background -> export the update', () => {
  it('edits individual elements, versions the change and exports the new version', async () => {
    const created = await ok('create_poster', { description: 'Jazz festival poster for Blue Note Lisbon', style: 'retro vintage', content: { headline: 'Blue Note Lisbon', subheadline: 'Three nights of live jazz on the river', eyebrow: 'Summer sessions', date: 'June 12 to 14' } });
    const id = created.data.design_id;
    const before = (await ok('get_design', { design_id: id, detail: 'full' })).data.document as GraphicDoc;
    const headline = (d: GraphicDoc) => JSON.stringify(d).match(/\{[^{}]*"role":"headline"[^{}]*\}/)![0];
    expect(headline(before)).toContain('"text":"Blue Note Lisbon"');
    const untouched = JSON.stringify(before.artboards[0].elements.filter((e) => e.role !== 'headline' && e.role !== 'subheadline'));

    const edited = await ok('edit_graphic', { design_id: id, background: '#102A43', operations: [
      { op: 'update_element', where: { role: 'headline' }, props: { fontFamily: 'Playfair Display', fontWeight: 700, letterSpacing: -0.01, textTransform: 'none', fill: '#F7C948' } },
      { op: 'update_element', where: { role: 'subheadline' }, props: { fontFamily: 'DM Sans', fill: '#D9E2EC' } },
    ] });
    expect(edited.data.version).toBe(2);
    expect(edited.data.applied.map((a: { op: string }) => a.op)).toEqual(['set_background', 'update_element', 'update_element']);
    expect(edited.images).toHaveLength(1);

    const after = (await ok('get_design', { design_id: id, detail: 'full' })).data.document as GraphicDoc;
    expect(after.artboards[0].background).toBe('#102A43');
    expect(headline(after)).toContain('"fontFamily":"Playfair Display"');
    expect(headline(after)).toContain('"fill":"#F7C948"');
    // Small edit, not a regeneration: every other element is byte-for-byte unchanged.
    expect(JSON.stringify(after.artboards[0].elements.filter((e) => e.role !== 'headline' && e.role !== 'subheadline'))).toBe(untouched);

    const png = fs.readFileSync((await ok('export_design', { design_id: id, format: 'png' })).data.path);
    const sharp = (await import('sharp')).default;
    const { data } = await sharp(png).extract({ left: 4, top: 4, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
    // This poster keeps its paper-grain overlay (22% opacity) above the background, so the corner is the new navy within a small tolerance.
    [0x10, 0x2a, 0x43].forEach((v, i) => expect(Math.abs(data[i] - v), `channel ${i}`).toBeLessThanOrEqual(12));
    expect(data[2]).toBeGreaterThan(data[0] + 30); // clearly navy, no longer the original cream
    const json = JSON.parse(fs.readFileSync((await ok('export_design', { design_id: id, format: 'json' })).data.path, 'utf8')) as GraphicDoc;
    expect(json.artboards[0].background).toBe('#102A43');

    // Undo restores the original, redo brings the edit back.
    expect((await ok('update_design', { design_id: id, action: 'undo', render: false })).data.version).toBe(1);
    expect(((await ok('get_design', { design_id: id, detail: 'full' })).data.document as GraphicDoc).artboards[0].background).toBe(before.artboards[0].background);
    expect((await ok('update_design', { design_id: id, action: 'redo', render: false })).data.version).toBe(2);
    const versions = (await ok('get_design', { design_id: id })).data.versions;
    expect(versions.map((v: { version: number }) => v.version)).toEqual([2, 1]);
  });
  it('re-themes, resizes and adds artboards without losing the copy', async () => {
    const g = await ok('create_social_media_design', { platforms: ['instagram_post', 'instagram_story', 'twitter_post'], description: 'Launch post for Northwind analytics', style: 'bold tech', content: { headline: 'Meet the new Northwind', cta: 'Try it free', brand: 'Northwind' } });
    expect(g.data.artboards.map((a: { width: number; height: number }) => `${a.width}x${a.height}`)).toEqual(['1080x1350', '1080x1920', '1600x900']);
    expect(g.images).toHaveLength(3);
    const resized = await ok('resize_design', { design_id: g.data.design_id, type: 'linkedin_post', as_new_artboard: true });
    expect(resized.data.artboards).toHaveLength(4);
    expect(resized.data.resized).toMatchObject({ width: 1200, height: 627, method: 'recomposed' });
    const themed = await ok('update_design', { design_id: g.data.design_id, theme: { palette: ['#E4002B'] } });
    expect(themed.data.theme.colors.brand.toLowerCase()).toBe('#e4002b');
    const outline = JSON.stringify((await ok('get_design', { design_id: g.data.design_id })).data.outline);
    expect((outline.match(/Meet the new Northwind/g) ?? []).length).toBe(4);
    const blank = await ok('create_artboard', { design_id: g.data.design_id, name: 'Sticker', width: 600, height: 600, background: '#ffffff' });
    expect(blank.data.artboards.at(-1)).toMatchObject({ name: 'Sticker', elements: 0 });
    const report = await ok('inspect_graphic', { design_id: g.data.design_id });
    expect(report.data.counts.error).toBe(0);
  });
  it('auto-fixes inspection issues', async () => {
    const g = await ok('create_graphic', { description: 'Launch post for Northwind', style: 'bold tech', layout: 'bold-type', content: { headline: 'Meet the new Northwind', subheadline: 'Faster and calmer.' } });
    const doc = (await ok('get_design', { design_id: g.data.design_id, detail: 'full' })).data.document as GraphicDoc;
    const sub = doc.artboards[0].elements.find((e) => e.role === 'subheadline')!;
    await ok('edit_graphic', { design_id: g.data.design_id, render: false, operations: [{ op: 'update_element', id: sub.id, props: { fill: doc.artboards[0].background } }, { op: 'transform_element', id: sub.id, x: 1000 }] });
    const broken = await ok('inspect_design', { design_id: g.data.design_id });
    expect(broken.data.passed).toBe(false);
    expect(broken.data.issues.find((i: { code: string }) => i.code === 'low_contrast')).toMatchObject({ elementId: sub.id, fix: expect.any(Array) });
    const fixed = await ok('inspect_design', { design_id: g.data.design_id, auto_fix: true });
    expect(fixed.data.auto_fix.applied).toBeGreaterThan(0);
    expect(fixed.data.counts.error).toBe(0);
    expect(fixed.data.auto_fix.score_after).toBeGreaterThan(fixed.data.auto_fix.score_before);
  });
});

describe('TEST D: multi-screen mobile app on a shared design system', () => {
  it('creates a design system and a ten-screen banking app that uses it', async () => {
    const ds = await ok('create_design_system', { name: 'Kite', style: 'fintech trust', palette: ['#0B5FFF', '#FFB020'], fonts: { display: 'Sora' } });
    expect(ds.data.design_system_id).toMatch(/^dsy_/);
    expect(ds.data.theme.colors.brand).toBe('#0B5FFF');
    expect(ds.data.accessibility.wcag_aa_body_text).toBe(true);
    expect(ds.data.tokens.color.brandScale['500']).toMatch(/^#/);

    const screens = ['Onboarding', 'Login', 'Registration', 'Home dashboard', 'Transaction history', 'Transaction details', 'Cards', 'Transfers', 'Profile', 'Settings'];
    const app = await ok('create_mobile_app_design', { description: 'A banking application', brand: 'Kite', design_system_id: ds.data.design_system_id, screens });
    expect(app.data).toMatchObject({ kind: 'ui', type: 'mobile_app', platform: 'ios' });
    expect(app.data.screens.map((s: { name: string }) => s.name)).toEqual(['Onboarding', 'Login', 'Register', 'Home', 'Transactions', 'Transaction details', 'Cards', 'Transfer', 'Profile', 'Settings']);
    expect(app.data.theme).toMatchObject({ name: 'kite', colors: { brand: '#0B5FFF' }, fonts: { display: 'Sora' } });

    const doc = (await ok('get_design', { design_id: app.data.design_id, detail: 'full' })).data.document as UIDoc;
    expect(doc.theme).toEqual(ds.data.theme); // one shared theme object drives every screen
    for (const s of doc.screens) { expect(s.layout, s.name).toBe('mobile'); expect(s.blocks.length, s.name).toBeGreaterThan(0); }
    const tabSets = doc.screens.filter((s) => (s.shell as { tabs?: unknown })?.tabs).map((s) => JSON.stringify((s.shell as { tabs: { label: string; icon: string }[] }).tabs.map((t) => [t.label, t.icon])));
    expect(tabSets.length).toBe(4);
    expect(new Set(tabSets).size).toBe(1); // identical navigation on every tabbed screen
    expect(JSON.stringify(doc)).toContain('Kite account ending 2209');

    const react = await ok('export_design', { design_id: app.data.design_id, format: 'react', inline: true });
    const files = Object.keys(react.data.source_files);
    for (const c of ['OnboardingScreen', 'LoginScreen', 'RegisterScreen', 'HomeScreen', 'TransactionsScreen', 'TransactionDetailsScreen', 'CardsScreen', 'TransferScreen', 'ProfileScreen', 'SettingsScreen']) expect(files, c).toContain(`src/screens/${c}.tsx`);
    expect(react.data.source_files['src/index.css']).toContain('--color-brand: #0B5FFF');

    // A graphic made with the same design system matches the app.
    const promo = await ok('create_social_media_design', { description: 'App launch announcement for Kite bank', design_system_id: ds.data.design_system_id, content: { headline: 'Banking that keeps up with you', brand: 'Kite' } });
    expect(promo.data.theme.colors.brand).toBe('#0B5FFF');
  });
  it.skipIf(!hasBrowser)('renders all screens together, screenshots one, and edits the theme for every screen at once', async () => {
    const app = await ok('create_mobile_app_design', { description: 'A banking application', brand: 'Kite', style: 'fintech trust' });
    expect(app.images).toHaveLength(1);
    expect(app.data.previews[0]).toMatchObject({ view: 'all_screens' });
    const board = await imageInfo(fs.readFileSync(app.data.previews[0].path));
    expect(board.width).toBeGreaterThan(390 * 5);
    expect(board.variation).toBeGreaterThan(8);
    const home = app.data.screens.find((s: { name: string }) => s.name === 'Home');
    const shot = await ok('take_design_screenshot', { design_id: app.data.design_id, screen_id: home.screen_id });
    expect(await imageInfo(fs.readFileSync(shot.data.screenshots[0].path))).toMatchObject({ width: 780, height: 1688 });
    const report = await ok('inspect_ui_design', { design_id: app.data.design_id });
    expect(report.data.counts.error).toBe(0);
    const edited = await ok('edit_ui_component', { design_id: app.data.design_id, operations: [{ op: 'update_theme', theme: { colors: { brand: '#7A1FA2' } } }, { op: 'set_prop', block_id: home.blocks.find((b: { type: string }) => b.type === 'm.balance').block_id, path: 'amount', value: '$98,765.43' }] });
    expect(edited.data).toMatchObject({ version: 2, theme: { colors: { brand: '#7A1FA2' } } });
    const html = (await ok('export_design', { design_id: app.data.design_id, format: 'html', screen_id: home.screen_id, inline: true })).data.content as string;
    expect(html).toContain('$98,765.43');
    expect(html).toContain('--color-brand: #7A1FA2');
  });
});

describe('assets, async tasks and variations over MCP', () => {
  it('imports an image, composes it into a graphic and removes a background', async () => {
    const photo = await solidPng(600, 400, '#ffffff', { left: 200, top: 100, width: 200, height: 200, color: '#0057ff' });
    const asset = await ok('import_asset', { data_base64: photo.toString('base64'), name: 'product shot', tags: ['product'] });
    expect(asset.data).toMatchObject({ kind: 'image', mime: 'image/png', width: 600, height: 400 });
    const found = await ok('search_assets', { query: 'product' });
    expect(found.data.assets.map((a: { asset_id: string }) => a.asset_id)).toContain(asset.data.asset_id);
    const g = await ok('create_graphic', { description: 'Product feature for Northwind', image_asset_id: asset.data.asset_id, content: { headline: 'Now in blue' } });
    expect(g.data.layout).toBe('photo');
    expect((await ok('inspect_design', { design_id: g.data.design_id })).data.issues.map((i: { code: string }) => i.code)).not.toContain('missing_asset');
    const cut = await ok('remove_image_background', { asset_id: asset.data.asset_id });
    expect(cut.data.removed_ratio).toBeGreaterThan(0.7);
    expect(cut.images).toHaveLength(1);
    const bad = await call('import_asset', { data_base64: Buffer.from('not an image at all').toString('base64') });
    expect(bad.structuredContent!.error.code).toBe('unsupported');
    const local = path.join(os.tmpdir(), `adi-local-${Date.now()}.png`);
    fs.writeFileSync(local, photo);
    expect((await ok('import_asset', { path: local })).data.mime).toBe('image/png');
    fs.rmSync(local, { force: true });
    // An explicit palette beats what was measured from the reference; unknown fonts are reported, not silently swapped.
    const guided = await ok('create_graphic', { description: 'Poster for Northwind', reference_asset_id: asset.data.asset_id, palette: ['#E8483A'], fonts: { display: 'Poly Sans' }, content: { headline: 'Take control' } });
    expect(guided.data.theme.colors.brand.toLowerCase()).toBe('#e8483a');
    expect(guided.data.notes.join(' ')).toMatch(/Font "Poly Sans" \(display\) is not bundled/);
    expect(guided.data.notes.join(' ')).toContain('Your `palette` was kept');
    const ref = await ok('analyze_design_reference', { asset_id: asset.data.asset_id });
    expect(ref.data).toMatchObject({ scheme: 'light' });
    expect(ref.data.accents.length).toBeGreaterThan(0);
  });
  it('runs long tools in the background and reports status', async () => {
    const queued = await ok('create_banner', { description: 'Summer sale banner for Solstice outdoor gear', content: { headline: 'Summer sale: up to 40% off', cta: 'Shop now', brand: 'Solstice' }, async: true });
    expect(queued.data).toMatchObject({ status: 'queued', poll_with: 'get_task_status' });
    let status: Record<string, any> = {};
    for (let i = 0; i < 100; i++) { status = (await ok('get_task_status', { task_id: queued.data.task_id })).data; if (['succeeded', 'failed', 'cancelled'].includes(status.status)) break; await new Promise((r) => setTimeout(r, 150)); }
    expect(status.status).toBe('succeeded');
    expect(status.progress).toBe(1);
    expect(status.result.artboards[0]).toMatchObject({ width: 1500, height: 500 });
    expect((await ok('get_design', { design_id: status.design_id, detail: 'summary' })).data.layout).toBe('wide');
    expect((await call('get_task_status', { task_id: 'tsk_missing' })).structuredContent!.error.code).toBe('not_found');
  });
  it('creates every kind of dashboard', async () => {
    for (const variant of ['analytics', 'admin', 'web_app', undefined]) {
      const d = await ok('create_dashboard_design', { description: 'Analytics dashboard for a SaaS product', ...(variant ? { variant } : {}) });
      expect(d.data.type, String(variant)).toBe({ analytics: 'analytics_dashboard', admin: 'admin_dashboard', web_app: 'web_app' }[variant ?? 'admin']);
      expect(d.data.screens[0].blocks.length, String(variant)).toBeGreaterThan(2);
    }
  });
  it('generates variations, duplicates and deletes', async () => {
    const g = await ok('create_graphic', { description: 'Launch post for Northwind analytics', style: 'bold tech', content: { headline: 'Meet the new Northwind', cta: 'Try it free' } });
    const vars = await ok('generate_design_variations', { design_id: g.data.design_id, count: 3 });
    expect(vars.data.variations).toHaveLength(3);
    expect(vars.images).toHaveLength(3);
    expect(new Set(vars.data.variations.map((v: { layout: string; theme: { name: string } }) => `${v.layout}|${v.theme.name}`)).size).toBeGreaterThan(1);
    const copy = await ok('duplicate_design', { design_id: g.data.design_id, name: 'Copy' });
    expect(copy.data.design_id).not.toBe(g.data.design_id);
    await ok('delete_design', { design_id: copy.data.design_id });
    expect((await call('get_design', { design_id: copy.data.design_id })).structuredContent!.error.code).toBe('not_found');
    const list = await ok('list_designs', { kind: 'graphic', query: 'variation' });
    expect(list.data.count).toBe(3);
    const logo = await ok('create_logo', { name: 'Northwind', tagline: 'Analytics for humans', style: 'minimal' });
    expect(logo.data.artboards).toHaveLength(4);
    const caps = await ok('get_design_capabilities', {});
    expect(Object.keys(caps.data)).toEqual(expect.arrayContaining(['graphics', 'ui', 'themes', 'fonts', 'export_formats', 'providers']));
  });
});

describe('MCP over stdio (real child process)', () => {
  it('starts the stdio server, discovers tools and designs a graphic', async () => {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'adi-stdio-'));
    const transport = new StdioClientTransport({ command: process.execPath, args: [path.resolve('apps/mcp-server/bin/adi-mcp.mjs')], env: { ...process.env, ADI_DATA_DIR: dataDir } as Record<string, string>, stderr: 'pipe' });
    const c = new Client({ name: 'stdio-agent', version: '1.0.0' });
    try {
      await c.connect(transport);
      const { tools } = await c.listTools();
      expect(tools.length).toBeGreaterThanOrEqual(REQUIRED.length);
      // The first call on a brand-new data directory also waits for the embedded database to initialise.
      const r = (await c.callTool({ name: 'create_logo', arguments: { name: 'Stdio', style: 'minimal' } }, undefined, { timeout: 170_000 })) as Result;
      expect(r.isError).toBeFalsy();
      expect(r.content.some((x) => x.type === 'image')).toBe(true);
      expect(fs.existsSync(r.structuredContent!.previews[0].path)).toBe(true);
    } finally { await c.close().catch(() => undefined); fs.rmSync(dataDir, { recursive: true, force: true }); }
  });
});
