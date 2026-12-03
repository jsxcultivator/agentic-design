import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let iconDir: string | null = null;
let names: string[] | null = null;
let tags: Record<string, string[]> | null = null;
const cache = new Map<string, string | null>();

function dir() {
  if (!iconDir) iconDir = path.join(path.dirname(require.resolve('lucide-static/package.json')), 'icons');
  return iconDir;
}
export function iconNames(): string[] {
  if (!names) names = fs.readdirSync(dir()).filter((f) => f.endsWith('.svg')).map((f) => f.slice(0, -4));
  return names;
}
/** Inner SVG markup (24x24 viewBox, stroke-based) for a Lucide icon, or null if unknown. */
export function iconMarkup(name: string): string | null {
  const key = name.toLowerCase().trim().replace(/[\s_]+/g, '-');
  if (cache.has(key)) return cache.get(key)!;
  let out: string | null = null;
  if (/^[a-z0-9-]+$/.test(key)) {
    try {
      const raw = fs.readFileSync(path.join(dir(), `${key}.svg`), 'utf8');
      out = raw.replace(/<!--[\s\S]*?-->/g, '').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/\s*\n\s*/g, '');
    } catch { out = null; }
  }
  cache.set(key, out);
  return out;
}
export function searchIcons(query: string, limit = 24): string[] {
  const q = query.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (!q.length) return iconNames().slice(0, limit);
  if (!tags) {
    try { tags = JSON.parse(fs.readFileSync(path.join(path.dirname(dir()), 'tags.json'), 'utf8')); } catch { tags = {}; }
  }
  const scored: [string, number][] = [];
  for (const n of iconNames()) {
    let s = 0;
    for (const w of q) {
      if (n === w) s += 10; else if (n.split('-').includes(w)) s += 5; else if (n.includes(w)) s += 2;
      if (tags![n]?.some((t) => t.includes(w))) s += 1;
    }
    if (s) scored.push([n, s]);
  }
  return scored.sort((a, b) => b[1] - a[1] || a[0].length - b[0].length).slice(0, limit).map(([n]) => n);
}
