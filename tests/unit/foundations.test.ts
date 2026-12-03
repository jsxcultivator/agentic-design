import { describe, expect, it } from 'vitest';
import { contrastRatio, ensureContrast, fromOklch, parseColor, toOklch, tonalScale, rng, hashString, AdiError } from '@adi/shared';
import { THEMES, applyPalette, checkBrandConsistency, generatePalette, generateTokens, patchTheme, resolveTheme, themeToTailwindCss, tokensToCssVars, tokensToDTCG } from '@adi/design-system';

describe('colour', () => {
  it('parses hex, short hex, alpha hex and rgb()', () => {
    expect(parseColor('#fff')).toMatchObject({ r: 255, g: 255, b: 255 });
    expect(parseColor('#2440E6')).toMatchObject({ r: 0x24, g: 0x40, b: 0xe6 });
    expect(parseColor('#00000080')!.a).toBeCloseTo(0.5, 1);
    expect(parseColor('rgb(10, 20, 30)')).toMatchObject({ r: 10, g: 20, b: 30 });
    expect(parseColor('nonsense')).toBeNull();
  });
  it('computes WCAG contrast', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 0);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 1);
  });
  it('round-trips through OKLCH and stays in gamut', () => {
    for (const c of ['#2440e6', '#ff4f2e', '#0a0f1f', '#f4f6f8']) expect(contrastRatio(fromOklch(toOklch(c)), c)).toBeLessThan(1.05);
    expect(fromOklch({ l: 0.7, c: 0.9, h: 140 })).toMatch(/^#[0-9a-f]{6}$/);
  });
  it('ensureContrast reaches the target', () => {
    expect(contrastRatio(ensureContrast('#9aa0a6', '#ffffff', 4.5), '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(ensureContrast('#333333', '#111111', 4.5), '#111111')).toBeGreaterThanOrEqual(4.5);
  });
  it('builds an 11-step tonal scale ordered light to dark', () => {
    const s = tonalScale('#2440E6');
    expect(Object.keys(s)).toHaveLength(11);
    expect(contrastRatio(s['50'], '#000000')).toBeGreaterThan(contrastRatio(s['900'], '#000000'));
  });
  it('rng is deterministic', () => {
    const a = rng(42), b = rng(42);
    expect([a.next(), a.next(), a.int(1, 9)]).toEqual([b.next(), b.next(), b.int(1, 9)]);
    expect(hashString('abc')).toBe(hashString('abc'));
  });
  it('AdiError carries code, status and hint', () => {
    const e = new AdiError('not_found', 'nope', { hint: 'try x' });
    expect(e.status).toBe(404);
    expect(e.toJSON()).toEqual({ code: 'not_found', message: 'nope', hint: 'try x' });
  });
});

describe('design system', () => {
  it('every built-in theme has accessible body text and readable brand buttons', () => {
    for (const t of THEMES) {
      expect(contrastRatio(t.colors.ink, t.colors.bg), `${t.name} ink/bg`).toBeGreaterThanOrEqual(7);
      expect(contrastRatio(t.colors.muted, t.colors.bg), `${t.name} muted/bg`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(t.colors.onBrand, t.colors.brand), `${t.name} onBrand/brand`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('maps style words to a matching art direction', () => {
    expect(resolveTheme({ style: 'luxury gold exclusive' }).name).toBe('obsidian-gold');
    expect(resolveTheme({ style: 'minimal, editorial, sophisticated' }).name).toBe('porcelain');
    expect(resolveTheme({ style: 'developer terminal' }).name).toBe('graphite-lime');
    expect(resolveTheme({ style: 'fintech', description: 'banking app' }).name).toBe('ocean-fintech');
  });
  it('honours dark/light requests and custom palettes', () => {
    expect(resolveTheme({ style: 'minimal editorial', dark: true }).dark).toBe(true);
    expect(resolveTheme({ style: 'dark tech', dark: false }).dark).toBe(false);
    const t = resolveTheme({ style: 'minimal', palette: ['#5B3DF5', '#FFB020'] });
    expect(t.colors.brand.toLowerCase()).toBe('#5b3df5');
    expect(contrastRatio(t.colors.onBrand, t.colors.brand)).toBeGreaterThanOrEqual(4.5);
  });
  it('is deterministic and varies with the variant index', () => {
    expect(resolveTheme({ style: 'bold modern', seed: 3 })).toEqual(resolveTheme({ style: 'bold modern', seed: 3 }));
    const names = new Set([0, 1, 2, 3].map((variant) => resolveTheme({ style: 'bold modern', variant }).name));
    expect(names.size).toBeGreaterThan(1);
  });
  it('patchTheme changes only what is asked', () => {
    const base = resolveTheme({ theme: 'porcelain' });
    const p = patchTheme(base, { colors: { brand: '#E4002B' }, fonts: { display: 'Archivo' }, radius: 0 });
    expect(p.colors.brand).toBe('#E4002B');
    expect(p.colors.bg).toBe(base.colors.bg);
    expect(p.fonts.display).toBe('Archivo');
    expect(p.fonts.body).toBe(base.fonts.body);
    expect(p.radius).toBe(0);
    expect(() => patchTheme(base, { theme: 'no-such-theme' })).toThrow(/Unknown theme/);
  });
  it('applyPalette keeps brand visible on the page', () => {
    const t = applyPalette(resolveTheme({ theme: 'porcelain' }), ['#F5F6F7']);
    expect(contrastRatio(t.colors.brand, t.colors.bg)).toBeGreaterThanOrEqual(2.2);
  });
  it('generates tokens in DTCG, CSS and Tailwind forms', () => {
    const theme = resolveTheme({ theme: 'cobalt-paper' });
    const tokens = generateTokens(theme);
    expect(tokens.color.brand).toBe(theme.colors.brand);
    expect(Object.keys(tokens.color.brandScale as object)).toContain('500');
    const dtcg = tokensToDTCG(tokens) as unknown as { color: { brand: { $type: string; $value: string } } };
    expect(dtcg.color.brand).toEqual({ $type: 'color', $value: theme.colors.brand });
    expect(tokensToCssVars(tokens)).toContain(`--color-brand: ${theme.colors.brand};`);
    const tw = themeToTailwindCss(theme);
    expect(tw).toContain('@theme static');
    expect(tw).toContain('--color-surface2:');
    expect(tw).toContain('@utility display');
  });
  it('flags off-palette colours and fonts', () => {
    const theme = resolveTheme({ theme: 'porcelain' });
    expect(checkBrandConsistency(theme, { colors: [theme.colors.ink, theme.colors.brand], fonts: [theme.fonts.body] }).passed).toBe(true);
    const bad = checkBrandConsistency(theme, { colors: ['#ff00ff'], fonts: ['Anton'] });
    expect(bad.issues.map((i) => i.code).sort()).toEqual(['off_brand_font', 'off_palette_color']);
  });
  it('generates palettes for every scheme', () => {
    for (const s of ['complementary', 'analogous', 'triadic', 'split', 'mono'] as const) expect(generatePalette('#2440E6', s).accent).toMatch(/^#[0-9a-f]{6}$/);
  });
});
