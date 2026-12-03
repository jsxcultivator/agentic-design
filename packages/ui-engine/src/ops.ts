import { type UIBlock, type UIDoc, type UIScreen, AdiError, deepClone, invalid, newId, notFound } from '@adi/shared';
import { patchTheme, type ThemeOverrides } from '@adi/design-system';
import { BLOCKS } from './registry.ts';

type P = Record<string, unknown>;
export type UiOp =
  | { op: 'update_block'; block_id: string; props?: P; variant?: string }
  | { op: 'set_prop'; block_id: string; path: string; value: unknown }
  | { op: 'add_block'; type: string; variant?: string; props?: P; screen_id?: string; index?: number; after?: string }
  | { op: 'remove_block'; block_id: string }
  | { op: 'move_block'; block_id: string; index: number }
  | { op: 'duplicate_block'; block_id: string }
  | { op: 'update_theme'; theme: ThemeOverrides & { style?: string } }
  | { op: 'add_screen'; name: string; layout?: UIScreen['layout']; blocks?: { type: string; variant?: string; props?: P }[]; shell?: P }
  | { op: 'remove_screen'; screen_id: string }
  | { op: 'update_screen'; screen_id: string; name?: string; shell?: P };

function findBlock(doc: UIDoc, id: string) {
  for (const screen of doc.screens) {
    const index = screen.blocks.findIndex((b) => b.id === id);
    if (index >= 0) return { screen, index, block: screen.blocks[index] };
  }
  const known = doc.screens.flatMap((s) => s.blocks.map((b) => `${b.id} (${b.type})`)).join(', ');
  throw notFound('Block', id, `Known blocks: ${known}`);
}
function screenOf(doc: UIDoc, id?: string): UIScreen {
  const s = id ? doc.screens.find((x) => x.id === id || x.name.toLowerCase() === id.toLowerCase()) : doc.screens[0];
  if (!s) throw notFound('Screen', id ?? '(first)', `Known screens: ${doc.screens.map((x) => `${x.id} (${x.name})`).join(', ')}`);
  return s;
}
function checkType(type: string, variant?: string) {
  const d = BLOCKS[type];
  if (!d) throw invalid(`Unknown block type "${type}".`, `Known types: ${Object.keys(BLOCKS).join(', ')}.`);
  if (variant && d.variants && !d.variants.includes(variant)) throw invalid(`Block "${type}" has no variant "${variant}".`, `Variants: ${d.variants.join(', ')}.`);
}
/** Set a deep value by dotted path (`items.0.title`). Creates intermediate objects/arrays. */
export function setPath(target: P, path: string, value: unknown) {
  const keys = path.split('.').filter(Boolean);
  if (!keys.length) throw invalid('set_prop needs a non-empty `path` such as "headline" or "items.0.title".');
  if (keys.some((k) => k === '__proto__' || k === 'constructor' || k === 'prototype')) throw invalid('Invalid path segment.');
  let cur: Record<string, unknown> = target;
  keys.slice(0, -1).forEach((k, i) => {
    if (cur[k] === null || typeof cur[k] !== 'object') cur[k] = /^\d+$/.test(keys[i + 1]) ? [] : {};
    cur = cur[k] as Record<string, unknown>;
  });
  const last = keys[keys.length - 1];
  if (value === null && Array.isArray(cur)) (cur as unknown[]).splice(Number(last), 1);
  else if (value === null) delete cur[last];
  else cur[last] = value;
}

/** Apply edit operations to a (cloned) UI document. Only the targeted blocks change. */
export function applyUiOps(input: UIDoc, ops: UiOp[]): { doc: UIDoc; results: { op: string; ok: true; affected: string[] }[] } {
  const doc = deepClone(input);
  const results: { op: string; ok: true; affected: string[] }[] = [];
  ops.forEach((op, i) => {
    try {
      switch (op.op) {
        case 'update_block': {
          const { block } = findBlock(doc, op.block_id);
          if (op.variant) { checkType(block.type, op.variant); block.variant = op.variant; }
          if (op.props) for (const [k, v] of Object.entries(op.props)) { if (v === null) delete block.props[k]; else block.props[k] = v; }
          results.push({ op: op.op, ok: true, affected: [block.id] });
          break;
        }
        case 'set_prop': {
          const { block } = findBlock(doc, op.block_id);
          setPath(block.props, op.path, op.value);
          results.push({ op: op.op, ok: true, affected: [block.id] });
          break;
        }
        case 'add_block': {
          checkType(op.type, op.variant);
          const b: UIBlock = { id: newId('blk'), type: op.type, ...(op.variant ? { variant: op.variant } : {}), props: op.props ?? {} };
          let screen = screenOf(doc, op.screen_id), index = op.index ?? screen.blocks.length;
          if (op.after) { const hit = findBlock(doc, op.after); screen = hit.screen; index = hit.index + 1; }
          else if (op.index === undefined && screen.layout === 'page') { const f = screen.blocks.findIndex((x) => x.type === 'footer'); if (f >= 0 && op.type !== 'footer') index = f; }
          screen.blocks.splice(Math.max(0, Math.min(screen.blocks.length, index)), 0, b);
          results.push({ op: op.op, ok: true, affected: [b.id] });
          break;
        }
        case 'remove_block': { const h = findBlock(doc, op.block_id); h.screen.blocks.splice(h.index, 1); results.push({ op: op.op, ok: true, affected: [op.block_id] }); break; }
        case 'move_block': { const h = findBlock(doc, op.block_id); h.screen.blocks.splice(h.index, 1); h.screen.blocks.splice(Math.max(0, Math.min(h.screen.blocks.length, op.index)), 0, h.block); results.push({ op: op.op, ok: true, affected: [op.block_id] }); break; }
        case 'duplicate_block': { const h = findBlock(doc, op.block_id); const c = { ...deepClone(h.block), id: newId('blk') }; h.screen.blocks.splice(h.index + 1, 0, c); results.push({ op: op.op, ok: true, affected: [c.id] }); break; }
        case 'update_theme': {
          try { doc.theme = patchTheme(doc.theme, { ...(op.theme ?? {}), description: doc.meta.description }); }
          catch (e) { throw invalid((e as Error).message); }
          results.push({ op: op.op, ok: true, affected: ['theme'] });
          break;
        }
        case 'add_screen': {
          const layout = op.layout ?? doc.screens[0]?.layout ?? 'page';
          for (const b of op.blocks ?? []) checkType(b.type, b.variant);
          const s: UIScreen = { id: newId('scr'), name: op.name, layout, blocks: (op.blocks ?? []).map((b) => ({ id: newId('blk'), type: b.type, ...(b.variant ? { variant: b.variant } : {}), props: b.props ?? {} })), shell: op.shell ?? (layout === 'mobile' ? doc.screens.find((x) => x.shell?.tabs)?.shell : undefined) };
          doc.screens.push(s);
          results.push({ op: op.op, ok: true, affected: [s.id] });
          break;
        }
        case 'remove_screen': {
          if (doc.screens.length <= 1) throw invalid('A design must keep at least one screen.');
          const s = screenOf(doc, op.screen_id); doc.screens.splice(doc.screens.indexOf(s), 1);
          results.push({ op: op.op, ok: true, affected: [s.id] });
          break;
        }
        case 'update_screen': {
          const s = screenOf(doc, op.screen_id);
          if (op.name) s.name = op.name;
          if (op.shell) s.shell = { ...(s.shell ?? {}), ...op.shell };
          results.push({ op: op.op, ok: true, affected: [s.id] });
          break;
        }
        default:
          throw invalid(`Unknown op "${(op as { op: string }).op}".`, 'Valid ops: update_block, set_prop, add_block, remove_block, move_block, duplicate_block, update_theme, add_screen, remove_screen, update_screen.');
      }
    } catch (e) {
      if (e instanceof AdiError) throw new AdiError(e.code, `Operation #${i + 1} (${op.op}) failed: ${e.message}`, { hint: e.hint, details: { index: i, op } });
      throw e;
    }
  });
  return { doc, results };
}

/** Compact outline of a UI document for agents. */
export function describeUi(doc: UIDoc) {
  const brief = (v: unknown): unknown => {
    if (typeof v === 'string') return v.length > 70 ? `${v.slice(0, 67)}…` : v;
    if (Array.isArray(v)) return `[${v.length} items]`;
    if (v && typeof v === 'object') return '{…}';
    return v;
  };
  return doc.screens.map((s) => ({
    id: s.id, name: s.name, layout: s.layout,
    blocks: s.blocks.map((b) => ({ id: b.id, type: b.type, ...(b.variant ? { variant: b.variant } : {}), props: Object.fromEntries(Object.entries(b.props).map(([k, v]) => [k, brief(v)])) })),
  }));
}
