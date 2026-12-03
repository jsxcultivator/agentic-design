'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Design } from '@adi/shared';
import { ApiError, toApiError, type DesignVersion, type Operation } from './api';
import { useApi } from './connection';

export interface DesignSession {
  design: Design;
  versions: DesignVersion[];
  /** Bumps every time the stored document changed, so previews know to refetch. */
  revision: number;
  /** True while edits are being saved. */
  saving: boolean;
  error: ApiError | null;
  clearError: () => void;
  /** Apply edit operations in order. Resolves to the affected ids, or null if the API refused. */
  run: (operations: Operation[]) => Promise<string[] | null>;
  undo: () => Promise<void>;
  redo: () => Promise<void>;
  rename: (name: string) => Promise<void>;
  /** Re-read the design from the server (after tools that edit it out of band). */
  refresh: () => Promise<void>;
  canUndo: boolean;
  canRedo: boolean;
}

/**
 * Owns the editable copy of one design. Every mutation goes through a single
 * queue so rapid edits (nudges, typing, drags) reach the API in order and the
 * local document always matches the last answer from the server.
 */
export function useDesignSession(initial: Design, initialVersions: DesignVersion[]): DesignSession {
  const api = useApi();
  const [design, setDesign] = useState(initial);
  const [versions, setVersions] = useState(initialVersions);
  const [revision, setRevision] = useState(0);
  const [pending, setPending] = useState(0);
  const [error, setError] = useState<ApiError | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const alive = useRef(true);
  const id = initial.id;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const enqueue = useCallback(<T,>(job: () => Promise<T>): Promise<T | null> => {
    setPending((n) => n + 1);
    const next = queue.current.then(async () => {
      try {
        const value = await job();
        if (alive.current) setError(null);
        return value;
      } catch (err) {
        if (alive.current) setError(toApiError(err));
        return null;
      } finally {
        if (alive.current) setPending((n) => n - 1);
      }
    });
    queue.current = next;
    return next;
  }, []);

  const accept = useCallback((next: Design) => {
    if (!alive.current) return;
    setDesign(next);
    setRevision((r) => r + 1);
  }, []);

  const run = useCallback(
    (operations: Operation[]) =>
      enqueue(async () => {
        const res = await api.applyOps(id, operations);
        accept(res.design);
        return res.affected;
      }),
    [api, id, enqueue, accept],
  );

  const undo = useCallback(async () => {
    await enqueue(async () => accept(await api.undo(id)));
  }, [api, id, enqueue, accept]);

  const redo = useCallback(async () => {
    await enqueue(async () => accept(await api.redo(id)));
  }, [api, id, enqueue, accept]);

  const refresh = useCallback(async () => {
    await enqueue(async () => {
      const res = await api.getDesign(id);
      accept(res.design);
      if (alive.current) setVersions(res.versions);
    });
  }, [api, id, enqueue, accept]);

  const rename = useCallback(
    async (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      await enqueue(async () => {
        await api.tool('update_design', { design_id: id, name: trimmed, render: false });
        if (alive.current) setDesign((d) => ({ ...d, name: trimmed }));
      });
    },
    [api, id, enqueue],
  );

  const clearError = useCallback(() => setError(null), []);

  return useMemo(
    () => ({
      design,
      versions,
      revision,
      saving: pending > 0,
      error,
      clearError,
      run,
      undo,
      redo,
      rename,
      refresh,
      canUndo: design.version > 1,
      canRedo: design.version < design.headVersion,
    }),
    [design, versions, revision, pending, error, clearError, run, undo, redo, rename, refresh],
  );
}
