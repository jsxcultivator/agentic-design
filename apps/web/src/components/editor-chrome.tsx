'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowLeft, Check, Redo2, Undo2 } from 'lucide-react';
import type { DesignSession } from '@/lib/session';
import type { ApiError } from '@/lib/api';
import { Button, CommitInput, ErrorNote, IconButton, Spinner } from './ui';

/** Top bar shared by both editors: back, name, version, undo / redo, then editor-specific tools. */
export function EditorBar({ session, center, right }: { session: DesignSession; center?: ReactNode; right?: ReactNode }) {
  const { design } = session;
  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-panel px-2.5">
      <Link href="/designs" aria-label="Back to designs" title="Back to designs" className="flex size-8 shrink-0 items-center justify-center rounded-md text-ink-2 hover:bg-ink/7">
        <ArrowLeft className="size-4" />
      </Link>
      <div className="w-[250px] min-w-[120px] shrink">
        <CommitInput
          aria-label="Design name"
          value={design.name}
          onCommit={(name) => void session.rename(name)}
          className="h-8 border-transparent bg-transparent px-1.5 font-display text-[14px] font-semibold hover:border-line-strong"
        />
      </div>
      <span
        data-testid="version-indicator"
        className="shrink-0 rounded bg-ink/7 px-1.5 py-0.5 text-[11.5px] font-medium text-ink-2 tabular-nums"
        title={design.version < design.headVersion ? `Viewing version ${design.version}. ${design.headVersion - design.version} newer can be redone.` : `Version ${design.version}, the latest`}
      >
        v{design.version}
        {design.headVersion > design.version ? ` of ${design.headVersion}` : ''}
      </span>
      <span className="flex w-[62px] shrink-0 items-center gap-1 text-[12px] text-muted" aria-live="polite">
        {session.saving ? (
          <>
            <Spinner className="size-3.5" /> Saving
          </>
        ) : (
          <>
            <Check className="size-3.5 text-ok" aria-hidden /> Saved
          </>
        )}
      </span>
      <div className="flex shrink-0 items-center">
        <IconButton label="Undo (Ctrl+Z)" disabled={!session.canUndo} onClick={() => void session.undo()} data-testid="undo">
          <Undo2 className="size-4" />
        </IconButton>
        <IconButton label="Redo (Ctrl+Shift+Z)" disabled={!session.canRedo} onClick={() => void session.redo()} data-testid="redo">
          <Redo2 className="size-4" />
        </IconButton>
      </div>
      <div className="mx-1 h-5 w-px shrink-0 bg-line" />
      <div className="flex min-w-0 flex-1 items-center gap-2">{center}</div>
      <div className="flex shrink-0 items-center gap-2">{right}</div>
    </header>
  );
}

/** Slim banner under the bar for a failed save, with the API's message and hint. */
export function EditorError({ session }: { session: DesignSession }) {
  if (!session.error) return null;
  return (
    <div className="shrink-0 border-b border-danger/30 bg-danger-soft px-3 py-1.5">
      <div className="flex items-center gap-3">
        <ErrorNote error={session.error} compact className="flex-1 border-0 bg-transparent p-0" />
        <button type="button" onClick={session.clearError} className="shrink-0 text-[12.5px] font-medium text-danger underline underline-offset-2">
          Dismiss
        </button>
      </div>
    </div>
  );
}

/** Undo / redo and friends. Returns true when the key event was handled. */
export function handleHistoryKeys(e: KeyboardEvent, session: DesignSession): boolean {
  const mod = e.ctrlKey || e.metaKey;
  if (!mod) return false;
  const key = e.key.toLowerCase();
  if (key === 'z') {
    e.preventDefault();
    if (e.shiftKey) {
      if (session.canRedo) void session.redo();
    } else if (session.canUndo) void session.undo();
    return true;
  }
  if (key === 'y') {
    e.preventDefault();
    if (session.canRedo) void session.redo();
    return true;
  }
  return false;
}

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

/** Shown over the canvas when the server could not draw the current version. */
export function RenderError({ error, session, what }: { error: ApiError | null; session: DesignSession; what: string }) {
  if (!error) return null;
  return (
    <div className="absolute inset-x-6 top-4 z-10 space-y-2">
      <ErrorNote error={error} onRetry={() => void session.refresh()} />
      <div className="flex items-center gap-3 rounded-md border border-line bg-panel px-3.5 py-2.5 text-[13px] shadow-[0_6px_18px_-8px_rgba(21,23,28,0.3)]">
        <span className="min-w-0 flex-1 text-ink-2">
          The server could not draw this version of the {what}. Your edits are saved{session.canUndo ? '; undo the last change to get back to a version that renders.' : '.'}
        </span>
        {session.canUndo ? (
          <Button size="sm" variant="primary" busy={session.saving} icon={<Undo2 className="size-3.5" />} onClick={() => void session.undo()}>
            Undo last change
          </Button>
        ) : null}
      </div>
    </div>
  );
}
