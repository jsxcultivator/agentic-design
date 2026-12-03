'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Layers, Minus, Plus, ScanSearch, SlidersHorizontal, Sparkles } from 'lucide-react';
import type { Design, GraphicDoc } from '@adi/shared';
import { ApiError, toApiError, type DesignVersion, type Operation } from '@/lib/api';
import { useApi } from '@/lib/connection';
import { clamp } from '@/lib/format';
import { useCapabilities } from '@/lib/hooks';
import { useDesignSession } from '@/lib/session';
import { EditorBar, EditorError, RenderError, handleHistoryKeys, isTypingTarget } from '@/components/editor-chrome';
import { ExportMenu, GRAPHIC_FORMATS } from '@/components/export-menu';
import { InspectPanel } from '@/components/inspect-panel';
import { useToast } from '@/components/toast';
import { Button, ErrorNote, Select, Spinner, cx } from '@/components/ui';
import { AddTools } from './add-tools';
import { EditorCanvas, type CanvasHandle } from './canvas';
import { LayersPanel } from './layers';
import { findElement } from './model';
import { PropertiesPanel } from './properties';

const ZOOM_STEPS = [0.1, 0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.5, 2, 3, 4];

export function GraphicEditor({ initial, versions }: { initial: Design; versions: DesignVersion[] }) {
  const api = useApi();
  const toast = useToast();
  const session = useDesignSession(initial, versions);
  const { design, revision, run } = session;
  const doc = design.doc as GraphicDoc;
  const caps = useCapabilities();

  const [artboardId, setArtboardId] = useState(doc.artboards[0]?.id ?? '');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [svg, setSvg] = useState<{ artboardId: string; markup: string } | null>(null);
  const [svgError, setSvgError] = useState<ApiError | null>(null);
  const [renderKey, setRenderKey] = useState(0);
  const [rendering, setRendering] = useState(false);
  const [zoomMode, setZoomMode] = useState<'fit' | number>('fit');
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [tab, setTab] = useState<'design' | 'inspect'>('design');
  const [varying, setVarying] = useState(false);
  const canvasRef = useRef<CanvasHandle>(null);

  const artboard = doc.artboards.find((a) => a.id === artboardId) ?? doc.artboards[0];
  const activeArtboardId = artboard?.id ?? '';
  const selected = useMemo(() => findElement(artboard, selectedId), [artboard, selectedId]);

  // ---- live SVG for the current artboard, refetched after every saved change ----
  useEffect(() => {
    if (!activeArtboardId) return;
    let active = true;
    queueMicrotask(() => active && setRendering(true));
    api
      .getSvg(design.id, activeArtboardId)
      .then((res) => {
        if (!active) return;
        setSvg({ artboardId: activeArtboardId, markup: res.svg });
        setSvgError(null);
      })
      .catch((err: unknown) => {
        if (active) setSvgError(toApiError(err));
      })
      .finally(() => {
        if (!active) return;
        setRendering(false);
        setRenderKey((k) => k + 1);
      });
    return () => {
      active = false;
    };
  }, [api, design.id, activeArtboardId, revision]);

  // ---- zoom ----
  const fitZoom = useMemo(() => {
    if (!artboard || !viewport.width || !viewport.height) return 0.5;
    const pad = 96;
    return clamp(Math.min((viewport.width - pad) / artboard.width, (viewport.height - pad) / artboard.height), 0.05, 4);
  }, [artboard, viewport]);
  const zoom = zoomMode === 'fit' ? fitZoom : zoomMode;
  const zoomRef = useRef(zoom);
  useEffect(() => {
    zoomRef.current = zoom;
  });
  const zoomBy = useCallback((factor: number) => setZoomMode(clamp(Math.round(zoomRef.current * factor * 100) / 100, 0.05, 8)), []);
  const stepZoom = (dir: 1 | -1) => {
    const next = dir === 1 ? ZOOM_STEPS.find((z) => z > zoom + 0.001) : [...ZOOM_STEPS].reverse().find((z) => z < zoom - 0.001);
    setZoomMode(next ?? (dir === 1 ? 8 : 0.05));
  };

  // ---- edits ----
  const apply = useCallback(
    (operations: Operation[]) => {
      void run(operations);
    },
    [run],
  );

  const commitTransform = useCallback(async (operations: Operation[]) => (await run(operations)) !== null, [run]);

  const addElements = useCallback(
    async (operations: Operation[]) => {
      const affected = await run(operations);
      const created = affected?.[affected.length - 1];
      if (created) {
        setSelectedId(created);
        setTab('design');
      }
    },
    [run],
  );

  const removeSelected = useCallback(() => {
    if (!selectedId) return;
    const id = selectedId;
    setSelectedId(null);
    void run([{ op: 'remove_element', id }]);
  }, [selectedId, run]);

  const duplicateSelected = useCallback(async () => {
    if (!selectedId) return;
    const affected = await run([{ op: 'duplicate_element', id: selectedId, dx: 24, dy: 24 }]);
    const created = affected?.find((a) => a !== selectedId) ?? affected?.[affected.length - 1];
    if (created) setSelectedId(created);
  }, [selectedId, run]);

  // ---- keyboard ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || document.querySelector('[role="dialog"]')) return;
      if (handleHistoryKeys(e, session)) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        void duplicateSelected();
        return;
      }
      if (mod && (e.key === '0' || e.key === '1')) {
        e.preventDefault();
        setZoomMode(e.key === '0' ? 'fit' : 1);
        return;
      }
      if (e.key === 'Escape') {
        setSelectedId(null);
        return;
      }
      if (!selectedId || selected?.element.locked) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        removeSelected();
        return;
      }
      const step = e.shiftKey ? 10 : 1;
      const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      const move = moves[e.key];
      if (move) {
        e.preventDefault();
        canvasRef.current?.nudge(move[0], move[1]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [session, selectedId, selected, removeSelected, duplicateSelected]);

  const makeVariations = async () => {
    setVarying(true);
    try {
      const res = await api.tool<{ variations?: { design_id: string }[]; designs?: { design_id: string }[] }>('generate_design_variations', { design_id: design.id, count: 3 });
      const count = (res.variations ?? res.designs ?? []).length || 3;
      toast.show({ tone: 'ok', title: `${count} variations created`, detail: 'They are saved as separate designs.', link: { href: '/designs', label: 'See them in Designs' } });
    } catch (err) {
      toast.fail('Could not create variations', err);
    } finally {
      setVarying(false);
    }
  };

  if (!artboard) {
    return (
      <div className="flex h-full flex-col">
        <EditorBar session={session} />
        <div className="flex flex-1 items-center justify-center p-8">
          <ErrorNote error={new ApiError('This design has no artboards.', { code: 'empty_design', status: 0, hint: 'Ask an agent to call create_artboard for it, or delete it and create a new one.' })} />
        </div>
      </div>
    );
  }

  const currentSvg = svg && svg.artboardId === artboard.id ? svg.markup : null;

  return (
    <div className="flex h-full flex-col">
      <EditorBar
        session={session}
        center={
          <>
            <AddTools artboard={artboard} theme={doc.theme} onAdd={addElements} />
            {doc.artboards.length > 1 ? (
              <>
                <div className="mx-1 h-5 w-px shrink-0 bg-line" />
                <Select
                  aria-label="Artboard"
                  className="h-8 w-[190px]"
                  value={artboard.id}
                  onChange={(e) => {
                    setArtboardId(e.target.value);
                    setSelectedId(null);
                  }}
                >
                  {doc.artboards.map((a, i) => (
                    <option key={a.id} value={a.id}>
                      {i + 1}. {a.name}
                    </option>
                  ))}
                </Select>
              </>
            ) : null}
          </>
        }
        right={
          <>
            <div className="flex items-center rounded-md border border-line" role="group" aria-label="Zoom">
              <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => stepZoom(-1)} className="flex size-7 items-center justify-center rounded-l-md text-ink-2 hover:bg-ink/7">
                <Minus className="size-3.5" />
              </button>
              <button
                type="button"
                title="Zoom to fit (Ctrl+0)"
                onClick={() => setZoomMode('fit')}
                data-testid="zoom-level"
                className={cx('h-7 w-[52px] border-x border-line text-[12px] font-medium tabular-nums hover:bg-ink/7', zoomMode === 'fit' ? 'text-accent' : 'text-ink-2')}
              >
                {Math.round(zoom * 100)}%
              </button>
              <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => stepZoom(1)} className="flex size-7 items-center justify-center rounded-r-md text-ink-2 hover:bg-ink/7">
                <Plus className="size-3.5" />
              </button>
            </div>
            <Button size="sm" busy={varying} icon={<Sparkles className="size-3.5" />} onClick={() => void makeVariations()} title="Create three alternative versions as new designs">
              Variations
            </Button>
            <ExportMenu designId={design.id} formats={GRAPHIC_FORMATS} params={{ artboard_id: artboard.id }} />
          </>
        }
      />
      <EditorError session={session} />

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-[232px] shrink-0 flex-col border-r border-line bg-panel" aria-label="Layers">
          <div className="flex h-9 shrink-0 items-center gap-1.5 border-b border-line px-3 text-[12.5px] font-semibold">
            <Layers className="size-3.5 text-muted" aria-hidden /> Layers
            <span className="ml-auto text-[11.5px] font-normal text-muted tabular-nums">{artboard.elements.length}</span>
          </div>
          <div className="thin-scroll min-h-0 flex-1 overflow-y-auto">
            <LayersPanel
              elements={artboard.elements}
              selectedId={selectedId}
              selectedPath={selected?.path ?? []}
              onSelect={(id) => {
                setSelectedId(id);
                setTab('design');
              }}
              onOps={(ops) => {
                if (ops.some((o) => o.op === 'remove_element' && o.id === selectedId)) setSelectedId(null);
                apply(ops);
              }}
            />
          </div>
        </aside>

        <div className="relative min-w-0 flex-1">
          <EditorCanvas
            ref={canvasRef}
            artboard={artboard}
            svg={currentSvg}
            renderKey={renderKey}
            zoom={zoom}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onCommit={commitTransform}
            onViewport={setViewport}
            onZoomBy={zoomBy}
          />
          {!currentSvg && !svgError ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 text-[13px] text-muted">
              <Spinner /> Drawing the artboard
            </div>
          ) : null}
          {rendering && currentSvg ? (
            <div className="pointer-events-none absolute top-3 right-3 flex items-center gap-1.5 rounded-md bg-panel/90 px-2 py-1 text-[11.5px] text-muted shadow-[0_1px_3px_rgba(21,23,28,0.15)]">
              <Spinner className="size-3" /> Redrawing
            </div>
          ) : null}
          <RenderError error={svgError} session={session} what="artboard" />
          <p className="pointer-events-none absolute bottom-2.5 left-3 text-[11.5px] text-muted tabular-nums">
            {artboard.name}, {artboard.width} x {artboard.height}
          </p>
        </div>

        <aside className="flex w-[272px] shrink-0 flex-col border-l border-line bg-panel">
          <div className="flex h-9 shrink-0 border-b border-line" role="tablist" aria-label="Side panel">
            {(
              [
                ['design', 'Design', SlidersHorizontal],
                ['inspect', 'Inspect', ScanSearch],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={cx(
                  'flex flex-1 items-center justify-center gap-1.5 border-b-2 text-[12.5px] font-semibold outline-offset-[-2px]',
                  tab === id ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink',
                )}
              >
                <Icon className="size-3.5" aria-hidden /> {label}
              </button>
            ))}
          </div>
          <div className={cx('thin-scroll min-h-0 flex-1 overflow-y-auto', tab !== 'design' && 'hidden')} role="tabpanel" aria-label="Design">
            <PropertiesPanel key={selected?.element.id ?? 'artboard'} artboard={artboard} element={selected?.element ?? null} fonts={caps.data?.fonts ?? []} onOps={apply} />
          </div>
          <div className={cx('min-h-0 flex-1', tab !== 'inspect' && 'hidden')} role="tabpanel" aria-label="Inspect">
            <InspectPanel
              designId={design.id}
              params={{ artboard_id: artboard.id }}
              revision={revision}
              onFocus={(issue) => {
                if (issue.artboardId && issue.artboardId !== artboard.id && doc.artboards.some((a) => a.id === issue.artboardId)) setArtboardId(issue.artboardId);
                if (issue.elementId) setSelectedId(issue.elementId);
              }}
              onApplyFix={async (ops) => (await run(ops)) !== null}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
