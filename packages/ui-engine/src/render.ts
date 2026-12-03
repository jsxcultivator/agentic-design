import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { compile } from 'tailwindcss';
import { type Theme, type UIBlock, type UIDoc, type UIScreen, notFound, escapeXml } from '@adi/shared';
import { themeToTailwindCss } from '@adi/design-system';
import { fontFaceCss } from '@adi/graphics-engine';
import { BLOCKS } from './registry.ts';
import { DashboardShell, Cell, type DashboardShellProps } from './components/dashboard';
import { MobileScreen, type TabItem } from './components/mobile';

const require = createRequire(import.meta.url);
const twRoot = path.dirname(require.resolve('tailwindcss/package.json'));

type Compiler = Awaited<ReturnType<typeof compile>>;
const compilers = new Map<string, Promise<Compiler>>();
/** Tailwind v4 compiler for a theme, resolved entirely from node_modules (no CDN, no network). */
function compilerFor(themeCss: string): Promise<Compiler> {
  let c = compilers.get(themeCss);
  if (!c) {
    c = compile(`@import "tailwindcss";\n${themeCss}`, {
      base: twRoot,
      loadStylesheet: async (id: string, base: string) => {
        const file = id === 'tailwindcss' ? path.join(twRoot, 'index.css') : id.startsWith('tailwindcss/') ? path.join(twRoot, `${id.slice(12).replace(/\.css$/, '')}.css`) : path.resolve(base, id);
        return { path: file, base: path.dirname(file), content: fs.readFileSync(file, 'utf8') };
      },
    });
    if (compilers.size > 24) compilers.delete(compilers.keys().next().value!);
    compilers.set(themeCss, c);
  }
  return c;
}

export function extractClasses(html: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/class="([^"]*)"/g)) for (const c of m[1].split(/\s+/)) if (c) out.add(c.replace(/&amp;/g, '&').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&quot;/g, '"').replace(/&#x27;/g, "'"));
  return [...out];
}

export async function compileCss(theme: Theme, html: string): Promise<string> {
  const compiler = await compilerFor(themeToTailwindCss(theme));
  return compiler.build([...extractClasses(html), 'bg-bg', 'text-ink', 'font-sans', 'antialiased']);
}

const BASE_CSS = 'html{-webkit-text-size-adjust:100%}body{margin:0}summary{cursor:pointer}';

function blockNode(b: UIBlock, platform: UIDoc['platform'], annotate: boolean): ReactNode {
  const d = BLOCKS[b.type];
  if (!d) return createElement('div', { key: b.id, className: 'm-4 rounded-ui border border-dashed border-danger p-4 text-sm text-danger' }, `Unknown block type "${b.type}"`);
  const { span: _span, ...props } = b.props as Record<string, unknown>;
  const el = createElement(d.component, { ...(d.variants && b.variant ? { variant: b.variant } : {}), ...(d.file === 'mobile' ? { platform: platform === 'android' ? 'android' : 'ios' } : {}), ...props });
  return annotate ? createElement('div', { key: b.id, className: 'contents', 'data-adi-block': b.id, 'data-adi-type': b.type }, el) : createElement('div', { key: b.id, className: 'contents' }, el);
}

/** React tree for one screen. `annotate` adds data-adi-block attributes used by inspection and the editor. */
export function ScreenView({ doc, screen, annotate = true }: { doc: UIDoc; screen: UIScreen; annotate?: boolean }): ReactNode {
  if (screen.layout === 'dashboard') {
    const shell = (screen.shell ?? {}) as unknown as DashboardShellProps;
    return createElement(DashboardShell, { ...shell, brand: shell.brand ?? doc.meta.brand ?? 'App', nav: shell.nav ?? [], title: shell.title ?? screen.name },
      screen.blocks.map((b) => createElement(Cell, { key: b.id, span: Number((b.props as { span?: number }).span ?? 12) }, blockNode(b, doc.platform, annotate))));
  }
  if (screen.layout === 'mobile') {
    const shell = (screen.shell ?? {}) as { tabs?: TabItem[]; padded?: boolean };
    return createElement(MobileScreen, { platform: doc.platform === 'android' ? 'android' : 'ios', tabs: shell.tabs, padded: shell.padded }, screen.blocks.map((b) => blockNode(b, doc.platform, annotate)));
  }
  const blocks = screen.blocks.map((b) => blockNode(b, doc.platform, annotate));
  // Standalone components get breathing room so they can be judged in isolation.
  if ((screen.shell as { pad?: boolean } | undefined)?.pad) return createElement('div', { className: 'min-h-screen bg-bg font-sans text-ink antialiased' }, createElement('div', { className: 'mx-auto max-w-5xl p-6 sm:p-10' }, blocks));
  return createElement('div', { className: 'min-h-screen bg-bg font-sans text-ink antialiased' }, blocks);
}

export function findScreen(doc: UIDoc, idOrName?: string): UIScreen {
  if (!idOrName) return doc.screens[0];
  const s = doc.screens.find((x) => x.id === idOrName || x.name.toLowerCase() === idOrName.toLowerCase());
  if (!s) throw notFound('Screen', idOrName, `Available screens: ${doc.screens.map((x) => `${x.id} (${x.name})`).join(', ')}`);
  return s;
}

export interface HtmlOptions {
  /** `embed` inlines fonts as data URLs (sandbox-safe); `link` references Google Fonts; `none` relies on system fallbacks. */
  fonts?: 'embed' | 'link' | 'none';
  annotate?: boolean;
  title?: string;
}
const fontWeights = (t: Theme) => [...new Set([400, 500, 600, 700, t.fonts.displayWeight])];
function fontHead(theme: Theme, mode: HtmlOptions['fonts'], usesMono: boolean): string {
  const fams = [...new Set([theme.fonts.display, theme.fonts.body, ...(usesMono ? [theme.fonts.mono] : [])])];
  if (mode === 'none') return '';
  if (mode === 'link') {
    const q = fams.map((f) => `family=${encodeURIComponent(f).replace(/%20/g, '+')}:wght@400;500;600;700`).join('&');
    return `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?${q}&display=swap">`;
  }
  return `<style>${fontFaceCss(fams, fontWeights(theme))}</style>`;
}

async function page(theme: Theme, body: string, o: HtmlOptions, extraCss = ''): Promise<string> {
  const css = await compileCss(theme, body);
  return `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${escapeXml(o.title ?? 'Design')}</title>\n${fontHead(theme, o.fonts ?? 'embed', body.includes('font-mono'))}\n<style>${BASE_CSS}${extraCss}\n${css}</style>\n</head>\n<body class="bg-bg text-ink font-sans antialiased">\n${body}\n</body>\n</html>`;
}

/** Self-contained HTML document for one screen. This is exactly what React renders from the exported components. */
export async function renderScreenHtml(doc: UIDoc, screenId?: string, o: HtmlOptions = {}): Promise<string> {
  const screen = findScreen(doc, screenId);
  const body = renderToStaticMarkup(ScreenView({ doc, screen, annotate: o.annotate ?? true }) as never);
  return page(doc.theme, body, { ...o, title: o.title ?? screen.name });
}

/** Overview board: every screen of a mobile design side by side in device frames. */
export async function renderBoardHtml(doc: UIDoc, o: HtmlOptions = {}): Promise<{ html: string; width: number; height: number }> {
  const frames = doc.screens.map((s) => {
    const inner = renderToStaticMarkup(ScreenView({ doc, screen: s, annotate: o.annotate ?? true }) as never);
    return `<figure class="adi-frame" data-adi-screen="${s.id}"><div class="adi-device">${inner}</div><figcaption>${escapeXml(s.name)}</figcaption></figure>`;
  }).join('\n');
  const cols = Math.min(doc.screens.length, 5), rows = Math.ceil(doc.screens.length / cols);
  const width = 80 + cols * 390 + (cols - 1) * 56 + 80, height = 80 + rows * (844 + 80) + 40;
  const extra = `.adi-board{display:grid;grid-template-columns:repeat(${cols},390px);gap:56px;padding:80px;background:var(--color-surface2);width:max-content}.adi-frame{margin:0}.adi-device{width:390px;height:844px;border-radius:44px;overflow:hidden;box-shadow:0 0 0 10px var(--color-ink),0 40px 80px -30px rgba(0,0,0,.45);background:var(--color-bg)}.adi-frame figcaption{margin-top:28px;text-align:center;font:600 16px/1 var(--font-sans);color:var(--color-muted)}`;
  const html = await page(doc.theme, `<div class="adi-board">${frames}</div>`, { ...o, title: o.title ?? 'Screens' }, extra);
  return { html, width, height };
}
