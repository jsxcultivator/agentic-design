'use client';

import { memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type Ref } from 'react';
import type { Artboard } from '@adi/shared';
import type { Operation } from '@/lib/api';
import { sanitizeSvg } from '@/components/design-bits';
import { fillToCss, findElement, HANDLES, resizeBox, roundBox, walk, type Box, type Handle } from './model';

export interface CanvasHandle {
  /** Move the selection by a few pixels (arrow keys). Commits once the keys go quiet. */
  nudge: (dx: number, dy: number) => void;
}

interface CanvasProps {
  ref?: Ref<CanvasHandle>;
  artboard: Artboard;
  svg: string | null;
  /** Changes whenever a fresh render arrived (or failed), so optimistic previews can be dropped. */
  renderKey: number;
  zoom: number;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** Persist a move / resize. Resolves to false when the API refused it. */
  onCommit: (operations: Operation[]) => Promise<boolean>;
  onViewport: (size: { width: number; height: number }) => void;
  onZoomBy: (factor: number) => void;
}

type Drag =
  | { kind: 'move'; id: string; start: Box; px: number; py: number; moved: boolean }
  | { kind: 'resize'; id: string; start: Box; px: number; py: number; handle: Handle; rotation: number };

interface Draft {
  id: string;
  from: Box;
  box: Box;
}

const HANDLE_POS: Record<Handle, { left: string; top: string; cursor: string }> = {
  nw: { left: '0%', top: '0%', cursor: 'nwse-resize' },
  n: { left: '50%', top: '0%', cursor: 'ns-resize' },
  ne: { left: '100%', top: '0%', cursor: 'nesw-resize' },
  e: { left: '100%', top: '50%', cursor: 'ew-resize' },
  se: { left: '100%', top: '100%', cursor: 'nwse-resize' },
  s: { left: '50%', top: '100%', cursor: 'ns-resize' },
  sw: { left: '0%', top: '100%', cursor: 'nesw-resize' },
  w: { left: '0%', top: '50%', cursor: 'ew-resize' },
};

/** The SVG itself. Memoised so pointer-driven re-renders never re-inject the markup. */
const SvgLayer = memo(function SvgLayer({ markup, hostRef }: { markup: string; hostRef: Ref<HTMLDivElement> }) {
  return <div ref={hostRef} className="stage-svg absolute inset-0" dangerouslySetInnerHTML={{ __html: markup }} />;
});

export function EditorCanvas({ ref, artboard, svg, renderKey, zoom, selectedId, onSelect, onCommit, onViewport, onZoomBy }: CanvasProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const svgHost = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const previewRef = useRef<{ node: Element; original: string | null } | null>(null);
  const nudgeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const draftRef = useRef<Draft | null>(null);

  const markup = useMemo(() => (svg ? sanitizeSvg(svg) : ''), [svg]);
  const selected = useMemo(() => findElement(artboard, selectedId), [artboard, selectedId]);
  const hovered = useMemo(() => (hoverId && hoverId !== selectedId ? findElement(artboard, hoverId) : null), [artboard, hoverId, selectedId]);

  // ---- viewport size, for zoom-to-fit ----
  const viewportCb = useRef(onViewport);
  const zoomCb = useRef(onZoomBy);
  useEffect(() => {
    viewportCb.current = onViewport;
    zoomCb.current = onZoomBy;
  });
  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    const report = () => viewportCb.current({ width: node.clientWidth, height: node.clientHeight });
    report();
    const observer = new ResizeObserver(report);
    observer.observe(node);
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomCb.current(e.deltaY < 0 ? 1.1 : 1 / 1.1);
    };
    node.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      observer.disconnect();
      node.removeEventListener('wheel', onWheel);
    };
  }, []);

  // ---- optimistic preview applied straight to the SVG node ----
  const clearPreview = useCallback(() => {
    const p = previewRef.current;
    if (!p) return;
    if (p.original === null) p.node.removeAttribute('transform');
    else p.node.setAttribute('transform', p.original);
    previewRef.current = null;
  }, []);

  const applyPreview = useCallback(
    (next: Draft) => {
      const host = svgHost.current;
      if (!host) return;
      let p = previewRef.current;
      if (!p || !p.node.isConnected || p.node.getAttribute('data-id') !== next.id) {
        clearPreview();
        const node = host.querySelector(`[data-id="${CSS.escape(next.id)}"]`);
        if (!node) return;
        p = { node, original: node.getAttribute('transform') };
        previewRef.current = p;
      }
      const { from, box } = next;
      const sx = from.width ? box.width / from.width : 1;
      const sy = from.height ? box.height / from.height : 1;
      const transform =
        sx === 1 && sy === 1
          ? `translate(${box.x - from.x} ${box.y - from.y})`
          : `translate(${box.x} ${box.y}) scale(${sx} ${sy}) translate(${-from.x} ${-from.y})`;
      p.node.setAttribute('transform', p.original ? `${transform} ${p.original}` : transform);
    },
    [clearPreview],
  );

  const updateDraft = useCallback(
    (next: Draft | null) => {
      draftRef.current = next;
      setDraft(next);
      if (next) applyPreview(next);
      else clearPreview();
    },
    [applyPreview, clearPreview],
  );

  // A new render replaces the SVG, so the preview transform and draft box are obsolete.
  useEffect(() => {
    if (dragRef.current || nudgeTimer.current) return;
    previewRef.current = null;
    draftRef.current = null;
    setDraft(null);
  }, [renderKey, markup]);

  useEffect(
    () => () => {
      if (nudgeTimer.current) clearTimeout(nudgeTimer.current);
    },
    [],
  );

  const commit = useCallback(
    async (operations: Operation[]) => {
      const ok = await onCommit(operations);
      if (!ok && !dragRef.current) updateDraft(null);
    },
    [onCommit, updateDraft],
  );

  // ---- hit testing ----
  const pick = useCallback(
    (e: { target: EventTarget | null; clientX: number; clientY: number }, mode: 'keep' | 'deeper' | 'deepest'): string | null => {
      const host = svgHost.current;
      if (!host || !(e.target instanceof Element)) return null;
      const flat = walk(artboard.elements);
      // 1. Pixel-precise hit from the SVG itself.
      const node = e.target.closest('[data-id]');
      const domId = node && host.contains(node) ? node.getAttribute('data-id') : null;
      let index = domId ? flat.findIndex((f) => f.element.id === domId) : -1;
      // 2. Text and icons are mostly empty space, so anything of that kind stacked above the pixel hit
      //    wins when the pointer is inside its box.
      const bounds = host.getBoundingClientRect();
      const px = (e.clientX - bounds.left) / zoom;
      const py = (e.clientY - bounds.top) / zoom;
      for (let i = flat.length - 1; i > index; i -= 1) {
        const el = flat[i]!.element;
        if ((el.type !== 'text' && el.type !== 'icon' && el.type !== 'line') || el.visible === false) continue;
        const slack = el.type === 'line' ? 6 / zoom : 0;
        if (px >= el.x - slack && px <= el.x + el.width + slack && py >= el.y - slack && py <= el.y + el.height + slack) {
          index = i;
          break;
        }
      }
      const found = index >= 0 ? flat[index] : undefined;
      // Locked elements are skipped so backgrounds do not swallow clicks.
      if (!found || found.element.locked) return null;
      const chain = [...found.path, found.element.id];
      if (mode === 'deepest' || chain.length === 1) return found.element.id;
      // Inside a group: a click selects the group (or keeps a selection already inside it, so it can be
      // dragged); a double click steps one level further in.
      const currentIndex = selectedId ? chain.indexOf(selectedId) : -1;
      if (mode === 'deeper') return chain[Math.min(currentIndex + 1, chain.length - 1)]!;
      return chain[Math.max(0, currentIndex)]!;
    },
    [artboard, selectedId, zoom],
  );

  const toArtboard = (clientDelta: number) => clientDelta / zoom;

  const onStagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const id = pick(e, e.altKey ? 'deepest' : e.detail >= 2 ? 'deeper' : 'keep');
    if (!id) {
      onSelect(null);
      return;
    }
    const wasSelected = id === selectedId;
    if (!wasSelected) onSelect(id);
    const found = findElement(artboard, id);
    if (!found) return;
    if (nudgeTimer.current) return;
    const el = found.element;
    // Full-bleed layers (backgrounds, grids, glows) sit under every click, so they only start moving
    // once they are already selected. This keeps a stray drag from shifting the backdrop.
    const fullBleed = el.width >= artboard.width * 0.9 && el.height >= artboard.height * 0.9;
    if (fullBleed && !wasSelected) return;
    dragRef.current = { kind: 'move', id, start: { x: el.x, y: el.y, width: el.width, height: el.height }, px: e.clientX, py: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onHandlePointerDown = (handle: Handle) => (e: ReactPointerEvent<HTMLSpanElement>) => {
    if (e.button !== 0 || !selected) return;
    e.stopPropagation();
    e.preventDefault();
    const el = selected.element;
    dragRef.current = {
      kind: 'resize',
      id: el.id,
      handle,
      start: { x: el.x, y: el.y, width: el.width, height: el.height },
      px: e.clientX,
      py: e.clientY,
      rotation: el.rotation ?? 0,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag) {
      if (e.buttons === 0) {
        const id = pick(e, e.altKey ? 'deepest' : 'keep');
        if (id !== hoverId) setHoverId(id);
      }
      return;
    }
    const rawX = e.clientX - drag.px;
    const rawY = e.clientY - drag.py;
    if (drag.kind === 'move') {
      if (!drag.moved && Math.hypot(rawX, rawY) < 3) return;
      drag.moved = true;
      let dx = toArtboard(rawX);
      let dy = toArtboard(rawY);
      if (e.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0;
        else dx = 0;
      }
      updateDraft({ id: drag.id, from: drag.start, box: { ...drag.start, x: Math.round(drag.start.x + dx), y: Math.round(drag.start.y + dy) } });
    } else {
      // Work in the element's own axes so handles behave on rotated elements.
      const rad = (-drag.rotation * Math.PI) / 180;
      const dx = toArtboard(rawX * Math.cos(rad) - rawY * Math.sin(rad));
      const dy = toArtboard(rawX * Math.sin(rad) + rawY * Math.cos(rad));
      updateDraft({ id: drag.id, from: drag.start, box: roundBox(resizeBox(drag.start, drag.handle, dx, dy, e.shiftKey)) });
    }
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    const current = draftRef.current;
    if (!current || current.id !== drag.id) return;
    const { from, box } = current;
    if (drag.kind === 'move') {
      const dx = box.x - from.x;
      const dy = box.y - from.y;
      if (!dx && !dy) {
        updateDraft(null);
        return;
      }
      void commit([{ op: 'transform_element', id: drag.id, dx, dy }]);
    } else {
      if (box.x === from.x && box.y === from.y && box.width === from.width && box.height === from.height) {
        updateDraft(null);
        return;
      }
      void commit([{ op: 'transform_element', id: drag.id, x: box.x, y: box.y, width: box.width, height: box.height }]);
    }
  };

  useImperativeHandle(
    ref,
    () => ({
      nudge: (dx: number, dy: number) => {
        if (!selected || dragRef.current) return;
        const el = selected.element;
        const base: Draft =
          draftRef.current && draftRef.current.id === el.id
            ? draftRef.current
            : { id: el.id, from: { x: el.x, y: el.y, width: el.width, height: el.height }, box: { x: el.x, y: el.y, width: el.width, height: el.height } };
        const next: Draft = { ...base, box: { ...base.box, x: base.box.x + dx, y: base.box.y + dy } };
        updateDraft(next);
        if (nudgeTimer.current) clearTimeout(nudgeTimer.current);
        nudgeTimer.current = setTimeout(() => {
          nudgeTimer.current = null;
          const d = draftRef.current;
          if (!d) return;
          const mx = d.box.x - d.from.x;
          const my = d.box.y - d.from.y;
          if (!mx && !my) {
            updateDraft(null);
            return;
          }
          void commit([{ op: 'transform_element', id: d.id, dx: mx, dy: my }]);
        }, 450);
      },
    }),
    [selected, updateDraft, commit],
  );

  const selBox: Box | null = selected ? (draft && draft.id === selected.element.id ? draft.box : selected.element) : null;
  const rotation = selected?.element.rotation ?? 0;
  const stageW = artboard.width * zoom;
  const stageH = artboard.height * zoom;
  const transparent = typeof artboard.background === 'string' && /^#[0-9a-f]{6}00$|^transparent$/i.test(artboard.background);

  return (
    <div ref={scrollRef} className="workspace thin-scroll relative size-full overflow-auto" onPointerDown={(e) => e.target === e.currentTarget && onSelect(null)}>
      <div className="flex min-h-full min-w-full p-10" style={{ width: 'max-content' }} onPointerDown={(e) => e.target === e.currentTarget && onSelect(null)}>
        <div
          data-testid="artboard-stage"
          className={`relative m-auto shrink-0 touch-none shadow-[0_1px_2px_rgba(21,23,28,0.2),0_18px_44px_-12px_rgba(21,23,28,0.35)] select-none ${transparent ? 'checker' : ''}`}
          style={{ width: stageW, height: stageH, background: transparent ? undefined : fillToCss(artboard.background) }}
          onPointerDown={onStagePointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerLeave={() => !dragRef.current && setHoverId(null)}
        >
          <SvgLayer markup={markup} hostRef={svgHost} />

          <div className="pointer-events-none absolute inset-0 overflow-visible">
            {hovered ? (
              <div
                className="absolute outline outline-1 outline-accent/70"
                style={{
                  left: hovered.element.x * zoom,
                  top: hovered.element.y * zoom,
                  width: hovered.element.width * zoom,
                  height: hovered.element.height * zoom,
                  transform: hovered.element.rotation ? `rotate(${hovered.element.rotation}deg)` : undefined,
                }}
              />
            ) : null}
            {selBox ? (
              <div
                data-testid="selection-box"
                className="absolute outline outline-[1.5px] outline-accent"
                style={{
                  left: selBox.x * zoom,
                  top: selBox.y * zoom,
                  width: selBox.width * zoom,
                  height: selBox.height * zoom,
                  transform: rotation ? `rotate(${rotation}deg)` : undefined,
                }}
              >
                {!selected?.element.locked
                  ? HANDLES.map((h) => (
                      <span
                        key={h}
                        data-handle={h}
                        className="pointer-events-auto absolute size-[9px] -translate-x-1/2 -translate-y-1/2 rounded-[2px] border-[1.5px] border-accent bg-white"
                        style={{ left: HANDLE_POS[h].left, top: HANDLE_POS[h].top, cursor: HANDLE_POS[h].cursor }}
                        onPointerDown={onHandlePointerDown(h)}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        onPointerCancel={onPointerUp}
                      />
                    ))
                  : null}
                {draft && draft.id === selected?.element.id ? (
                  <span className="absolute top-full left-1/2 mt-2 -translate-x-1/2 rounded bg-accent px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-white tabular-nums">
                    {draft.box.width !== draft.from.width || draft.box.height !== draft.from.height
                      ? `${draft.box.width} x ${draft.box.height}`
                      : `${draft.box.x}, ${draft.box.y}`}
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
