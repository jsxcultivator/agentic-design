'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Code2, Copy, LayoutList, Monitor, Palette, Plus, ScanSearch, Smartphone, SquarePen, Tablet, Trash2 } from 'lucide-react';
import type { Design, UIDoc } from '@adi/shared';
import { ApiError, toApiError, type DesignVersion, type Operation } from '@/lib/api';
import { useApi } from '@/lib/connection';
import { humanize } from '@/lib/format';
import { useCapabilities } from '@/lib/hooks';
import { useDesignSession } from '@/lib/session';
import { EditorBar, EditorError, RenderError, handleHistoryKeys, isTypingTarget } from '@/components/editor-chrome';
import { ExportMenu, UI_FORMATS } from '@/components/export-menu';
import { InspectPanel } from '@/components/inspect-panel';
import { Button, ErrorNote, IconButton, Segmented, Select, cx } from '@/components/ui';
import { BlockEditor } from './block-editor';
import { CodePanel } from './code-panel';
import { UiPreview, VIEWPORTS } from './preview';
import { ThemeEditor } from './theme-editor';

type Tab = 'block' | 'theme' | 'inspect';

export function UiEditor({ initial, versions }: { initial: Design; versions: DesignVersion[] }) {
  const api = useApi();
  const session = useDesignSession(initial, versions);
  const { design, revision, run } = session;
  const doc = design.doc as UIDoc;
  const caps = useCapabilities();

  const [screenId, setScreenId] = useState(doc.screens[0]?.id ?? '');
  const screen = doc.screens.find((s) => s.id === screenId) ?? doc.screens[0];
  const activeScreenId = screen?.id ?? '';
  const isMobileApp = screen?.layout === 'mobile';
  const [viewportId, setViewportId] = useState<'desktop' | 'tablet' | 'mobile'>(isMobileApp ? 'mobile' : 'desktop');
  const [blockId, setBlockId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('block');
  const [html, setHtml] = useState<{ screenId: string; markup: string } | null>(null);
  const [htmlError, setHtmlError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const [newBlock, setNewBlock] = useState('');

  const block = screen?.blocks.find((b) => b.id === blockId) ?? null;
  const specs = caps.data?.ui.blocks;
  const specFor = useCallback((type: string) => specs?.find((s) => s.type === type), [specs]);
  const viewport = VIEWPORTS.find((v) => v.id === (isMobileApp ? 'mobile' : viewportId)) ?? VIEWPORTS[0]!;

  // ---- rendered HTML for the current screen ----
  useEffect(() => {
    if (!activeScreenId) return;
    let active = true;
    queueMicrotask(() => active && setLoading(true));
    api
      .getHtml(design.id, activeScreenId)
      .then((res) => {
        if (!active) return;
        setHtml({ screenId: activeScreenId, markup: res.html });
        setHtmlError(null);
      })
      .catch((err: unknown) => {
        if (active) setHtmlError(toApiError(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api, design.id, activeScreenId, revision]);

  const apply = useCallback(
    (operations: Operation[]) => {
      void run(operations);
    },
    [run],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || document.querySelector('[role="dialog"]')) return;
      if (handleHistoryKeys(e, session)) return;
      if (e.key === 'Escape') setBlockId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [session]);

  const addable = useMemo(() => (specs ?? []).filter((s) => s.layout === screen?.layout || s.layout === 'any'), [specs, screen?.layout]);

  const addBlock = async () => {
    if (!newBlock || !screen) return;
    const after = block?.id;
    const op: Operation = { op: 'add_block', type: newBlock, screen_id: screen.id };
    if (after) op.after = after;
    const affected = await run([op]);
    const created = affected?.[affected.length - 1];
    if (created) {
      setBlockId(created);
      setTab('block');
    }
    setNewBlock('');
  };

  const duplicateBlock = async (id: string) => {
    const affected = await run([{ op: 'duplicate_block', block_id: id }]);
    const created = affected?.find((a) => a !== id);
    if (created) setBlockId(created);
  };

  if (!screen) {
    return (
      <div className="flex h-full flex-col">
        <EditorBar session={session} />
        <div className="flex flex-1 items-center justify-center p-8">
          <ErrorNote error={new ApiError('This design has no screens.', { code: 'empty_design', status: 0, hint: 'Delete it and create a new one, or ask an agent to add a screen.' })} />
        </div>
      </div>
    );
  }

  const currentHtml = html && html.screenId === screen.id ? html.markup : null;

  return (
    <div className="flex h-full flex-col">
      <EditorBar
        session={session}
        center={
          isMobileApp ? (
            <span className="text-[12.5px] text-muted">Phone screen, 390 x 844</span>
          ) : (
            <Segmented
              label="Viewport"
              value={viewportId}
              onChange={setViewportId}
              options={[
                { value: 'desktop', label: <><Monitor className="size-3.5" /> 1440</>, title: 'Desktop, 1440 px' },
                { value: 'tablet', label: <><Tablet className="size-3.5" /> 834</>, title: 'Tablet, 834 px' },
                { value: 'mobile', label: <><Smartphone className="size-3.5" /> 390</>, title: 'Mobile, 390 px' },
              ]}
            />
          )
        }
        right={
          <>
            <Button size="sm" icon={<Code2 className="size-3.5" />} onClick={() => setCodeOpen(true)} data-testid="view-code">
              View code
            </Button>
            <ExportMenu designId={design.id} formats={UI_FORMATS} params={{ screen_id: screen.id, viewport: viewport.id }} />
          </>
        }
      />
      <EditorError session={session} />

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-[240px] shrink-0 flex-col border-r border-line bg-panel">
          {doc.screens.length > 1 ? (
            <div className="shrink-0 border-b border-line">
              <div className="flex h-9 items-center gap-1.5 px-3 text-[12.5px] font-semibold">
                <Smartphone className="size-3.5 text-muted" aria-hidden /> Screens
                <span className="ml-auto text-[11.5px] font-normal text-muted tabular-nums">{doc.screens.length}</span>
              </div>
              <ul className="thin-scroll max-h-[232px] overflow-y-auto pb-1" aria-label="Screens">
                {doc.screens.map((s, i) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      aria-current={s.id === screen.id ? 'true' : undefined}
                      onClick={() => {
                        setScreenId(s.id);
                        setBlockId(null);
                      }}
                      className={cx(
                        'flex h-7.5 w-full items-center gap-2 px-3 text-left text-[12.5px] outline-offset-[-2px]',
                        s.id === screen.id ? 'bg-accent-soft font-medium text-accent' : 'text-ink hover:bg-ink/5',
                      )}
                    >
                      <span className="w-4 text-right text-[11px] text-muted tabular-nums">{i + 1}</span>
                      <span className="truncate">{s.name}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="flex h-9 shrink-0 items-center gap-1.5 border-b border-line px-3 text-[12.5px] font-semibold">
            <LayoutList className="size-3.5 text-muted" aria-hidden /> Blocks
            <span className="ml-auto text-[11.5px] font-normal text-muted tabular-nums">{screen.blocks.length}</span>
          </div>
          <ul className="thin-scroll min-h-0 flex-1 overflow-y-auto py-1" aria-label="Blocks">
            {screen.blocks.length === 0 ? <li className="px-3 py-6 text-center text-[12.5px] text-muted">This screen has no blocks yet. Add one below.</li> : null}
            {screen.blocks.map((b, i) => {
              const selected = b.id === blockId;
              const spec = specFor(b.type);
              const name = spec?.component ?? humanize(b.type);
              return (
                <li key={b.id} className={cx('group/row flex h-8 items-center gap-0.5 pr-1.5 pl-3', selected ? 'bg-accent-soft' : 'hover:bg-ink/5')}>
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      setBlockId(b.id);
                      setTab('block');
                    }}
                    className={cx('flex h-full min-w-0 flex-1 items-center gap-2 text-left text-[12.5px]', selected ? 'font-medium text-accent' : 'text-ink')}
                  >
                    <span className="truncate">{name}</span>
                    {b.variant ? <span className="truncate text-[11px] font-normal text-muted">{b.variant}</span> : null}
                  </button>
                  <div className={cx('shrink-0 items-center', selected ? 'flex' : 'hidden group-focus-within/row:flex group-hover/row:flex')}>
                    <IconButton size="sm" label={`Move ${name} up`} disabled={i === 0} onClick={() => apply([{ op: 'move_block', block_id: b.id, index: i - 1 }])}>
                      <ArrowUp className="size-3.5" />
                    </IconButton>
                    <IconButton size="sm" label={`Move ${name} down`} disabled={i === screen.blocks.length - 1} onClick={() => apply([{ op: 'move_block', block_id: b.id, index: i + 1 }])}>
                      <ArrowDown className="size-3.5" />
                    </IconButton>
                    <IconButton size="sm" label={`Duplicate ${name}`} onClick={() => void duplicateBlock(b.id)}>
                      <Copy className="size-3.5" />
                    </IconButton>
                    <IconButton
                      size="sm"
                      label={`Delete ${name}`}
                      className="hover:text-danger"
                      onClick={() => {
                        if (selected) setBlockId(null);
                        apply([{ op: 'remove_block', block_id: b.id }]);
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </IconButton>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="flex shrink-0 items-center gap-1.5 border-t border-line p-2">
            <Select aria-label="Block type to add" className="h-7.5" value={newBlock} onChange={(e) => setNewBlock(e.target.value)} disabled={!addable.length}>
              <option value="">{caps.loading ? 'Loading block types' : 'Add a block'}</option>
              {addable.map((s) => (
                <option key={s.type} value={s.type} title={s.about}>
                  {s.component ?? humanize(s.type)}
                </option>
              ))}
            </Select>
            <IconButton label={block ? 'Add after the selected block' : 'Add at the end'} disabled={!newBlock || session.saving} onClick={() => void addBlock()} className="border border-line-strong">
              <Plus className="size-4" />
            </IconButton>
          </div>
        </aside>

        <div className="relative min-w-0 flex-1">
          <UiPreview key={screen.id} html={currentHtml} viewport={viewport} framed={isMobileApp} selectedBlock={blockId} onSelectBlock={(id) => { setBlockId(id); if (id) setTab('block'); }} loading={loading} />
          <RenderError error={htmlError} session={session} what="screen" />
        </div>

        <aside className="flex w-[304px] shrink-0 flex-col border-l border-line bg-panel">
          <div className="flex h-9 shrink-0 border-b border-line" role="tablist" aria-label="Side panel">
            {(
              [
                ['block', 'Block', SquarePen],
                ['theme', 'Theme', Palette],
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
          <div className={cx('thin-scroll min-h-0 flex-1 overflow-y-auto', tab !== 'block' && 'hidden')} role="tabpanel" aria-label="Block">
            {block ? (
              <BlockEditor key={block.id} block={block} spec={specFor(block.type)} onOps={apply} />
            ) : (
              <div className="flex flex-col items-center px-6 py-10 text-center text-[12.5px] text-muted">
                <SquarePen className="mb-2 size-5" aria-hidden />
                Click a section in the preview, or pick a block from the list, to edit its words, data and variant.
              </div>
            )}
          </div>
          <div className={cx('thin-scroll min-h-0 flex-1 overflow-y-auto', tab !== 'theme' && 'hidden')} role="tabpanel" aria-label="Theme">
            <ThemeEditor theme={doc.theme} caps={caps.data} onOps={apply} />
          </div>
          <div className={cx('min-h-0 flex-1', tab !== 'inspect' && 'hidden')} role="tabpanel" aria-label="Inspect">
            <InspectPanel
              designId={design.id}
              params={{ screen_id: screen.id }}
              revision={revision}
              slowHint="The design is rendered in a real browser at several viewport sizes. This can take 10 to 30 seconds."
              onFocus={(issue) => {
                if (issue.screenId && issue.screenId !== screen.id && doc.screens.some((s) => s.id === issue.screenId)) setScreenId(issue.screenId);
                const id = issue.elementId ?? (typeof issue.data?.blockId === 'string' ? issue.data.blockId : undefined);
                if (id) setBlockId(id);
                if (!isMobileApp && (issue.viewport === 'desktop' || issue.viewport === 'tablet' || issue.viewport === 'mobile')) setViewportId(issue.viewport);
              }}
              onApplyFix={async (ops) => (await run(ops)) !== null}
            />
          </div>
        </aside>
      </div>

      {codeOpen ? <CodePanel designId={design.id} version={design.version} onClose={() => setCodeOpen(false)} /> : null}
    </div>
  );
}
