import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { UIDoc } from '@adi/shared';
import { BLOCKS, applyUiOps, blockCatalog, composeComponent, composeUi, describeUi, exportReactProject, extractClasses, normalizeScreenName, renderBoardHtml, renderScreenHtml, setPath } from '@adi/ui-engine';

const landing = (over: Record<string, unknown> = {}) => composeUi({ type: 'landing_page', description: 'A premium SaaS landing page for an AI analytics product', style: 'minimal, editorial, sophisticated', sections: ['hero', 'features', 'testimonials', 'pricing', 'faq', 'footer'], ...over }).doc;
const block = (doc: UIDoc, type: string) => doc.screens.flatMap((s) => s.blocks).find((b) => b.type === type)!;

describe('UI composition', () => {
  it('builds the requested sections in order (nav is always added)', () => {
    const doc = landing();
    expect(doc.screens[0].blocks.map((b) => b.type)).toEqual(['nav', 'hero', 'features', 'testimonials', 'pricing', 'faq', 'footer']);
    expect(doc.theme.name).toBe('porcelain');
    expect(block(doc, 'hero').props.headline).toBeTruthy();
  });
  it('accepts section aliases, reports unknown sections, and applies content overrides', () => {
    const { doc, notes } = composeUi({ type: 'landing_page', description: 'x y z', brand: 'Orbit', sections: ['hero', 'how it works', 'reviews', 'sparkles'], content: { hero: { headline: 'Exact headline', variant: 'centered' } } });
    expect(doc.screens[0].blocks.map((b) => b.type)).toEqual(['nav', 'hero', 'steps', 'testimonials']);
    expect(notes.join(' ')).toContain('"sparkles"');
    expect(block(doc, 'hero')).toMatchObject({ variant: 'centered', props: { headline: 'Exact headline' } });
    expect(block(doc, 'nav').props.brand).toBe('Orbit');
  });
  it('adapts copy to the domain', () => {
    expect(JSON.stringify(composeUi({ type: 'landing_page', description: 'Online bank for freelancers' }).doc)).toContain('Open an account');
    expect(composeUi({ type: 'ecommerce_website', description: 'store' }).doc.screens[0].blocks.map((b) => b.type)).toContain('products');
    expect(composeUi({ type: 'portfolio_website', description: 'studio' }).doc.screens[0].blocks.map((b) => b.type)).toContain('gallery');
  });
  it('builds dashboards with a shell and grid blocks', () => {
    const doc = composeUi({ type: 'dashboard', description: 'Analytics dashboard for a SaaS product' }).doc;
    expect(doc.screens[0].layout).toBe('dashboard');
    expect((doc.screens[0].shell as { nav: unknown[] }).nav.length).toBeGreaterThan(3);
    expect(doc.screens[0].blocks.map((b) => b.type)).toEqual(expect.arrayContaining(['d.kpis', 'd.chart', 'd.table']));
  });
  it('builds a multi-screen banking app that shares one theme and tab bar', () => {
    const doc = composeUi({ type: 'mobile_app', description: 'A banking application', screens: ['Onboarding', 'Login', 'Registration', 'Home dashboard', 'Transaction history', 'Transaction details', 'Cards', 'Transfers', 'Profile', 'Settings'] }).doc;
    expect(doc.platform).toBe('ios');
    expect(doc.screens.map((s) => s.name)).toEqual(['Onboarding', 'Login', 'Register', 'Home', 'Transactions', 'Transaction details', 'Cards', 'Transfer', 'Profile', 'Settings']);
    const withTabs = doc.screens.filter((s) => (s.shell as { tabs?: unknown[] })?.tabs);
    expect(withTabs.map((s) => s.name)).toEqual(['Home', 'Transactions', 'Cards', 'Profile']);
    const labels = withTabs.map((s) => (s.shell as { tabs: { label: string }[] }).tabs.map((t) => t.label).join());
    expect(new Set(labels).size).toBe(1);
    expect(withTabs.map((s) => (s.shell as { tabs: { label: string; active?: boolean }[] }).tabs.find((t) => t.active)!.label)).toEqual(['Home', 'Activity', 'Cards', 'Profile']);
  });
  it('falls back gracefully for unknown screens and rejects unknown types', () => {
    const { doc, notes } = composeUi({ type: 'mobile_app', description: 'bank', screens: ['home', 'loyalty rewards'] });
    expect(doc.screens[1].name).toBe('Loyalty Rewards');
    expect(notes.join(' ')).toContain('No template for screen');
    expect(() => composeUi({ type: 'hologram' })).toThrow(/Unknown UI type/);
    expect(normalizeScreenName('Sign In')).toBe('login');
  });
  it('composes single components by name, by description and from a safe tree', () => {
    expect(composeComponent({ component: 'pricing' }).doc.screens[0].blocks[0].type).toBe('pricing');
    expect(composeComponent({ description: 'a data table of customers' }).doc.screens[0].blocks[0].type).toBe('d.table');
    expect(composeComponent({ tree: { tag: 'div', text: 'hi' } }).doc.screens[0].blocks[0].type).toBe('custom');
    expect(() => composeComponent({ description: 'zzz qqq' })).toThrow(/Could not match/);
  });
  it('exposes a catalog entry for every block', () => {
    expect(blockCatalog().length).toBe(Object.keys(BLOCKS).length);
    for (const b of blockCatalog()) expect(b.props.length, b.type).toBeGreaterThan(0);
  });
});

describe('UI operations', () => {
  it('edits one block without touching the others', () => {
    const doc = landing();
    const hero = block(doc, 'hero'), pricing = block(doc, 'pricing');
    const { doc: next, results } = applyUiOps(doc, [
      { op: 'set_prop', block_id: hero.id, path: 'headline', value: 'Answers before the meeting ends' },
      { op: 'set_prop', block_id: pricing.id, path: 'tiers.1.price', value: '$59' },
      { op: 'update_block', block_id: hero.id, variant: 'centered', props: { note: null } },
    ]);
    expect(results.map((r) => r.affected[0])).toEqual([hero.id, pricing.id, hero.id]);
    expect(block(next, 'hero')).toMatchObject({ variant: 'centered', props: { headline: 'Answers before the meeting ends' } });
    expect(block(next, 'hero').props.note).toBeUndefined();
    expect((block(next, 'pricing').props.tiers as { price: string }[])[1].price).toBe('$59');
    expect(block(next, 'faq')).toEqual(block(doc, 'faq'));
    expect(block(doc, 'hero').props.headline).not.toBe('Answers before the meeting ends');
  });
  it('adds before the footer, moves, duplicates and removes blocks', () => {
    let doc = landing();
    const r = applyUiOps(doc, [{ op: 'add_block', type: 'stats', props: { items: [{ value: '1', label: 'one' }] } }]); doc = r.doc;
    const types = () => doc.screens[0].blocks.map((b) => b.type);
    expect(types().slice(-2)).toEqual(['stats', 'footer']);
    const stats = r.results[0].affected[0];
    doc = applyUiOps(doc, [{ op: 'move_block', block_id: stats, index: 2 }, { op: 'duplicate_block', block_id: stats }]).doc;
    expect(types().slice(0, 4)).toEqual(['nav', 'hero', 'stats', 'stats']);
    doc = applyUiOps(doc, [{ op: 'remove_block', block_id: stats }]).doc;
    expect(types().filter((t) => t === 'stats')).toHaveLength(1);
  });
  it('re-themes every screen at once and manages screens', () => {
    const doc = composeUi({ type: 'mobile_app', description: 'A banking application' }).doc;
    const { doc: next } = applyUiOps(doc, [{ op: 'update_theme', theme: { colors: { brand: '#5B3DF5' }, fonts: { display: 'Fraunces' }, radius: 4 } }, { op: 'add_screen', name: 'Rewards', blocks: [{ type: 'm.header', props: { title: 'Rewards' } }] }, { op: 'update_screen', screen_id: doc.screens[0].id, name: 'Welcome' }]);
    expect(next.theme).toMatchObject({ radius: 4, colors: { brand: '#5B3DF5', bg: doc.theme.colors.bg }, fonts: { display: 'Fraunces', body: doc.theme.fonts.body } });
    expect(next.screens.at(-1)).toMatchObject({ name: 'Rewards', layout: 'mobile' });
    expect(next.screens[0].name).toBe('Welcome');
    expect(applyUiOps(next, [{ op: 'remove_screen', screen_id: 'Rewards' }]).doc.screens).toHaveLength(doc.screens.length);
  });
  it('rejects bad operations with actionable messages', () => {
    const doc = landing();
    expect(() => applyUiOps(doc, [{ op: 'update_block', block_id: 'blk_missing', props: {} }])).toThrow(/Operation #1 \(update_block\) failed: Block "blk_missing" was not found/);
    expect(() => applyUiOps(doc, [{ op: 'add_block', type: 'carousel' }])).toThrow(/Unknown block type "carousel"/);
    try { applyUiOps(doc, [{ op: 'update_block', block_id: block(doc, 'hero').id, variant: 'sideways' }]); expect.unreachable(); } catch (e) { expect((e as { hint: string }).hint).toContain('Variants: split, centered, editorial'); }
    expect(() => applyUiOps(doc, [{ op: 'update_theme', theme: { theme: 'nope' } }])).toThrow(/Unknown theme/);
    expect(() => applyUiOps(composeComponent({ component: 'faq' }).doc, [{ op: 'remove_screen', screen_id: 'Faq' }])).toThrow(/at least one screen/);
  });
  it('setPath creates nested structure and blocks prototype pollution', () => {
    const o: Record<string, unknown> = {};
    setPath(o, 'items.0.title', 'A');
    expect(o).toEqual({ items: [{ title: 'A' }] });
    setPath(o, 'items.0', null);
    expect(o).toEqual({ items: [] });
    expect(() => setPath(o, '__proto__.polluted', 1)).toThrow(/Invalid path/);
    expect(({} as { polluted?: number }).polluted).toBeUndefined();
  });
  it('describes screens and blocks for agents', () => {
    const [s] = describeUi(landing());
    expect(s.blocks[1]).toMatchObject({ type: 'hero' });
    expect(JSON.stringify(s)).toContain('items]');
  });
});

describe('HTML rendering', () => {
  it('produces a self-contained document with compiled Tailwind and embedded fonts', async () => {
    const doc = landing();
    const html = await renderScreenHtml(doc);
    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain(String(block(doc, 'hero').props.headline));
    expect(html).toContain(`data-adi-block="${block(doc, 'hero').id}"`);
    expect(html).toContain(`--color-brand: ${doc.theme.colors.brand}`);
    expect(html).toMatch(/\.md\\:grid-cols-3/);
    expect(html).toContain('@font-face{font-family:"Instrument Serif"');
    // Nothing in the page may execute or reach the network.
    expect(html).not.toMatch(/<script|<link|src="http|url\(\s*["']?http|@import/);
    const plain = await renderScreenHtml(doc, undefined, { fonts: 'link', annotate: false });
    expect(plain).toContain('fonts.googleapis.com');
    expect(plain).not.toContain('data-adi-block');
  });
  it('escapes user content and ignores unsafe custom-tree input', async () => {
    const doc = composeComponent({ tree: { tag: 'script', text: 'alert(1)', children: [{ tag: 'a', href: 'javascript:alert(1)', text: '<img src=x onerror=alert(1)>' }, { tag: 'img', src: 'http://ok.example/a.png' }, { tag: 'iframe', text: 'frame' }] } }).doc;
    const html = await renderScreenHtml(doc);
    expect(html).not.toMatch(/<script|<iframe|javascript:|onerror=alert\(1\)>/);
    expect(html).toContain('&lt;img src=x');
    expect(html).toContain('href="#"');
  });
  it('lays out every mobile screen on one board', async () => {
    const doc = composeUi({ type: 'mobile_app', description: 'A banking application' }).doc;
    const b = await renderBoardHtml(doc);
    expect((b.html.match(/class="adi-frame"/g) ?? []).length).toBe(doc.screens.length);
    expect(b.width).toBeGreaterThan(390 * 5);
  });
  it('extracts class names including arbitrary values', () => {
    expect(extractClasses('<div class="a b-[calc(100%-1px)] md:hover:c [&amp;&gt;*]:x"></div>')).toEqual(['a', 'b-[calc(100%-1px)]', 'md:hover:c', '[&>*]:x']);
  });
});

describe('React export', () => {
  const tmp = path.resolve('tests/.tmp');
  /** Bundle the exported project with esbuild and server-render it: proves the generated code really runs. */
  async function renderExport(doc: UIDoc, component?: string) {
    const exp = exportReactProject(doc);
    const entry = component ? exp.screens.find((s) => s.component === component)!.file : exp.entry;
    fs.mkdirSync(tmp, { recursive: true });
    const out = path.join(tmp, `export-${Date.now()}-${Math.round(Math.random() * 1e6)}.mjs`);
    await build({
      entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, external: ['react', 'react-dom', 'react/jsx-runtime'], jsx: 'automatic', logLevel: 'silent',
      plugins: [{ name: 'memfs', setup(b) {
        b.onResolve({ filter: /.*/ }, (a) => {
          if (a.kind === 'entry-point') return { path: a.path, namespace: 'mem' };
          if (!a.path.startsWith('.')) return { path: a.path, external: true };
          const base = path.posix.join(path.posix.dirname(a.importer), a.path);
          const hit = [base, `${base}.tsx`, `${base}.ts`].find((p) => exp.files[p] !== undefined);
          if (!hit) throw new Error(`unresolved import ${a.path} from ${a.importer}`);
          return { path: hit, namespace: 'mem' };
        });
        b.onLoad({ filter: /.*/, namespace: 'mem' }, (a) => (a.path.endsWith('.css') ? { contents: '', loader: 'js' } : { contents: exp.files[a.path], loader: a.path.endsWith('.tsx') ? 'tsx' : 'ts' }));
      } }],
    });
    const mod = (await import(`file://${out.replace(/\\/g, '/')}`)) as { default: () => unknown };
    const html = renderToStaticMarkup(createElement(mod.default as never));
    fs.rmSync(out, { force: true });
    return { exp, html };
  }

  it('exports a runnable landing page project whose output matches the rendered design', async () => {
    const doc = landing();
    const { exp, html } = await renderExport(doc);
    expect(Object.keys(exp.files)).toEqual(expect.arrayContaining(['package.json', 'index.html', 'vite.config.ts', 'tsconfig.json', 'README.md', 'src/main.tsx', 'src/App.tsx', 'src/index.css', 'src/components/web.tsx', 'src/components/primitives.tsx', 'src/components/icons.ts', 'src/screens/LandingPagePage.tsx', 'src/content/landing-page-page.ts']));
    expect(exp.files['src/index.css']).toContain('@import "tailwindcss"');
    expect(exp.files['src/index.css']).toContain(`--color-brand: ${doc.theme.colors.brand}`);
    expect(exp.files['src/screens/LandingPagePage.tsx']).toContain('<Hero {...content.hero} />');
    expect(exp.files['src/content/landing-page-page.ts']).toContain('export const hero: HeroProps =');
    expect(JSON.parse(exp.files['package.json']).dependencies.react).toBeTruthy();
    // Same markup as the engine's own render (which the screenshots come from), minus editor annotations.
    const rendered = await renderScreenHtml(doc, undefined, { annotate: false, fonts: 'none' });
    const body = rendered.slice(rendered.indexOf('<body'), rendered.indexOf('</body>')).replace(/<body[^>]*>\s*/, '').replace(/<div class="contents">/g, '').trim();
    const norm = (s: string) => s.replace(/<\/div>/g, '').replace(/\s+/g, ' ');
    expect(norm(html)).toBe(norm(body));
  });
  it('exports dashboards and multi-screen mobile apps that render', async () => {
    const dash = await renderExport(composeUi({ type: 'dashboard', description: 'Analytics dashboard' }).doc);
    expect(dash.html).toContain('Analytics overview');
    expect(dash.exp.files[dash.exp.screens[0].file]).toMatch(/<Cell span=\{8\}><ChartCard/);
    const appDoc = composeUi({ type: 'mobile_app', description: 'A banking application', brand: 'Kite' }).doc;
    const app = exportReactProject(appDoc);
    expect(app.screens.map((s) => s.component)).toEqual(expect.arrayContaining(['OnboardingScreen', 'HomeScreen', 'TransactionDetailsScreen', 'SettingsScreen']));
    expect(app.files['src/App.tsx']).toContain('useState');
    const home = await renderExport(appDoc, 'HomeScreen');
    expect(home.html).toContain('$12,480.55');
    expect(home.html).toContain('aria-current="page"');
  });
});
