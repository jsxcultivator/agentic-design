import { describe, expect, it } from 'vitest';
import type { GraphicDoc, TextElement } from '@adi/shared';
import {
  ART_KINDS, GRAPHIC_TYPES, LOGO_CONCEPTS, RECIPES, applyGraphicOps, artboardToSvg, availableWeights, composeGraphic, composeIllustration, composeLogo,
  deriveContent, describeGraphic, extractBrand, findFontFile, fitText, flatten, iconMarkup, layoutText, listFonts, locate, measureLine, searchIcons,
} from '@adi/graphics-engine';
import { inspectGraphic, rasterizeSvg, renderArtboard, textInkBox } from '@adi/renderer';
import { imageInfo } from '../helpers.ts';

const content = { headline: 'Meet the new Northwind', subheadline: 'Faster, calmer, and built around the way your team already works.', cta: 'Try it free', eyebrow: 'Now in beta', brand: 'Northwind' };
const make = (over: Record<string, unknown> = {}) => composeGraphic({ type: 'instagram_post', description: 'Launch announcement for Northwind', style: 'bold tech', content, ...over }).doc;
const byRole = (doc: GraphicDoc, role: string) => flatten(doc.artboards[0].elements).find((e) => e.role === role && e.type === 'text') as TextElement;

describe('fonts and text layout', () => {
  it('bundles every listed font family with at least one weight', () => {
    const fonts = listFonts();
    expect(fonts.length).toBeGreaterThanOrEqual(18);
    for (const f of fonts) { expect(f.weights.length, f.family).toBeGreaterThan(0); expect(findFontFile(f.family, 400), f.family).not.toBeNull(); }
    expect(availableWeights('Inter')).toEqual(expect.arrayContaining([400, 500, 600, 700, 800]));
  });
  it('measures text proportionally to font size and weight', () => {
    const a = measureLine('Design systems', { fontFamily: 'Inter', fontSize: 40, fontWeight: 400 });
    expect(measureLine('Design systems', { fontFamily: 'Inter', fontSize: 80, fontWeight: 400 })).toBeCloseTo(a * 2, 0);
    expect(measureLine('Design systems', { fontFamily: 'Inter', fontSize: 40, fontWeight: 800 })).toBeGreaterThan(a);
    expect(measureLine('Design systems', { fontFamily: 'Inter', fontSize: 40, letterSpacing: 0.1 })).toBeGreaterThan(a);
  });
  it('wraps within the box and balances lines', () => {
    const style = { fontFamily: 'Inter', fontSize: 40, fontWeight: 600 };
    const l = layoutText('The quick brown fox jumps over the lazy dog near the river', style, 420);
    expect(l.lines.length).toBeGreaterThan(1);
    for (const w of l.lineWidths) expect(w).toBeLessThanOrEqual(420.5);
    const bal = layoutText('The quick brown fox jumps over the lazy dog near the river', style, 420, { balance: true });
    expect(bal.lines.length).toBe(l.lines.length);
    expect(Math.max(...bal.lineWidths) - Math.min(...bal.lineWidths)).toBeLessThanOrEqual(Math.max(...l.lineWidths) - Math.min(...l.lineWidths) + 1);
    expect(layoutText('one\ntwo', style).lines).toEqual(['one', 'two']);
  });
  it('fits text to the largest size that stays inside the box', () => {
    const l = fitText('Ship faster. Sleep better.', { fontFamily: 'Space Grotesk', fontWeight: 700, lineHeight: 1 }, { maxWidth: 900, maxHeight: 300, maxSize: 400, maxLines: 3 });
    expect(l.width).toBeLessThanOrEqual(900.5);
    expect(l.height).toBeLessThanOrEqual(300.5);
    expect(l.fontSize).toBeGreaterThan(60);
    expect(l.overflow).toBe(false);
  });
  it('finds icons by name and tag', () => {
    expect(iconMarkup('arrow-right')).toContain('<path');
    expect(iconMarkup('../../etc/passwd')).toBeNull();
    expect(searchIcons('wallet')).toContain('wallet');
  });
});

describe('copy derivation', () => {
  it('keeps supplied copy and fills only what is missing', () => {
    const { content: c, derived } = deriveContent({ description: 'Sale for a fashion brand', content: { headline: 'Exact words' } });
    expect(c.headline).toBe('Exact words');
    expect(derived).not.toContain('headline');
  });
  it('writes domain-appropriate copy from a bare description', () => {
    const { content: c, derived } = deriveContent({ description: 'A premium promotional graphic for a technology brand', type: 'instagram_post' });
    expect(c.headline!.length).toBeGreaterThan(5);
    expect(derived).toEqual(expect.arrayContaining(['headline', 'cta']));
  });
  it('extracts brand names', () => {
    expect(extractBrand('Launch post for Northwind Labs about analytics')).toBe('Northwind Labs');
    expect(extractBrand('a poster for a jazz festival')).toBeUndefined();
  });
});

describe('composition', () => {
  it('is deterministic for the same brief', () => {
    const strip = (d: GraphicDoc) => JSON.stringify(d).replace(/"id":"[^"]+"/g, '"id":""');
    expect(strip(make())).toBe(strip(make()));
  });
  it('produces editable roles and keeps every text inside the artboard for all types and layouts', async () => {
    const briefs = [
      ...Object.keys(GRAPHIC_TYPES).filter((t) => t !== 'logo' && t !== 'illustration').map((type) => ({ type })),
      ...Object.keys(RECIPES).filter((l) => l !== 'slide' && l !== 'blank').map((layout) => ({ layout, ...(layout === 'stat' ? { content: { ...content, stat: '40% OFF' } } : {}) })),
      ...['luxury gold', 'playful vibrant', 'organic wellness', 'swiss poster', 'retro vintage', 'sport energy'].map((style) => ({ style })),
      ...[1, 2, 3, 4, 5].map((variant) => ({ variant })),
      { dimensions: { width: 320, height: 1200 } }, { dimensions: { width: 3000, height: 400 } },
      { type: 'presentation_slide', content: { headline: 'Q3 in three numbers', bullets: ['Revenue grew 38%', 'Retention reached 124%', 'Payback fell to 9 months'], stat: '38%', brand: 'Northwind' } },
    ];
    for (const b of briefs) {
      const doc = make(b);
      const ab = doc.artboards[0];
      const label = JSON.stringify(b);
      expect(byRole(doc, 'headline'), label).toBeTruthy();
      for (const el of flatten(ab.elements)) {
        if (el.type !== 'text') continue;
        const box = textInkBox(el);
        expect(box.x, `${label} ${el.role} left`).toBeGreaterThanOrEqual(-1);
        expect(box.y, `${label} ${el.role} top`).toBeGreaterThanOrEqual(-1);
        expect(box.x + box.width, `${label} ${el.role} right`).toBeLessThanOrEqual(ab.width + 1);
        expect(box.y + box.height, `${label} ${el.role} bottom`).toBeLessThanOrEqual(ab.height + 1);
      }
      const report = await inspectGraphic(doc);
      expect(report.issues.filter((i) => i.severity === 'error').map((i) => `${i.code}: ${i.message}`), label).toEqual([]);
    }
  }, 240_000);
  it('changes layout across variants', () => {
    expect(new Set([0, 1, 2, 3, 4].map((variant) => make({ variant }).meta.recipe)).size).toBeGreaterThanOrEqual(3);
  });
  it('rejects unknown layouts and impossible sizes with helpful errors', () => {
    expect(() => make({ layout: 'nope' })).toThrow(/Unknown layout/);
    expect(() => make({ dimensions: { width: 4, height: 4 } })).toThrow(/out of range/);
  });
  it('builds logo systems for every concept', () => {
    for (const concept of LOGO_CONCEPTS) {
      const { doc } = composeLogo({ name: 'Northwind', tagline: 'Analytics for humans', concept });
      expect(doc.artboards.map((a) => a.name)).toEqual(['Primary lockup', 'Reversed lockup', 'Stacked lockup', 'App icon / mark']);
      expect(flatten(doc.artboards[0].elements).some((e) => e.type === 'text' && e.text === 'Northwind')).toBe(true);
    }
    expect(() => composeLogo({ name: '' })).toThrow(/needs `name`/);
  });
  it('draws every procedural illustration style', async () => {
    for (const art of ART_KINDS) {
      const { doc } = composeIllustration({ description: 'test', art, dimensions: { width: 400, height: 300 } });
      const png = await renderArtboard(doc.artboards[0]);
      expect((await imageInfo(png.data)).variation, art).toBeGreaterThan(5);
    }
  });
});

describe('SVG serialisation and rasterising', () => {
  it('outlines text by default and keeps live text on request', () => {
    const ab = make().artboards[0];
    const outlined = artboardToSvg(ab);
    expect(outlined).not.toContain('<text');
    expect(outlined).not.toMatch(/NaN|undefined/);
    const live = artboardToSvg(ab, { text: 'live' });
    expect(live).toContain('<text');
    expect(live).toContain('Northwind</tspan>');
  });
  it('emits data-id attributes for the editor and escapes user text', () => {
    const doc = make({ content: { ...content, headline: 'Fish & <Chips> "now"' } });
    const svg = artboardToSvg(doc.artboards[0], { ids: true, text: 'live' });
    expect(svg).toContain(`data-id="${byRole(doc, 'headline').id}"`);
    expect(svg).toContain('Fish &amp;');
    expect(svg).not.toContain('<Chips>');
  });
  it('renders PNG, JPEG and WebP at the requested scale', async () => {
    const ab = make().artboards[0];
    const png = await renderArtboard(ab);
    expect(await imageInfo(png.data)).toMatchObject({ format: 'png', width: 1080, height: 1350 });
    expect((await imageInfo(png.data)).variation).toBeGreaterThan(10);
    const half = await renderArtboard(ab, { scale: 0.5, format: 'jpeg' });
    expect(await imageInfo(half.data)).toMatchObject({ format: 'jpeg', width: 540, height: 675 });
    expect((await imageInfo((await renderArtboard(ab, { maxSide: 300, format: 'webp' })).data)).format).toBe('webp');
  });
  it('refuses absurd render sizes and reports broken SVG', async () => {
    await expect(rasterizeSvg('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>', { width: 10000, height: 10000 }, { scale: 4 })).rejects.toMatchObject({ code: 'payload_too_large' });
    await expect(rasterizeSvg('<svg><g>', { width: 10, height: 10 })).rejects.toMatchObject({ code: 'render_failed' });
  });
});

describe('element operations', () => {
  it('updates a single element and leaves the rest untouched', () => {
    const doc = make();
    const head = byRole(doc, 'headline'), sub = byRole(doc, 'subheadline');
    const { doc: next, results } = applyGraphicOps(doc, [{ op: 'update_element', id: head.id, props: { text: 'New words', fill: '#ff0000' } }]);
    expect(results[0].affected).toEqual([head.id]);
    expect(byRole(next, 'headline')).toMatchObject({ text: 'New words', fill: '#ff0000' });
    expect(byRole(next, 'subheadline')).toEqual(sub);
    expect(byRole(doc, 'headline').text).toBe(content.headline); // input is not mutated
    expect(next.meta.edited).toBe(true);
  });
  it('selects by role, resolves font names and auto-sizes text boxes', () => {
    const doc = make();
    const before = byRole(doc, 'subheadline');
    const { doc: next } = applyGraphicOps(doc, [{ op: 'update_element', where: { role: 'subheadline' }, props: { fontFamily: 'fraunces', fontSize: before.fontSize * 2 } }]);
    const after = byRole(next, 'subheadline');
    expect(after.fontFamily).toBe('Fraunces');
    expect(after.height).toBeGreaterThan(before.height);
  });
  it('resizes a button around its new label and keeps the label on one line', () => {
    const doc = make();
    const label = byRole(doc, 'cta');
    const { doc: next } = applyGraphicOps(doc, [{ op: 'update_element', where: { role: 'cta' }, props: { text: 'Start your free 30 day trial' } }]);
    const after = byRole(next, 'cta');
    const bg = locate(next, after.id)!.parent.find((e) => e.type === 'rect')!;
    expect(after.width).toBeGreaterThan(label.width * 1.5);
    expect(bg).toMatchObject({ x: after.x, width: after.width });
    expect(after.x).toBe(label.x); // left-aligned button keeps its left edge
    expect(layoutText(after.text, { fontFamily: after.fontFamily, fontSize: after.fontSize, fontWeight: after.fontWeight }, after.width).lines).toHaveLength(1);
    expect(after.x + after.width).toBeLessThanOrEqual(next.artboards[0].width);
  });
  it('sets longer copy smaller so it stays in its box instead of growing over its neighbours', () => {
    const doc = make();
    const before = byRole(doc, 'headline'), brand = byRole(doc, 'brand');
    const { doc: next } = applyGraphicOps(doc, [{ op: 'update_element', where: { role: 'headline' }, props: { text: 'Know what happened before the meeting ends today' } }]);
    const after = byRole(next, 'headline');
    expect(after.fontSize).toBeLessThan(before.fontSize);
    expect(after.fontSize).toBeGreaterThanOrEqual(before.fontSize * 0.45);
    expect(after.height).toBeLessThanOrEqual(before.height + 1);
    expect(after.y).toBeGreaterThanOrEqual(before.y - 1); // bottom-anchored: it did not climb
    expect(after.y).toBeGreaterThan(brand.y + brand.height);
    // An explicit size is respected as given.
    const forced = byRole(applyGraphicOps(doc, [{ op: 'update_element', where: { role: 'headline' }, props: { text: 'Know what happened before the meeting ends today', fontSize: before.fontSize } }]).doc, 'headline');
    expect(forced.fontSize).toBe(before.fontSize);
  });
  it('keeps edge-pinned elements pinned when the aspect ratio changes', () => {
    const doc = make();
    const next = applyGraphicOps(doc, [{ op: 'resize_artboard', width: 1080, height: 1920 }]).doc;
    const ab = next.artboards[0];
    const brand = byRole(next, 'brand'), cta = byRole(next, 'cta'), head = byRole(next, 'headline');
    expect(brand.y).toBeCloseTo(byRole(doc, 'brand').y, 0); // header stays at the top
    expect(ab.height - (cta.y + cta.height)).toBeCloseTo(1350 - (byRole(doc, 'cta').y + byRole(doc, 'cta').height), 0); // body keeps its bottom margin
    expect(head.x).toBeCloseTo(byRole(doc, 'headline').x, 0);
    expect(head.y).toBeGreaterThan(brand.y + brand.height + 200);
  });
  it('adds, duplicates, reorders, groups, ungroups and removes', () => {
    let doc = make();
    const ab = () => doc.artboards[0];
    let r = applyGraphicOps(doc, [{ op: 'add_element', element: { type: 'rect', x: 10, y: 10, width: 100, height: 50, fill: '#00ff00', name: 'box' } }, { op: 'add_element', element: { type: 'text', text: 'Hello', x: 20, y: 400, fontSize: 40 } }]);
    doc = r.doc;
    const [rectId, textId] = r.results.map((x) => x.affected[0]);
    expect(locate(doc, textId)!.el).toMatchObject({ type: 'text', fontFamily: 'Inter' });
    expect(locate(doc, textId)!.el.width).toBeGreaterThan(50);
    r = applyGraphicOps(doc, [{ op: 'duplicate_element', id: rectId, dx: 30, dy: 0 }]); doc = r.doc;
    const copyId = r.results[0].affected[0];
    expect(locate(doc, copyId)!.el.x).toBe(40);
    doc = applyGraphicOps(doc, [{ op: 'reorder_element', id: rectId, to: 'back' }]).doc;
    expect(ab().elements[0].id).toBe(rectId);
    r = applyGraphicOps(doc, [{ op: 'group_elements', ids: [rectId, copyId], name: 'Boxes' }]); doc = r.doc;
    const groupId = r.results[0].affected[0];
    expect(locate(doc, groupId)!.el).toMatchObject({ type: 'group', x: 10, width: 130 });
    doc = applyGraphicOps(doc, [{ op: 'transform_element', id: groupId, dx: 100 }]).doc;
    expect(locate(doc, rectId)!.el.x).toBe(110);
    doc = applyGraphicOps(doc, [{ op: 'ungroup_element', id: groupId }, { op: 'remove_element', id: copyId }]).doc;
    expect(locate(doc, groupId)).toBeNull();
    expect(locate(doc, copyId)).toBeNull();
    expect(locate(doc, rectId)).not.toBeNull();
  });
  it('aligns, distributes, sets backgrounds and resizes artboards', () => {
    let doc = make();
    const r = applyGraphicOps(doc, [0, 1, 2].map((i) => ({ op: 'add_element' as const, element: { type: 'rect', x: [0, 100, 500][i], y: 50 * i, width: 50, height: 50 } })));
    doc = r.doc;
    const ids = r.results.map((x) => x.affected[0]);
    doc = applyGraphicOps(doc, [{ op: 'distribute_elements', ids, axis: 'horizontal' }, { op: 'align_elements', ids, align: 'top' }, { op: 'align_elements', ids: [ids[0]], align: 'center', relative_to: 'artboard' }]).doc;
    expect(locate(doc, ids[1])!.el.x).toBe(250);
    expect(new Set(ids.map((id) => locate(doc, id)!.el.y)).size).toBe(1);
    expect(locate(doc, ids[0])!.el.x).toBe((1080 - 50) / 2);
    const fill = { type: 'linear' as const, angle: 180, stops: [{ offset: 0, color: '#111111' }, { offset: 1, color: '#333333' }] };
    doc = applyGraphicOps(doc, [{ op: 'set_background', fill }, { op: 'resize_artboard', width: 540, height: 675 }]).doc;
    expect(doc.artboards[0]).toMatchObject({ width: 540, height: 675, background: fill });
    expect(byRole(doc, 'headline').fontSize).toBeCloseTo(byRole(make(), 'headline').fontSize / 2, 0);
  });
  it('explains failures with the operation index and known ids', () => {
    const doc = make();
    expect(() => applyGraphicOps(doc, [{ op: 'remove_element', id: 'el_missing' }])).toThrow(/Operation #1 \(remove_element\) failed: Element "el_missing" was not found/);
    expect(() => applyGraphicOps(doc, [{ op: 'explode' } as never])).toThrow(/Unknown op "explode"/);
    expect(() => applyGraphicOps(doc, [{ op: 'add_element', element: { type: 'image' } }])).toThrow(/need `src`/);
    try { applyGraphicOps(doc, [{ op: 'update_element', where: { role: 'nonexistent' }, props: {} }]); } catch (e) { expect((e as { hint: string }).hint).toContain('inspect_design'); }
  });
  it('describes the layer tree for agents', () => {
    const [ab] = describeGraphic(make());
    expect(ab.size).toEqual([1080, 1350]);
    expect(JSON.stringify(ab.layers)).toContain('"role":"headline"');
  });
});

describe('graphic inspection', () => {
  it('passes a freshly composed design', async () => {
    const r = await inspectGraphic(make());
    expect(r.passed).toBe(true);
    expect(r.score).toBeGreaterThanOrEqual(90);
  });
  it('detects out-of-bounds text, low contrast, overlap, misalignment and tiny type, with usable fixes', async () => {
    const doc = make({ layout: 'bold-type' });
    const head = byRole(doc, 'headline'), sub = byRole(doc, 'subheadline');
    const bg = doc.artboards[0].background as string;
    const broken = applyGraphicOps(doc, [
      { op: 'transform_element', id: head.id, x: 900 },
      { op: 'update_element', id: sub.id, props: { fill: bg } },
      { op: 'add_element', element: { type: 'text', text: 'tiny legal text', x: sub.x + 4, y: 20, fontSize: 9, fill: '#ffffff' } },
      { op: 'add_element', element: { type: 'text', text: 'Overlapping words here', x: sub.x, y: sub.y, fontSize: sub.fontSize, fill: '#ffffff', width: sub.width } },
      { op: 'add_element', element: { type: 'image', src: 'ast_missing', x: 0, y: 0, width: 50, height: 50 } },
    ]).doc;
    const report = await inspectGraphic(broken);
    const codes = report.issues.map((i) => i.code);
    expect(report.passed).toBe(false);
    for (const c of ['out_of_bounds', 'low_contrast', 'text_too_small', 'text_overlap', 'missing_asset', 'misaligned']) expect(codes, c).toContain(c);
    const oob = report.issues.find((i) => i.code === 'out_of_bounds')!;
    expect(oob.elementId).toBe(head.id);
    // Applying the suggested fixes must resolve the issues they belong to.
    const fixes = report.issues.filter((i) => ['out_of_bounds', 'low_contrast', 'text_too_small'].includes(i.code)).flatMap((i) => i.fix ?? []);
    const repaired = applyGraphicOps(broken, fixes as never).doc;
    const after = (await inspectGraphic(repaired)).issues.map((i) => i.code);
    expect(after).not.toContain('out_of_bounds');
    expect(after).not.toContain('low_contrast');
    expect(after).not.toContain('text_too_small');
  });
});

describe('art-directed compositions', () => {
  it('opens a blank artboard that the agent fills element by element', () => {
    const { doc, notes } = composeGraphic({ type: 'poster', layout: 'blank', dimensions: { width: 1200, height: 1600 }, palette: ['#17324F', '#E8DDC6'] });
    expect(doc.artboards[0].elements).toHaveLength(0);
    expect(notes.join(' ')).toContain('add_element');
    const next = applyGraphicOps(doc, [
      { op: 'add_element', element: { type: 'rect', name: 'Paper', role: 'background', x: 0, y: 0, width: 1200, height: 1600, fill: '#E8DDC6' } },
      { op: 'add_element', element: { type: 'text', name: 'Name', role: 'headline', text: 'Hokusai', x: 60, y: 138, width: 1080, height: 350, fontFamily: 'Anton', fontSize: 344, fill: '#17324F', letterSpacing: -0.01 } },
    ] as never).doc;
    expect(next.artboards[0].elements.map((e) => e.name)).toEqual(['Paper', 'Name']);
    expect(artboardToSvg(next.artboards[0])).toContain('fill="#17324f"');
  });

  it('rejects letter spacing given in pixels instead of em, with the fix in the hint', () => {
    const { doc } = composeGraphic({ layout: 'blank' });
    const add = (letterSpacing: number) => applyGraphicOps(doc, [{ op: 'add_element', element: { type: 'text', text: 'Kiln', x: 0, y: 0, fontSize: 200, letterSpacing } }] as never);
    expect(() => add(-4)).toThrow(/letterSpacing/);
    try { add(-4); } catch (e) { expect((e as { hint?: string }).hint).toContain('em'); }
    const ok = add(-0.03).doc;
    expect(() => applyGraphicOps(ok, [{ op: 'update_element', where: { type: 'text' }, props: { letterSpacing: 12 } }] as never)).toThrow(/letterSpacing/);
  });
});
