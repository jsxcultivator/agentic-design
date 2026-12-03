import { type Theme, tonalScale, contrastRatio, withAlpha, parseColor, toOklch } from '@adi/shared';

export interface DesignTokens {
  name: string;
  color: Record<string, string | Record<string, string>>;
  font: { display: string; body: string; mono: string };
  fontSize: Record<string, { size: number; lineHeight: number; tracking: number }>;
  spacing: Record<string, number>;
  radius: Record<string, number>;
  shadow: Record<string, string>;
  breakpoint: Record<string, number>;
}

const RATIO = { compact: 1.2, comfortable: 1.25, spacious: 1.333 } as const;

export function typeScale(theme: Theme) {
  const r = RATIO[theme.density];
  const step = (n: number) => Math.round(16 * r ** n * 4) / 4;
  const mk = (size: number, lh: number, tr = 0) => ({ size, lineHeight: lh, tracking: tr });
  return {
    xs: mk(12, 1.5, 0.01), sm: mk(14, 1.5), base: mk(16, 1.6), lg: mk(step(1), 1.5),
    xl: mk(step(2), 1.35, -0.01), '2xl': mk(step(3), 1.25, -0.015), '3xl': mk(step(4), 1.15, -0.02),
    '4xl': mk(step(5), 1.08, -0.025), '5xl': mk(step(6), 1.02, -0.03), '6xl': mk(step(7), 0.98, -0.035),
  };
}

export function generateTokens(theme: Theme): DesignTokens {
  const c = theme.colors;
  const sh = theme.dark ? '#000000' : c.ink;
  return {
    name: theme.name,
    color: { ...c, brandScale: tonalScale(c.brand), accentScale: tonalScale(c.accent), neutralScale: tonalScale(c.muted) },
    font: { display: theme.fonts.display, body: theme.fonts.body, mono: theme.fonts.mono },
    fontSize: typeScale(theme),
    spacing: Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32].map((n) => [String(n), n * 4])),
    radius: { none: 0, sm: Math.round(theme.radius * 0.5), md: theme.radius, lg: Math.round(theme.radius * 1.6), full: 9999 },
    shadow: {
      sm: `0 1px 2px ${withAlpha(sh, theme.dark ? 0.5 : 0.06)}`,
      md: `0 8px 24px -8px ${withAlpha(sh, theme.dark ? 0.6 : 0.14)}`,
      lg: `0 24px 60px -20px ${withAlpha(sh, theme.dark ? 0.7 : 0.22)}`,
    },
    breakpoint: { sm: 640, md: 768, lg: 1024, xl: 1280 },
  };
}

/** W3C Design Tokens Community Group format (importable by Tokens Studio for Figma, Style Dictionary, …). */
export function tokensToDTCG(t: DesignTokens) {
  const color: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(t.color)) {
    color[k] = typeof v === 'string' ? { $type: 'color', $value: v } : Object.fromEntries(Object.entries(v).map(([s, hex]) => [s, { $type: 'color', $value: hex }]));
  }
  return {
    $description: `ADI design tokens: ${t.name}`,
    color,
    fontFamily: Object.fromEntries(Object.entries(t.font).map(([k, v]) => [k, { $type: 'fontFamily', $value: v }])),
    fontSize: Object.fromEntries(Object.entries(t.fontSize).map(([k, v]) => [k, { $type: 'dimension', $value: `${v.size}px` }])),
    lineHeight: Object.fromEntries(Object.entries(t.fontSize).map(([k, v]) => [k, { $type: 'number', $value: v.lineHeight }])),
    spacing: Object.fromEntries(Object.entries(t.spacing).map(([k, v]) => [k, { $type: 'dimension', $value: `${v}px` }])),
    borderRadius: Object.fromEntries(Object.entries(t.radius).map(([k, v]) => [k, { $type: 'dimension', $value: `${v}px` }])),
    shadow: Object.fromEntries(Object.entries(t.shadow).map(([k, v]) => [k, { $type: 'shadow', $value: v }])),
  };
}

const kebab = (s: string) => s.replace(/[A-Z0-9]+/g, (m) => `-${m.toLowerCase()}`).replace(/^-/, '');

export function tokensToCssVars(t: DesignTokens, selector = ':root'): string {
  const lines: string[] = [];
  for (const [k, v] of Object.entries(t.color)) {
    if (typeof v === 'string') lines.push(`  --color-${kebab(k)}: ${v};`);
    else for (const [s, hex] of Object.entries(v)) lines.push(`  --color-${kebab(k.replace('Scale', ''))}-${s}: ${hex};`);
  }
  for (const [k, v] of Object.entries(t.font)) lines.push(`  --font-${k}: "${v}", ${k === 'mono' ? 'ui-monospace, monospace' : 'ui-sans-serif, system-ui, sans-serif'};`);
  for (const [k, v] of Object.entries(t.fontSize)) lines.push(`  --text-${k}: ${v.size / 16}rem;`);
  for (const [k, v] of Object.entries(t.radius)) lines.push(`  --radius-${k}: ${v}px;`);
  for (const [k, v] of Object.entries(t.shadow)) lines.push(`  --shadow-${k}: ${v};`);
  return `${selector} {\n${lines.join('\n')}\n}\n`;
}

/** Tailwind v4 `@theme` block. Generated UI code only uses these semantic utilities. */
export function themeToTailwindCss(theme: Theme): string {
  const c = theme.colors;
  const sc = tonalScale(c.brand);
  const sh = theme.dark ? '#000000' : c.ink;
  const serif = /serif|fraunces|playfair|display$/i.test(theme.fonts.display) && !/grotesque|sans/i.test(theme.fonts.display);
  const lines = [
    ...(['bg', 'surface', 'surface2', 'ink', 'muted', 'line', 'brand', 'accent', 'success', 'warning', 'danger'] as const).map((k) => `  --color-${k}: ${c[k]};`),
    `  --color-on-brand: ${c.onBrand};`, `  --color-on-accent: ${c.onAccent};`,
    ...Object.entries(sc).map(([s, hex]) => `  --color-brand-${s}: ${hex};`),
    `  --font-display: "${theme.fonts.display}", ${serif ? 'ui-serif, Georgia, serif' : 'ui-sans-serif, system-ui, sans-serif'};`,
    `  --font-sans: "${theme.fonts.body}", ui-sans-serif, system-ui, sans-serif;`,
    `  --font-mono: "${theme.fonts.mono}", ui-monospace, SFMono-Regular, monospace;`,
    `  --radius-ui: ${theme.radius}px;`, `  --radius-ui-sm: ${Math.round(theme.radius * 0.5)}px;`, `  --radius-ui-lg: ${Math.round(theme.radius * 1.6)}px;`,
    `  --radius-pill: ${theme.radius === 0 ? 0 : 9999}px;`,
    `  --shadow-soft: 0 1px 2px ${withAlpha(sh, theme.dark ? 0.4 : 0.05)}, 0 12px 32px -12px ${withAlpha(sh, theme.dark ? 0.55 : 0.16)};`,
    `  --shadow-lift: 0 30px 70px -28px ${withAlpha(sh, theme.dark ? 0.75 : 0.3)};`,
  ];
  // `display` is the single heading utility: family, weight, tracking and case travel together.
  const utility = `@utility display {\n  font-family: var(--font-display);\n  font-weight: ${theme.fonts.displayWeight};\n  letter-spacing: ${theme.fonts.displayTracking}em;\n  text-transform: ${theme.fonts.displayCase === 'uppercase' ? 'uppercase' : 'none'};\n}\n`;
  // `static` keeps every token in the output even when no utility references it (inline SVG uses var()).
  return `@theme static {\n${lines.join('\n')}\n}\n\n${utility}`;
}

export interface BrandCheck { passed: boolean; issues: { code: string; message: string; value?: string }[] }
/** Compare colours/fonts actually used in a design against the theme it claims to follow. */
export function checkBrandConsistency(theme: Theme, used: { colors: string[]; fonts: string[] }): BrandCheck {
  const allowed = [...Object.values(theme.colors), ...Object.values(tonalScale(theme.colors.brand)), '#ffffff', '#000000'].map((c) => parseColor(c)!).filter(Boolean);
  const issues: BrandCheck['issues'] = [];
  const dist = (a: string) => {
    const o = toOklch(a);
    return Math.min(...allowed.map((b) => { const p = toOklch(b); const dh = Math.min(Math.abs(o.h - p.h), 360 - Math.abs(o.h - p.h)) / 180; return Math.abs(o.l - p.l) + Math.abs(o.c - p.c) * 2 + (Math.min(o.c, p.c) > 0.04 ? dh * 0.5 : 0); }));
  };
  for (const col of new Set(used.colors.map((c) => c.toLowerCase().slice(0, 7)))) {
    if (parseColor(col) && dist(col) > 0.22) issues.push({ code: 'off_palette_color', message: `Colour ${col} is not part of the "${theme.name}" palette.`, value: col });
  }
  const fonts = [theme.fonts.display, theme.fonts.body, theme.fonts.mono];
  for (const f of new Set(used.fonts)) if (!fonts.includes(f)) issues.push({ code: 'off_brand_font', message: `Font "${f}" is not in the design system (${fonts.slice(0, 2).join(' / ')}).`, value: f });
  if (contrastRatio(theme.colors.ink, theme.colors.bg) < 4.5) issues.push({ code: 'theme_contrast', message: 'Theme ink/background contrast is below WCAG AA.' });
  return { passed: issues.length === 0, issues };
}
