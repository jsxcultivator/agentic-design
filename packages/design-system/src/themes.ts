import {
  type Theme, type ThemeColors, adjust, bestOn, contrastRatio, ensureContrast, hashString, isColor, isDark, mix, rng, toOklch, fromOklch,
} from '@adi/shared';

type Seed = Omit<Theme, 'colors' | 'fonts' | 'dark'> & {
  c: [bg: string, surface: string, surface2: string, ink: string, muted: string, line: string, brand: string, accent: string];
  f: [display: string, body: string, weight: number, tracking: number, upper?: boolean];
};

/**
 * Curated art directions. Each one is a complete, opinionated pairing of palette,
 * type and shape language, so a matched theme reads as a deliberate choice
 * rather than an averaged default.
 */
const SEEDS: Seed[] = [
  { name: 'ink-electric', c: ['#0A0F1F', '#121933', '#19224A', '#F2F5FF', '#9AA6C7', '#26304F', '#4D7CFF', '#FFB347'], f: ['Space Grotesk', 'Inter', 700, -0.03], radius: 14, density: 'comfortable', decoration: 'grid',
    keywords: ['tech', 'technology', 'modern', 'bold', 'startup', 'ai', 'futuristic', 'dark', 'software', 'data', 'cloud', 'innovation', 'digital'] },
  { name: 'porcelain', c: ['#F4F6F8', '#FFFFFF', '#E9EDF1', '#14181F', '#5B6472', '#DDE2E8', '#1F3A5F', '#B8862B'], f: ['Instrument Serif', 'Inter', 400, -0.02], radius: 6, density: 'spacious', decoration: 'minimal',
    keywords: ['minimal', 'editorial', 'sophisticated', 'premium', 'elegant', 'clean', 'refined', 'analytics', 'calm', 'quiet', 'light', 'magazine', 'saas'] },
  { name: 'obsidian-gold', c: ['#0E0D0C', '#1A1816', '#24211D', '#F3EEE4', '#A39C8E', '#2E2A25', '#C9A45C', '#8FA58A'], f: ['Playfair Display', 'DM Sans', 500, -0.01], radius: 2, density: 'spacious', decoration: 'minimal',
    keywords: ['luxury', 'luxurious', 'gold', 'exclusive', 'fashion', 'jewelry', 'private', 'high-end', 'elegant', 'premium', 'dark', 'boutique', 'hotel', 'jets', 'aviation'] },
  { name: 'citrus-pop', c: ['#FFFBF0', '#FFFFFF', '#FFF0D2', '#1B1B1F', '#5F5B55', '#EADFC8', '#FF4F2E', '#2B59FF'], f: ['Bricolage Grotesque', 'DM Sans', 800, -0.03], radius: 22, density: 'comfortable', decoration: 'geometric',
    keywords: ['playful', 'fun', 'vibrant', 'energetic', 'youth', 'food', 'colorful', 'friendly', 'kids', 'party', 'summer', 'bright', 'pop'] },
  { name: 'forest-calm', c: ['#F1F4EC', '#FFFFFF', '#E3EADB', '#1E2A22', '#5E6B60', '#D3DCCB', '#2F5D46', '#C9822B'], f: ['Fraunces', 'Manrope', 500, -0.02], radius: 18, density: 'spacious', decoration: 'organic',
    keywords: ['organic', 'natural', 'nature', 'wellness', 'health', 'calm', 'eco', 'sustainable', 'green', 'plant', 'yoga', 'farm', 'outdoor', 'earthy'] },
  { name: 'violet-haze', c: ['#120B24', '#1D1436', '#291C4B', '#F5F0FF', '#B1A6CF', '#33255A', '#9B6BFF', '#FF7AC6'], f: ['Syne', 'Inter', 700, -0.02], radius: 20, density: 'comfortable', decoration: 'organic',
    keywords: ['creative', 'gradient', 'music', 'nightlife', 'event', 'web3', 'crypto', 'gaming', 'festival', 'neon', 'dark', 'vibrant', 'party', 'dj', 'social'] },
  { name: 'swiss-red', c: ['#F2F2F0', '#FFFFFF', '#E5E5E2', '#111111', '#555555', '#CFCFCB', '#E4002B', '#111111'], f: ['Archivo', 'Inter', 800, -0.035], radius: 0, density: 'compact', decoration: 'grid',
    keywords: ['swiss', 'brutalist', 'poster', 'typographic', 'grid', 'stark', 'architecture', 'bold', 'modernist', 'exhibition', 'conference', 'international'] },
  { name: 'ocean-fintech', c: ['#F5F8FB', '#FFFFFF', '#E8EEF4', '#0B1B2B', '#52677A', '#D7E0E9', '#0A6E78', '#F0673F'], f: ['Sora', 'Inter', 600, -0.03], radius: 12, density: 'comfortable', decoration: 'minimal',
    keywords: ['finance', 'fintech', 'bank', 'banking', 'trust', 'corporate', 'professional', 'business', 'insurance', 'payments', 'money', 'secure', 'enterprise', 'b2b'] },
  { name: 'mono-noir', c: ['#FFFFFF', '#F4F4F4', '#EAEAEA', '#0A0A0A', '#5C5C5C', '#D9D9D9', '#0A0A0A', '#FF3D00'], f: ['Unbounded', 'Inter', 700, -0.03], radius: 0, density: 'comfortable', decoration: 'minimal',
    keywords: ['monochrome', 'black', 'white', 'contrast', 'fashion', 'stark', 'streetwear', 'gallery', 'portfolio', 'studio', 'minimal'] },
  { name: 'ember-wine', c: ['#2A1215', '#3A1A1E', '#4A2227', '#FFEFE6', '#D2AFA6', '#57292F', '#FF8552', '#FFD166'], f: ['DM Serif Display', 'DM Sans', 400, -0.01], radius: 10, density: 'comfortable', decoration: 'organic',
    keywords: ['warm', 'restaurant', 'food', 'coffee', 'cozy', 'autumn', 'wine', 'bakery', 'dinner', 'cafe', 'rich', 'dark'] },
  { name: 'mint-clinic', c: ['#F3FBF8', '#FFFFFF', '#E0F3EC', '#0F2A26', '#4F6B65', '#CFE6DE', '#0C8F70', '#5B5BD6'], f: ['Manrope', 'Manrope', 800, -0.03], radius: 16, density: 'comfortable', decoration: 'organic',
    keywords: ['fresh', 'medical', 'healthcare', 'clinic', 'friendly', 'app', 'light', 'approachable', 'clean', 'fitness', 'habit', 'mint'] },
  { name: 'retro-print', c: ['#EDE3CF', '#F6EEDD', '#E0D3B8', '#2A2118', '#6B5D4D', '#CDBF9F', '#C5411F', '#2F6F73'], f: ['Bebas Neue', 'Source Serif 4', 400, 0.02, true], radius: 4, density: 'comfortable', decoration: 'grain',
    keywords: ['retro', 'vintage', 'print', 'classic', 'nostalgic', '70s', '80s', 'heritage', 'craft', 'brewery', 'barber'] },
  { name: 'graphite-lime', c: ['#101214', '#181B1F', '#20242A', '#ECEFF1', '#8D979F', '#2B3138', '#B6F23C', '#57C7FF'], f: ['JetBrains Mono', 'Inter', 700, -0.04], radius: 8, density: 'compact', decoration: 'grid',
    keywords: ['developer', 'code', 'terminal', 'hacker', 'engineering', 'cyber', 'security', 'devtools', 'api', 'infrastructure', 'open-source', 'dark'] },
  { name: 'blush-studio', c: ['#FBF1F0', '#FFFFFF', '#F5E1DF', '#2B1B1F', '#7A5F64', '#EBD2CF', '#B4436C', '#C98A5E'], f: ['Fraunces', 'DM Sans', 400, -0.02], radius: 28, density: 'spacious', decoration: 'organic',
    keywords: ['beauty', 'soft', 'feminine', 'skincare', 'wedding', 'pastel', 'gentle', 'cosmetics', 'spa', 'romantic', 'floral'] },
  { name: 'cobalt-paper', c: ['#FFFFFF', '#F3F5FA', '#E6EAF5', '#0C1230', '#535B7C', '#D8DDEC', '#2440E6', '#FFC531'], f: ['Bricolage Grotesque', 'Inter', 700, -0.035], radius: 12, density: 'comfortable', decoration: 'geometric',
    keywords: ['confident', 'modern', 'saas', 'product', 'launch', 'marketing', 'bold', 'blue', 'clear', 'light', 'productivity', 'b2b', 'startup'] },
  { name: 'stadium', c: ['#0B0B0C', '#17171A', '#222226', '#FFFFFF', '#A1A1AA', '#2E2E33', '#FFE600', '#FF3B30'], f: ['Anton', 'Archivo', 400, 0.005, true], radius: 0, density: 'compact', decoration: 'geometric',
    keywords: ['sport', 'sports', 'fitness', 'energy', 'gym', 'athletic', 'powerful', 'impact', 'racing', 'esports', 'bold', 'dark', 'loud', 'sale'] },
];

function colors(c: Seed['c']): ThemeColors {
  const [bg, surface, surface2, ink, muted, line, brand, accent] = c;
  const dark = isDark(bg);
  return {
    bg, surface, surface2, ink, muted, line, brand, accent,
    onBrand: bestOn(brand, ['#ffffff', ink, bg, '#0b0b0f']),
    onAccent: bestOn(accent, ['#ffffff', ink, bg, '#0b0b0f']),
    success: dark ? '#4ADE80' : '#15803D', warning: dark ? '#FBBF24' : '#B45309', danger: dark ? '#F87171' : '#B91C1C',
  };
}
const build = (s: Seed): Theme => ({
  name: s.name, dark: isDark(s.c[0]), colors: colors(s.c),
  fonts: { display: s.f[0], body: s.f[1], mono: 'JetBrains Mono', displayWeight: s.f[2], displayTracking: s.f[3], displayCase: s.f[4] ? 'uppercase' : 'none' },
  radius: s.radius, density: s.density, decoration: s.decoration, keywords: s.keywords,
});
export const THEMES: Theme[] = SEEDS.map(build);
export const themeNames = () => THEMES.map((t) => t.name);
export const getTheme = (name: string) => THEMES.find((t) => t.name === name);

export interface TypePairing { name: string; display: string; body: string; displayWeight: number; mood: string[] }
export const TYPE_PAIRINGS: TypePairing[] = [
  { name: 'editorial-serif', display: 'Instrument Serif', body: 'Inter', displayWeight: 400, mood: ['editorial', 'refined', 'calm'] },
  { name: 'modern-grotesk', display: 'Space Grotesk', body: 'Inter', displayWeight: 700, mood: ['tech', 'modern', 'precise'] },
  { name: 'high-fashion', display: 'Playfair Display', body: 'DM Sans', displayWeight: 500, mood: ['luxury', 'fashion', 'classic'] },
  { name: 'friendly-geometric', display: 'Sora', body: 'Inter', displayWeight: 600, mood: ['friendly', 'fintech', 'clean'] },
  { name: 'expressive-grotesk', display: 'Bricolage Grotesque', body: 'DM Sans', displayWeight: 800, mood: ['playful', 'confident', 'bold'] },
  { name: 'soft-serif', display: 'Fraunces', body: 'Manrope', displayWeight: 500, mood: ['organic', 'warm', 'human'] },
  { name: 'impact-condensed', display: 'Anton', body: 'Archivo', displayWeight: 400, mood: ['sport', 'loud', 'poster'] },
  { name: 'poster-caps', display: 'Bebas Neue', body: 'Source Serif 4', displayWeight: 400, mood: ['retro', 'print', 'poster'] },
  { name: 'art-direction', display: 'Syne', body: 'Inter', displayWeight: 700, mood: ['creative', 'art', 'event'] },
  { name: 'wide-display', display: 'Unbounded', body: 'Inter', displayWeight: 700, mood: ['fashion', 'stark', 'statement'] },
  { name: 'engineer', display: 'JetBrains Mono', body: 'Inter', displayWeight: 700, mood: ['developer', 'technical', 'data'] },
  { name: 'swiss', display: 'Archivo', body: 'Inter', displayWeight: 800, mood: ['swiss', 'grid', 'neutral'] },
  { name: 'bookish', display: 'DM Serif Display', body: 'DM Sans', displayWeight: 400, mood: ['warm', 'literary', 'food'] },
  { name: 'all-manrope', display: 'Manrope', body: 'Manrope', displayWeight: 800, mood: ['app', 'product', 'neutral'] },
];

const tokenize = (s?: string) => (s ?? '').toLowerCase().split(/[^a-z0-9+-]+/).filter((w) => w.length > 1);

export interface ThemeOverrides {
  /** Name of a built-in theme (see `themeNames()`). */
  theme?: string;
  /** Brand colours, most important first. The first becomes `brand`, the second `accent`. */
  palette?: string[];
  colors?: Partial<ThemeColors>;
  fonts?: { display?: string; body?: string };
  dark?: boolean;
  radius?: number;
}

export function rankThemes(style?: string, description?: string): { theme: Theme; score: number }[] {
  const st = tokenize(style), ds = tokenize(description);
  return THEMES.map((theme) => {
    let score = 0;
    for (const k of theme.keywords) {
      if (st.includes(k)) score += 3;
      if (ds.includes(k)) score += 1;
    }
    if (st.includes(theme.name)) score += 20;
    if ((st.includes('dark') || st.includes('night')) && !theme.dark) score -= 4;
    if ((st.includes('light') || st.includes('bright') || st.includes('white')) && theme.dark) score -= 4;
    return { theme, score };
  }).sort((a, b) => b.score - a.score);
}

/** Re-derive a full, accessible colour set after swapping in custom brand colours. */
export function applyPalette(theme: Theme, palette: string[]): Theme {
  const valid = palette.filter(isColor);
  if (!valid.length) return theme;
  const c = { ...theme.colors };
  // Brand must be visible against the page; nudge if needed but keep its hue.
  c.brand = contrastRatio(valid[0], c.bg) < 2.2 ? ensureContrast(valid[0], c.bg, 3) : valid[0];
  if (valid[1]) c.accent = contrastRatio(valid[1], c.bg) < 1.8 ? ensureContrast(valid[1], c.bg, 2.5) : valid[1];
  else c.accent = adjust(c.brand, { h: 150, l: theme.dark ? 0.1 : -0.02 });
  if (valid[2] && contrastRatio(valid[2], c.ink) > 6) {
    c.bg = valid[2];
    c.surface = mix(c.bg, theme.dark ? '#ffffff' : '#ffffff', theme.dark ? 0.06 : 0.6);
    c.surface2 = mix(c.bg, c.ink, 0.06);
    c.line = mix(c.bg, c.ink, 0.14);
  } else {
    // Tint neutrals very slightly toward the brand hue so the palette feels related.
    const h = toOklch(c.brand).h;
    for (const k of ['bg', 'surface2', 'line'] as const) { const o = toOklch(c[k]); c[k] = fromOklch({ l: o.l, c: Math.max(o.c, 0.008), h }); }
  }
  c.onBrand = bestOn(c.brand, ['#ffffff', c.ink, c.bg, '#0b0b0f']);
  c.onAccent = bestOn(c.accent, ['#ffffff', c.ink, c.bg, '#0b0b0f']);
  return { ...theme, name: `${theme.name}+custom`, colors: c };
}

/** Flip a theme between light and dark while keeping its identity colours. */
export function invertTheme(theme: Theme): Theme {
  const c = theme.colors;
  const h = toOklch(c.brand).h;
  const toDark = !theme.dark;
  const n = (l: number, ch = 0.012) => fromOklch({ l, c: ch, h });
  const colorsNext: ThemeColors = toDark
    ? { ...c, bg: n(0.16), surface: n(0.21), surface2: n(0.25), ink: n(0.96, 0.006), muted: n(0.72), line: n(0.3), brand: ensureContrast(c.brand, n(0.16), 4), accent: ensureContrast(c.accent, n(0.16), 3), onBrand: '', onAccent: '', success: '#4ADE80', warning: '#FBBF24', danger: '#F87171' }
    : { ...c, bg: n(0.975, 0.006), surface: '#FFFFFF', surface2: n(0.94, 0.01), ink: n(0.2, 0.02), muted: n(0.48), line: n(0.88), brand: ensureContrast(c.brand, '#ffffff', 4), accent: ensureContrast(c.accent, '#ffffff', 3), onBrand: '', onAccent: '', success: '#15803D', warning: '#B45309', danger: '#B91C1C' };
  colorsNext.onBrand = bestOn(colorsNext.brand, ['#ffffff', colorsNext.ink, colorsNext.bg]);
  colorsNext.onAccent = bestOn(colorsNext.accent, ['#ffffff', colorsNext.ink, colorsNext.bg]);
  return { ...theme, name: `${theme.name}-${toDark ? 'dark' : 'light'}`, dark: toDark, colors: colorsNext };
}

/**
 * Turn a free-form style string ("minimal, editorial, sophisticated") plus a brief
 * into a concrete theme. `variant` walks down the ranking so variations differ.
 */
export function resolveTheme(input: { style?: string; description?: string; seed?: number; variant?: number } & ThemeOverrides = {}): Theme {
  const ranked = rankThemes(input.style, input.description);
  let theme: Theme | undefined = input.theme ? getTheme(input.theme) : undefined;
  if (!theme) {
    const top = ranked[0].score;
    const pool = top > 0 ? ranked.filter((r) => r.score >= Math.max(1, top - 3)) : ranked;
    const r = rng((input.seed ?? hashString(`${input.style ?? ''}|${input.description ?? ''}`)) + 17);
    const idx = top > 0 ? (input.variant ?? 0) % pool.length : r.int(0, pool.length - 1);
    theme = pool[idx].theme;
  }
  theme = { ...theme, colors: { ...theme.colors }, fonts: { ...theme.fonts } };
  const st = tokenize(input.style);
  const wantDark = input.dark ?? (st.includes('dark') ? true : st.includes('light') ? false : undefined);
  if (wantDark !== undefined && wantDark !== theme.dark) theme = invertTheme(theme);
  if (input.palette?.length) theme = applyPalette(theme, input.palette);
  if (input.colors) {
    theme.colors = { ...theme.colors, ...Object.fromEntries(Object.entries(input.colors).filter(([, v]) => isColor(v))) } as ThemeColors;
    if (input.colors.brand && !input.colors.onBrand) theme.colors.onBrand = bestOn(theme.colors.brand, ['#ffffff', theme.colors.ink, theme.colors.bg]);
  }
  if (input.fonts?.display) { theme.fonts.display = input.fonts.display; const p = TYPE_PAIRINGS.find((t) => t.display === input.fonts!.display); if (p) theme.fonts.displayWeight = p.displayWeight; theme.fonts.displayCase = 'none'; }
  if (input.fonts?.body) theme.fonts.body = input.fonts.body;
  if (input.radius !== undefined) theme.radius = input.radius;
  // Rounded / sharp hints.
  if (st.includes('rounded') || st.includes('soft')) theme.radius = Math.max(theme.radius, 18);
  if (st.includes('sharp') || st.includes('angular')) theme.radius = Math.min(theme.radius, 2);
  return theme;
}

/** Generate a harmonious palette from a single seed colour. */
export function generatePalette(seed: string, scheme: 'analogous' | 'complementary' | 'triadic' | 'split' | 'mono' = 'complementary') {
  const shifts = { analogous: [28, -28], complementary: [180, 30], triadic: [120, 240], split: [150, 210], mono: [0, 0] }[scheme];
  const base = isColor(seed) ? seed : '#2440E6';
  return {
    brand: base,
    accent: scheme === 'mono' ? adjust(base, { l: 0.2, c: -0.04 }) : adjust(base, { h: shifts[0] }),
    support: scheme === 'mono' ? adjust(base, { l: -0.18 }) : adjust(base, { h: shifts[1], c: -0.03 }),
    neutralLight: fromOklch({ l: 0.975, c: 0.006, h: toOklch(base).h }),
    neutralDark: fromOklch({ l: 0.18, c: 0.02, h: toOklch(base).h }),
  };
}

/**
 * Patch an existing theme. A named `theme` or a `style` string replaces the base;
 * everything else (palette, colors, fonts, radius, dark) adjusts the current theme in place.
 */
export function patchTheme(current: Theme, o: ThemeOverrides & { style?: string; description?: string }): Theme {
  if (o.theme && !getTheme(o.theme)) throw new Error(`Unknown theme "${o.theme}". Available: ${themeNames().join(', ')}`);
  if (o.theme || o.style) return resolveTheme(o);
  let t: Theme = { ...current, colors: { ...current.colors }, fonts: { ...current.fonts } };
  if (o.dark !== undefined && o.dark !== t.dark) t = invertTheme(t);
  if (o.palette?.length) t = applyPalette(t, o.palette);
  if (o.colors) {
    for (const [k, v] of Object.entries(o.colors)) if (isColor(v)) (t.colors as unknown as Record<string, string>)[k] = v;
    if (o.colors.brand && !o.colors.onBrand) t.colors.onBrand = bestOn(t.colors.brand, ['#ffffff', t.colors.ink, t.colors.bg]);
    if (o.colors.accent && !o.colors.onAccent) t.colors.onAccent = bestOn(t.colors.accent, ['#ffffff', t.colors.ink, t.colors.bg]);
  }
  if (o.fonts?.display) {
    t.fonts.display = o.fonts.display;
    const p = TYPE_PAIRINGS.find((x) => x.display === o.fonts!.display);
    if (p) t.fonts.displayWeight = p.displayWeight;
    t.fonts.displayCase = 'none';
  }
  if (o.fonts?.body) t.fonts.body = o.fonts.body;
  if (o.radius !== undefined) t.radius = o.radius;
  return t;
}
