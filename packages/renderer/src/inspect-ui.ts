import { type InspectionIssue, type InspectionReport, type UIDoc, type Viewport, VIEWPORTS, contrastRatio } from '@adi/shared';
import { renderScreenHtml, findScreen } from '@adi/ui-engine';
import { evaluateInPage } from './browser.ts';
import { summarize } from './inspect-graphic.ts';

export const UI_CHECKS = ['horizontal_overflow', 'clipped_content', 'contrast', 'text_size', 'tap_targets', 'image_alt', 'heading_structure', 'responsiveness', 'empty_blocks'];

/**
 * Runs inside the sandboxed page (plain JS source: no bundler helpers may leak in).
 * Collects geometry and computed-style facts; all judgement happens back in Node.
 */
const PROBE = String.raw`(() => {
  const vw = window.innerWidth;
  const blockOf = (el) => { const b = el.closest('[data-adi-block]'); return b ? b.getAttribute('data-adi-block') : null; };
  const rgba = (s) => { const m = s && s.match(/rgba?\(([^)]+)\)/); if (!m) { const c = s && s.match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)/); if (c) return [c[1]*255, c[2]*255, c[3]*255, c[4] === undefined ? 1 : +c[4]]; return null; } const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat); return [p[0], p[1], p[2], p[3] === undefined ? 1 : p[3]]; };
  const over = (top, bot) => { const a = top[3]; return [top[0]*a + bot[0]*(1-a), top[1]*a + bot[1]*(1-a), top[2]*a + bot[2]*(1-a), 1]; };
  const bgOf = (el) => {
    const layers = []; let n = el, image = false;
    while (n && n.nodeType === 1) {
      const cs = getComputedStyle(n);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') image = true;
      const c = rgba(cs.backgroundColor);
      if (c && c[3] > 0) { layers.push(c); if (c[3] >= 0.99) break; }
      n = n.parentElement;
    }
    let base = [255, 255, 255, 1];
    for (let i = layers.length - 1; i >= 0; i--) base = over(layers[i], base);
    return { color: base, image };
  };
  const visible = (el, r) => { if (r.width < 1 || r.height < 1) return false; const d = el.closest('details:not([open])'); if (d && !el.closest('summary')) return false; if (el.closest('.sr-only')) return false; const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05; };
  const clippedAncestor = (el) => { let n = el.parentElement; while (n) { const cs = getComputedStyle(n); if (cs.overflowX !== 'visible' || cs.overflow !== 'visible') return true; n = n.parentElement; } return false; };
  const out = { vw, scrollWidth: document.documentElement.scrollWidth, pageHeight: document.documentElement.scrollHeight, overflow: [], clipped: [], text: [], taps: [], images: [], headings: [], blocks: [] };
  const all = document.body.querySelectorAll('*');
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (!visible(el, r)) continue;
    const cs = getComputedStyle(el);
    const decorative = el.closest('[aria-hidden="true"],[role="img"],svg') !== null;
    if ((r.right > vw + 1.5 || r.left < -1.5) && !clippedAncestor(el) && cs.position !== 'fixed' && !decorative) out.overflow.push({ block: blockOf(el), tag: el.tagName.toLowerCase(), right: Math.round(r.right), left: Math.round(r.left), width: Math.round(r.width), text: (el.textContent || '').trim().slice(0, 40) });
    if (el.scrollWidth > el.clientWidth + 2 && cs.overflowX === 'hidden' && cs.textOverflow !== 'ellipsis' && el.children.length === 0 && !decorative) out.clipped.push({ block: blockOf(el), tag: el.tagName.toLowerCase(), text: (el.textContent || '').trim().slice(0, 40), by: el.scrollWidth - el.clientWidth });
    const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim().length > 1);
    if (own && !decorative && el.tagName !== 'OPTION') {
      const fg = rgba(cs.color); const bg = bgOf(el);
      if (fg) out.text.push({ block: blockOf(el), tag: el.tagName.toLowerCase(), text: el.textContent.trim().slice(0, 40), size: parseFloat(cs.fontSize), weight: parseInt(cs.fontWeight, 10) || 400, fg: over([fg[0], fg[1], fg[2], fg[3] * (+cs.opacity || 1)], bg.color), bg: bg.color, image: bg.image, hidden: el.closest('.sr-only') !== null });
    }
    if (/^(A|BUTTON|SUMMARY|SELECT)$/.test(el.tagName) || (el.tagName === 'INPUT' && el.type !== 'hidden')) {
      const inline = el.tagName === 'A' && cs.display.startsWith('inline') && el.parentElement && /^(P|LI|SPAN|FIGCAPTION|DD)$/.test(el.parentElement.tagName);
      const wrap = el.tagName === 'INPUT' ? el.closest('label') : null;
      const rr = wrap ? wrap.getBoundingClientRect() : r;
      out.taps.push({ block: blockOf(el), tag: el.tagName.toLowerCase(), w: Math.round(rr.width), h: Math.round(rr.height), inline, text: (el.textContent || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').trim().slice(0, 30) });
    }
    if (el.tagName === 'IMG') out.images.push({ block: blockOf(el), alt: el.getAttribute('alt'), src: (el.getAttribute('src') || '').slice(0, 40) });
    if (/^H[1-6]$/.test(el.tagName)) out.headings.push({ block: blockOf(el), level: +el.tagName[1], text: el.textContent.trim().slice(0, 40) });
  }
  for (const b of document.querySelectorAll('[data-adi-block]')) {
    const kids = Array.from(b.querySelectorAll('*')); let h = 0, w = 0;
    for (const k of kids) { const r = k.getBoundingClientRect(); h = Math.max(h, r.height); w = Math.max(w, r.width); }
    out.blocks.push({ id: b.getAttribute('data-adi-block'), type: b.getAttribute('data-adi-type'), height: Math.round(h), width: Math.round(w), empty: (b.textContent || '').trim().length === 0 && !b.querySelector('svg,img') });
  }
  return out;
})()`;

interface Probe {
  vw: number; scrollWidth: number; pageHeight: number;
  overflow: { block: string | null; tag: string; right: number; left: number; width: number; text: string }[];
  clipped: { block: string | null; tag: string; text: string; by: number }[];
  text: { block: string | null; tag: string; text: string; size: number; weight: number; fg: number[]; bg: number[]; image: boolean; hidden: boolean }[];
  taps: { block: string | null; tag: string; w: number; h: number; inline: boolean; text: string }[];
  images: { block: string | null; alt: string | null; src: string }[];
  headings: { block: string | null; level: number; text: string }[];
  blocks: { id: string; type: string; height: number; width: number; empty: boolean }[];
}
const rgb = (c: number[]) => ({ r: c[0], g: c[1], b: c[2] });

function judge(p: Probe, vp: Viewport, screenId: string, mobile: boolean): InspectionIssue[] {
  const issues: InspectionIssue[] = [];
  const name = vp.name ?? `${vp.width}px`;
  const push = (i: InspectionIssue) => issues.push({ ...i, screenId, viewport: name });
  if (p.scrollWidth > p.vw + 1) {
    const culprits = p.overflow.filter((o) => o.right > p.vw + 1).sort((a, b) => b.right - a.right).slice(0, 3);
    push({ code: 'horizontal_overflow', severity: 'error', elementId: culprits[0]?.block ?? undefined, message: `Page is ${p.scrollWidth - p.vw}px wider than the ${name} viewport, causing horizontal scrolling.`, suggestion: culprits.length ? `Constrain: ${culprits.map((c) => `<${c.tag}> "${c.text}" in block ${c.block ?? '?'} (extends to ${c.right}px)`).join('; ')}. Shorten the content or allow it to wrap.` : 'Find fixed-width content and let it shrink or wrap.', data: { overflowPx: p.scrollWidth - p.vw, culprits } });
  }
  const seenClip = new Set<string>();
  for (const c of p.clipped) { const k = `${c.block}|${c.text}`; if (seenClip.has(k)) continue; seenClip.add(k); push({ code: 'clipped_content', severity: 'warning', elementId: c.block ?? undefined, message: `Text "${c.text}" is cut off by ${c.by}px in block ${c.block ?? '?'} at ${name}.`, suggestion: 'Shorten the text or give the element more room.' }); }
  const seenC = new Set<string>();
  for (const t of p.text) {
    if (t.hidden || t.image) continue;
    const ratio = contrastRatio(rgb(t.fg), rgb(t.bg));
    const large = t.size >= 24 || (t.size >= 18.66 && t.weight >= 700);
    const need = large ? 3 : 4.5;
    const key = `${t.block}|${t.text}`;
    if (ratio < need && !seenC.has(key)) { seenC.add(key); push({ code: 'low_contrast', severity: ratio < need * 0.67 ? 'error' : 'warning', elementId: t.block ?? undefined, message: `"${t.text}" (${Math.round(t.size)}px) has ${ratio.toFixed(2)}:1 contrast; WCAG AA needs ${need}:1.`, suggestion: 'Darken/lighten the text colour or adjust the theme (update_theme colors.muted / colors.ink).', data: { ratio: +ratio.toFixed(2), required: need } }); }
    if (t.size < 11 && !seenC.has(`s${key}`)) { seenC.add(`s${key}`); push({ code: 'text_too_small', severity: 'warning', elementId: t.block ?? undefined, message: `"${t.text}" renders at ${t.size}px.`, suggestion: 'Body text should be at least 14px on web and 12px for captions.' }); }
  }
  if (mobile || vp.width <= 480) {
    const seenT = new Set<string>();
    for (const t of p.taps) {
      if (t.inline || (t.w >= 40 && t.h >= 40)) continue;
      if (t.h >= 40 && t.w >= 24) continue; // tall enough; narrow text buttons are acceptable
      const key = `${t.block}|${t.text}`;
      if (seenT.has(key)) continue; seenT.add(key);
      push({ code: 'small_tap_target', severity: t.h < 28 ? 'warning' : 'info', elementId: t.block ?? undefined, message: `Tap target <${t.tag}> "${t.text}" is ${t.w}x${t.h}px at ${name}.`, suggestion: 'Interactive targets should be at least 44x44px on touch screens.', data: { width: t.w, height: t.h } });
    }
  }
  for (const im of p.images) if (im.alt === null) push({ code: 'missing_alt', severity: 'warning', elementId: im.block ?? undefined, message: 'Image has no alt attribute.', suggestion: 'Provide alt text, or alt="" if decorative.' });
  const h1 = p.headings.filter((h) => h.level === 1);
  if (!mobile) {
    if (h1.length === 0 && p.headings.length > 0) push({ code: 'no_h1', severity: 'warning', message: 'The page has no <h1>.', suggestion: 'Add a hero or page title as the single top-level heading.' });
    if (h1.length > 1) push({ code: 'multiple_h1', severity: 'warning', elementId: h1[1].block ?? undefined, message: `The page has ${h1.length} <h1> elements.`, suggestion: 'Keep one <h1>; demote the others.' });
    for (let i = 1; i < p.headings.length; i++) if (p.headings[i].level - p.headings[i - 1].level > 1) { push({ code: 'heading_skip', severity: 'info', elementId: p.headings[i].block ?? undefined, message: `Heading level jumps from h${p.headings[i - 1].level} to h${p.headings[i].level} at "${p.headings[i].text}".`, suggestion: 'Do not skip heading levels.' }); break; }
  }
  for (const b of p.blocks) if (b.empty || b.height < 4) push({ code: 'empty_block', severity: 'warning', elementId: b.id, message: `Block ${b.id} (${b.type}) renders no visible content at ${name}.`, suggestion: 'Fill in its props or remove it.', fix: [{ op: 'remove_block', block_id: b.id }] });
  return issues;
}

export interface UiInspectOptions { designId?: string; screenId?: string; viewports?: (string | Viewport)[] }
/** Render each screen in a real browser at several viewports and report layout, contrast and accessibility problems. */
export async function inspectUi(doc: UIDoc, o: UiInspectOptions = {}): Promise<InspectionReport> {
  const issues: InspectionIssue[] = [];
  const screens = o.screenId ? [findScreen(doc, o.screenId)] : doc.screens;
  for (const screen of screens) {
    const mobile = screen.layout === 'mobile';
    const vps: Viewport[] = (o.viewports?.length ? o.viewports : mobile ? ['mobile'] : doc.meta.responsive === false ? ['desktop'] : ['desktop', 'tablet', 'mobile'])
      .map((v) => (typeof v === 'string' ? VIEWPORTS[v] ?? VIEWPORTS.desktop : v));
    const html = await renderScreenHtml(doc, screen.id, { annotate: true });
    for (const vp of vps) {
      const probe = await evaluateInPage<Probe>(html, { ...vp, deviceScaleFactor: 1 }, PROBE);
      issues.push(...judge(probe, vp, screen.id, mobile));
    }
  }
  // The same problem at several viewports is one finding; keep the first and note the rest.
  const merged = new Map<string, InspectionIssue>();
  for (const i of issues) {
    const k = `${i.code}|${i.screenId}|${i.elementId}|${i.message.replace(/ at \w+\.?$/, '').replace(/\d+px/g, '')}`;
    const prev = merged.get(k);
    if (prev) { if (!String(prev.viewport).includes(String(i.viewport))) prev.viewport = `${prev.viewport}, ${i.viewport}`; } else merged.set(k, { ...i });
  }
  return summarize([...merged.values()], UI_CHECKS, o.designId);
}
