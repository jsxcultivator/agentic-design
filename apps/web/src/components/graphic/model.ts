import type { Artboard, DesignElement, Fill } from '@adi/shared';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FlatElement {
  element: DesignElement;
  depth: number;
  /** Ids from the top-level ancestor down to the direct parent. */
  path: string[];
}

export function walk(elements: DesignElement[], depth = 0, path: string[] = [], out: FlatElement[] = []): FlatElement[] {
  for (const element of elements) {
    out.push({ element, depth, path });
    if (element.type === 'group') walk(element.children, depth + 1, [...path, element.id], out);
  }
  return out;
}

export function findElement(artboard: Artboard | undefined, id: string | null): FlatElement | null {
  if (!artboard || !id) return null;
  return walk(artboard.elements).find((f) => f.element.id === id) ?? null;
}

export function elementLabel(el: DesignElement): string {
  if (el.name) return el.name.charAt(0).toUpperCase() + el.name.slice(1);
  if (el.type === 'text') return el.text.replace(/\s+/g, ' ').slice(0, 40) || 'Text';
  if (el.type === 'icon') return `Icon: ${el.icon}`;
  return el.type.charAt(0).toUpperCase() + el.type.slice(1);
}

export function isGradient(fill: Fill | undefined): fill is Exclude<Fill, string> {
  return typeof fill === 'object' && fill !== null;
}

export function fillToCss(fill: Fill | undefined): string {
  if (!fill) return 'transparent';
  if (typeof fill === 'string') return fill;
  const stops = [...fill.stops].sort((a, b) => a.offset - b.offset).map((s) => `${s.color} ${Math.round(s.offset * 100)}%`);
  if (fill.type === 'linear') return `linear-gradient(${fill.angle ?? 180}deg, ${stops.join(', ')})`;
  return `radial-gradient(circle at ${(fill.cx ?? 0.5) * 100}% ${(fill.cy ?? 0.5) * 100}%, ${stops.join(', ')})`;
}

export type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
export const HANDLES: Handle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

const MIN_SIZE = 4;

/** New box after dragging `handle` by (dx, dy) artboard pixels. */
export function resizeBox(start: Box, handle: Handle, dx: number, dy: number, keepRatio: boolean): Box {
  let { x, y, width, height } = start;
  if (handle.includes('e')) width = Math.max(MIN_SIZE, start.width + dx);
  if (handle.includes('s')) height = Math.max(MIN_SIZE, start.height + dy);
  if (handle.includes('w')) {
    width = Math.max(MIN_SIZE, start.width - dx);
    x = start.x + start.width - width;
  }
  if (handle.includes('n')) {
    height = Math.max(MIN_SIZE, start.height - dy);
    y = start.y + start.height - height;
  }
  if (keepRatio && handle.length === 2 && start.width > 0 && start.height > 0) {
    const ratio = start.width / start.height;
    if (width / height > ratio) {
      const next = width / ratio;
      if (handle.includes('n')) y -= next - height;
      height = next;
    } else {
      const next = height * ratio;
      if (handle.includes('w')) x -= next - width;
      width = next;
    }
  }
  return { x, y, width, height };
}

export function roundBox(box: Box): Box {
  return { x: Math.round(box.x), y: Math.round(box.y), width: Math.max(1, Math.round(box.width)), height: Math.max(1, Math.round(box.height)) };
}
