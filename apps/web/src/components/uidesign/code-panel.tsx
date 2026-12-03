'use client';

import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, FileCode2, Folder, X } from 'lucide-react';
import { ApiError, toApiError, type ExportResult } from '@/lib/api';
import { useApi } from '@/lib/connection';
import { formatBytes } from '@/lib/format';
import { CopyButton, ErrorNote, IconButton, Spinner, cx } from '@/components/ui';

interface TreeNode {
  name: string;
  path: string;
  children: TreeNode[];
  file: boolean;
}

function buildTree(paths: string[]): TreeNode[] {
  const root: TreeNode = { name: '', path: '', children: [], file: false };
  for (const full of [...paths].sort()) {
    let node = root;
    const parts = full.split('/');
    parts.forEach((part, i) => {
      const path = parts.slice(0, i + 1).join('/');
      let next = node.children.find((c) => c.name === part);
      if (!next) {
        next = { name: part, path, children: [], file: i === parts.length - 1 };
        node.children.push(next);
      }
      node = next;
    });
  }
  const sort = (n: TreeNode) => {
    n.children.sort((a, b) => Number(a.file) - Number(b.file) || a.name.localeCompare(b.name));
    n.children.forEach(sort);
  };
  sort(root);
  return root.children;
}

function Tree({ nodes, depth, active, onPick }: { nodes: TreeNode[]; depth: number; active: string; onPick: (path: string) => void }) {
  return (
    <ul>
      {nodes.map((n) => (
        <li key={n.path}>
          {n.file ? (
            <button
              type="button"
              onClick={() => onPick(n.path)}
              aria-current={active === n.path ? 'true' : undefined}
              className={cx(
                'flex h-7 w-full items-center gap-1.5 pr-2 text-left font-mono text-[12px] outline-offset-[-2px]',
                active === n.path ? 'bg-accent-soft text-accent' : 'text-ink-2 hover:bg-ink/5',
              )}
              style={{ paddingLeft: 10 + depth * 14 }}
            >
              <FileCode2 className="size-3.5 shrink-0 opacity-70" aria-hidden />
              <span className="truncate">{n.name}</span>
            </button>
          ) : (
            <>
              <div className="flex h-7 items-center gap-1.5 pr-2 font-mono text-[12px] text-muted" style={{ paddingLeft: 10 + depth * 14 }}>
                <Folder className="size-3.5 shrink-0" aria-hidden />
                <span className="truncate">{n.name}</span>
              </div>
              <Tree nodes={n.children} depth={depth + 1} active={active} onPick={onPick} />
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Full-height code viewer fed by export_design format=react with inline=true. */
export function CodePanel({ designId, version, onClose }: { designId: string; version: number; onClose: () => void }) {
  const api = useApi();
  const [result, setResult] = useState<ExportResult | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [active, setActive] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    api
      .tool<ExportResult>('export_design', { design_id: designId, format: 'react', inline: true })
      .then((res) => {
        if (!alive) return;
        setResult(res);
        setError(null);
        const files = Object.keys(res.source_files ?? {});
        setActive((cur) => (cur && files.includes(cur) ? cur : (files.find((f) => /src\/(pages|screens)\//.test(f)) ?? files.find((f) => /App\.tsx$/.test(f)) ?? files[0] ?? '')));
      })
      .catch((err: unknown) => {
        if (alive) setError(toApiError(err));
      });
    return () => {
      alive = false;
    };
  }, [api, designId, version, attempt]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const files = useMemo(() => result?.source_files ?? {}, [result]);
  const tree = useMemo(() => buildTree(Object.keys(files)), [files]);
  const source = files[active] ?? '';
  const lines = source ? source.split('\n').length : 0;

  return (
    <div role="dialog" aria-modal="true" aria-label="Generated code" className="fixed inset-0 z-50 flex bg-ink/45 p-6" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mx-auto flex w-full max-w-[1240px] flex-col overflow-hidden rounded-xl bg-panel shadow-[0_24px_70px_-12px_rgba(21,23,28,0.5)]">
        <header className="flex h-12 shrink-0 items-center gap-3 border-b border-line px-4">
          <h2 className="font-display text-[15px] font-semibold">React + Tailwind source</h2>
          <span className="text-[12.5px] text-muted">
            {result ? `${Object.keys(files).length} files for version ${version}. ${result.note ?? ''}` : 'Generated from the current version of this design.'}
          </span>
          <div className="ml-auto flex items-center gap-2">
            {result ? (
              <a href={result.url} target="_blank" rel="noreferrer" className="inline-flex h-7 items-center gap-1.5 rounded-md border border-line-strong px-2.5 text-[12.5px] font-medium hover:bg-subtle">
                <ExternalLink className="size-3.5" /> Download zip{result.size_bytes ? ` (${formatBytes(result.size_bytes)})` : ''}
              </a>
            ) : null}
            <IconButton label="Close code view" onClick={onClose}>
              <X className="size-4" />
            </IconButton>
          </div>
        </header>
        {error ? (
          <div className="p-6">
            <ErrorNote error={error} onRetry={() => setAttempt((a) => a + 1)} />
          </div>
        ) : !result ? (
          <div className="flex flex-1 items-center justify-center gap-2 text-[13px] text-muted">
            <Spinner /> Generating the project
          </div>
        ) : Object.keys(files).length === 0 ? (
          <div className="p-6 text-[13px] text-muted">The export did not include inline source files. Use the download link above to get the project.</div>
        ) : (
          <div className="flex min-h-0 flex-1">
            <nav aria-label="Files" className="thin-scroll w-[250px] shrink-0 overflow-y-auto border-r border-line bg-subtle/60 py-2" data-testid="code-tree">
              <Tree nodes={tree} depth={0} active={active} onPick={setActive} />
            </nav>
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex h-10 shrink-0 items-center gap-3 border-b border-line px-4">
                <code className="truncate font-mono text-[12.5px] font-medium">{active}</code>
                <span className="text-[12px] text-muted tabular-nums">
                  {lines} lines, {formatBytes(source.length)}
                </span>
                <CopyButton text={source} label="Copy file" className="ml-auto" />
              </div>
              <pre className="thin-scroll min-h-0 flex-1 overflow-auto bg-rail px-5 py-4 font-mono text-[12.5px] leading-[1.6] text-[#e6e8ee]" data-testid="code-source" tabIndex={0}>
                <code>{source}</code>
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
