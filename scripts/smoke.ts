// Dev utility: exercise the tool layer end to end against an in-memory engine.
import fs from 'node:fs';
import path from 'node:path';
import { Engine, DEFAULT_PROJECT_ID, runTool, TOOLS } from '@adi/design-engine';

const out = path.resolve('examples/output/tmp');
fs.mkdirSync(out, { recursive: true });
const engine = await Engine.create({ memoryDb: true, dataDir: path.join(out, 'data'), allowLocalPaths: true });
const ctx = { projectId: DEFAULT_PROJECT_ID };
console.log('tools:', TOOLS.length);
const call = async (name: string, input: Record<string, unknown>, save?: string) => {
  const t = Date.now();
  try {
    const r = await runTool(engine, name, input, ctx);
    if (save) r.images?.forEach((im, i) => fs.writeFileSync(path.join(out, `${save}-${i}.${im.mime.split('/')[1]}`), im.data));
    console.log(`OK ${name} ${Date.now() - t}ms`, JSON.stringify(r.data).slice(0, 260));
    return r.data as Record<string, any>;
  } catch (e: any) { console.log(`ERR ${name}`, e.code, e.message, e.hint ?? ''); return {} as Record<string, any>; }
};
const g = await call('create_graphic', { type: 'instagram_post', description: 'A premium promotional graphic for a technology brand', dimensions: { width: 1080, height: 1350 }, style: 'modern, bold, editorial' }, 'g');
await call('inspect_design', { design_id: g.design_id });
await call('edit_graphic', { design_id: g.design_id, content: { headline: 'Ship faster. Sleep better.' }, background: '#101828', operations: [{ op: 'update_element', where: { role: 'headline' }, props: { fontFamily: 'Fraunces', fontWeight: 600 } }] }, 'g-edit');
await call('inspect_design', { design_id: g.design_id, auto_fix: true });
await call('resize_design', { design_id: g.design_id, type: 'twitter_post', as_new_artboard: true });
for (const f of ['png', 'jpeg', 'svg', 'pdf', 'figma']) await call('export_design', { design_id: g.design_id, format: f });
await call('generate_design_variations', { design_id: g.design_id, count: 2 }, 'g-var');
await call('create_logo', { name: 'Northwind', tagline: 'Analytics for humans', style: 'minimal' }, 'logo');
const u = await call('create_ui_design', { type: 'landing_page', description: 'A premium SaaS landing page for an AI analytics product', style: 'minimal, editorial, sophisticated', sections: ['hero', 'features', 'testimonials', 'pricing', 'faq', 'footer'], responsive: true }, 'u');
await call('inspect_design', { design_id: u.design_id });
const hero = u.screens?.[0]?.blocks?.find((b: any) => b.type === 'hero');
await call('edit_ui_component', { design_id: u.design_id, operations: [{ op: 'set_prop', block_id: hero?.block_id, path: 'headline', value: 'Answers before the meeting ends' }, { op: 'update_theme', theme: { palette: ['#5B3DF5'] } }] }, 'u-edit');
await call('take_design_screenshot', { design_id: u.design_id, viewports: ['desktop', 'mobile'] }, 'u-shot');
for (const f of ['react', 'html', 'tokens', 'tailwind', 'pdf']) await call('export_design', { design_id: u.design_id, format: f });
const ds = await call('create_design_system', { name: 'Kite', style: 'fintech trust', palette: ['#0B5FFF', '#FFB020'] }, 'ds');
const m = await call('create_mobile_app_design', { description: 'A banking application', design_system_id: ds.design_system_id, brand: 'Kite' }, 'm');
await call('create_dashboard_design', { description: 'Finance treasury dashboard', style: 'dark tech' }, 'd');
await call('create_ui_component', { component: 'pricing', style: 'playful vibrant' }, 'c');
await call('generate_design_tokens', { design_id: m.design_id, format: 'css' });
await call('search_assets', { kind: 'icon', query: 'wallet' });
await call('get_design_capabilities', { section: 'providers' });
await call('create_graphic', { description: 'x' });
await call('edit_graphic', { design_id: 'dsn_nope', operations: [] });
const t = await call('create_poster', { description: 'Jazz festival poster for Blue Note Lisbon', style: 'retro vintage', content: { headline: 'Blue Note Lisbon', subheadline: 'Three nights of live jazz on the river', date: 'June 12 to 14', eyebrow: 'Summer sessions' }, async: true });
for (let i = 0; i < 30; i++) { const s = await runTool(engine, 'get_task_status', { task_id: t.task_id }, ctx); if (['succeeded', 'failed'].includes((s.data as any).status)) { console.log('async', (s.data as any).status, (s.data as any).design_id); break; } await new Promise((r) => setTimeout(r, 300)); }
await engine.close();
