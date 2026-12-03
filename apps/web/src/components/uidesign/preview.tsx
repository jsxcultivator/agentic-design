'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Spinner } from '@/components/ui';

export interface ViewportSpec {
  id: 'desktop' | 'tablet' | 'mobile';
  label: string;
  width: number;
  height: number;
}

export const VIEWPORTS: ViewportSpec[] = [
  { id: 'desktop', label: 'Desktop', width: 1440, height: 900 },
  { id: 'tablet', label: 'Tablet', width: 834, height: 1112 },
  { id: 'mobile', label: 'Mobile', width: 390, height: 844 },
];

const STUDIO_STYLE_ID = 'adi-studio-overlay';

function overlayCss(selected: string | null): string {
  // Blocks are wrapped in display:contents containers, so outlines go on their children.
  const base = '[data-adi-block]{cursor:pointer}[data-adi-block]:hover>*{outline:1.5px dashed rgba(35,71,230,.65);outline-offset:-2px}';
  if (!selected) return base;
  const sel = `[data-adi-block="${selected.replace(/[^a-zA-Z0-9_-]/g, '')}"]`;
  return `${base}${sel}>*{outline:2px solid #2347e6 !important;outline-offset:-2px}`;
}

/**
 * The rendered design inside a sandboxed iframe. Scripts stay disabled; the
 * frame is same-origin only so the studio can listen for clicks on blocks,
 * outline the selected one and keep the scroll position across re-renders.
 */
export function UiPreview({
  html,
  viewport,
  framed,
  selectedBlock,
  onSelectBlock,
  loading,
}: {
  html: string | null;
  viewport: ViewportSpec;
  /** Draw a phone frame (mobile app screens). */
  framed: boolean;
  selectedBlock: string | null;
  onSelectBlock: (id: string | null) => void;
  loading: boolean;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const scrollRef = useRef(0);
  const selectedRef = useRef(selectedBlock);
  const selectCb = useRef(onSelectBlock);
  useEffect(() => {
    selectedRef.current = selectedBlock;
    selectCb.current = onSelectBlock;
  });

  useEffect(() => {
    const node = hostRef.current;
    if (!node) return;
    const measure = () => setSize({ width: node.clientWidth, height: node.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const frameDoc = () => {
    try {
      return frameRef.current?.contentDocument ?? null;
    } catch {
      return null;
    }
  };

  const paintSelection = useCallback((id: string | null, scroll: boolean) => {
    const doc = frameDoc();
    if (!doc?.head) return;
    let style = doc.getElementById(STUDIO_STYLE_ID);
    if (!style) {
      style = doc.createElement('style');
      style.id = STUDIO_STYLE_ID;
      doc.head.appendChild(style);
    }
    style.textContent = overlayCss(id);
    if (scroll && id) {
      const target = doc.querySelector(`[data-adi-block="${id.replace(/[^a-zA-Z0-9_-]/g, '')}"]`)?.firstElementChild;
      target?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, []);

  const onLoad = () => {
    const doc = frameDoc();
    const win = frameRef.current?.contentWindow;
    if (!doc || !win) return;
    // Keep the reader's place: restore the last scroll offset, then keep tracking it.
    win.scrollTo(0, scrollRef.current);
    win.addEventListener('scroll', () => {
      scrollRef.current = win.scrollY;
    });
    paintSelection(selectedRef.current, false);
    doc.addEventListener(
      'click',
      (e) => {
        e.preventDefault();
        const target = e.target as Element | null;
        const block = target?.closest?.('[data-adi-block]');
        selectCb.current(block?.getAttribute('data-adi-block') ?? null);
      },
      true,
    );
  };

  useEffect(() => {
    paintSelection(selectedBlock, true);
  }, [selectedBlock, paintSelection]);

  const pad = framed ? 56 : 40;
  const availW = Math.max(100, size.width - pad);
  const availH = Math.max(100, size.height - pad - 24);
  const fixedHeight = framed || viewport.id !== 'desktop';
  const scale = Math.min(1, availW / viewport.width, fixedHeight ? availH / viewport.height : Infinity);
  const frameH = fixedHeight ? viewport.height : Math.max(320, availH / scale);

  return (
    <div ref={hostRef} className="workspace relative flex size-full items-center justify-center overflow-hidden pb-6">
      {size.width > 0 ? (
        <div
          className={`relative shrink-0 overflow-hidden bg-white shadow-[0_1px_2px_rgba(21,23,28,0.2),0_18px_44px_-12px_rgba(21,23,28,0.35)] ${framed ? 'rounded-[28px] ring-[6px] ring-ink' : 'rounded-md'}`}
          style={{ width: viewport.width * scale, height: frameH * scale }}
        >
          {html !== null ? (
            <iframe
              ref={frameRef}
              title="Design preview"
              data-testid="ui-preview"
              sandbox="allow-same-origin"
              srcDoc={html}
              onLoad={onLoad}
              className="origin-top-left border-0 bg-white"
              style={{ width: viewport.width, height: frameH, transform: `scale(${scale})` }}
            />
          ) : null}
        </div>
      ) : null}
      {loading ? (
        <div className="pointer-events-none absolute top-3 right-3 flex items-center gap-1.5 rounded-md bg-panel/90 px-2 py-1 text-[11.5px] text-muted shadow-[0_1px_3px_rgba(21,23,28,0.15)]">
          <Spinner className="size-3" /> {html === null ? 'Rendering' : 'Updating'}
        </div>
      ) : null}
      <p className="pointer-events-none absolute bottom-2 left-3 text-[11.5px] text-muted tabular-nums">
        {viewport.width} px wide, shown at {Math.round(scale * 100)}%
      </p>
    </div>
  );
}
