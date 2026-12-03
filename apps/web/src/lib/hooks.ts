'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, toApiError, type AdiClient, type Capabilities, type TaskEvent } from './api';
import { useApi } from './connection';

export interface QueryState<T> {
  data: T | undefined;
  error: ApiError | null;
  loading: boolean;
  /** True while a refetch runs and older data is still shown. */
  refreshing: boolean;
  reload: () => void;
  setData: (updater: (prev: T | undefined) => T | undefined) => void;
}

interface Snapshot<T> {
  key: string;
  data: T | undefined;
  error: ApiError | null;
  done: boolean;
}

/**
 * Fetch something from the API and keep it in state. Refetches when `key`
 * changes, when the connection scope (server / project) changes, or on reload().
 */
export function useApiQuery<T>(key: string, fetcher: (api: AdiClient, signal: AbortSignal) => Promise<T>): QueryState<T> {
  const api = useApi();
  const fullKey = `${api.scope}::${key}`;
  const [snap, setSnap] = useState<Snapshot<T>>({ key: fullKey, data: undefined, error: null, done: false });
  const [tick, setTick] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const fetcherRef = useRef(fetcher);

  useEffect(() => {
    fetcherRef.current = fetcher;
  });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    fetcherRef
      .current(api, controller.signal)
      .then((data) => {
        if (!active) return;
        setSnap({ key: fullKey, data, error: null, done: true });
        setRefreshing(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setSnap((prev) => ({ key: fullKey, data: prev.key === fullKey ? prev.data : undefined, error: toApiError(err), done: true }));
        setRefreshing(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [api, fullKey, tick]);

  const reload = useCallback(() => {
    setRefreshing(true);
    setTick((t) => t + 1);
  }, []);

  const setData = useCallback(
    (updater: (prev: T | undefined) => T | undefined) => {
      setSnap((prev) => (prev.key === fullKey ? { ...prev, data: updater(prev.data) } : prev));
    },
    [fullKey],
  );

  const current = snap.key === fullKey;
  return {
    data: current ? snap.data : undefined,
    error: current ? snap.error : null,
    loading: !current || !snap.done,
    refreshing,
    reload,
    setData,
  };
}

export interface ActionState<A extends unknown[], R> {
  run: (...args: A) => Promise<R | undefined>;
  pending: boolean;
  error: ApiError | null;
  reset: () => void;
}

/** Wrap a mutation with pending + error state. `run` resolves to undefined when it failed. */
export function useAction<A extends unknown[], R>(fn: (...args: A) => Promise<R>): ActionState<A, R> {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });
  const run = useCallback(async (...args: A) => {
    setPending(true);
    setError(null);
    try {
      return await fnRef.current(...args);
    } catch (err) {
      setError(toApiError(err));
      return undefined;
    } finally {
      setPending(false);
    }
  }, []);
  const reset = useCallback(() => setError(null), []);
  return { run, pending, error, reset };
}

/** Subscribe to task events (one task, or every task in the project). Reconnects with backoff. */
export function useTaskStream(path: string | null, onTask: (event: TaskEvent) => void): { live: boolean } {
  const api = useApi();
  const [live, setLive] = useState(false);
  const handlerRef = useRef(onTask);
  useEffect(() => {
    handlerRef.current = onTask;
  });

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    let stopped = false;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const open = () => {
      api
        .stream(
          path,
          (event, data) => {
            if (event === 'task' && data && typeof data === 'object') handlerRef.current(data as TaskEvent);
          },
          controller.signal,
          () => {
            attempt = 0;
            setLive(true);
          },
        )
        .catch(() => undefined)
        .then(() => {
          if (stopped) return;
          setLive(false);
          attempt += 1;
          timer = setTimeout(open, Math.min(15000, 1000 * 2 ** Math.min(attempt, 4)));
        });
    };
    open();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      controller.abort();
      setLive(false);
    };
  }, [api, path]);

  return { live };
}

let capabilitiesCache: { scope: string; promise: Promise<Capabilities> } | null = null;

/** get_design_capabilities is static per server, so share one request across screens. */
export function loadCapabilities(api: AdiClient): Promise<Capabilities> {
  if (!capabilitiesCache || capabilitiesCache.scope !== api.conn.baseUrl) {
    const promise = api.tool<Capabilities>('get_design_capabilities', {});
    capabilitiesCache = { scope: api.conn.baseUrl, promise };
    promise.catch(() => {
      if (capabilitiesCache?.promise === promise) capabilitiesCache = null;
    });
  }
  return capabilitiesCache.promise;
}

export function invalidateCapabilities() {
  capabilitiesCache = null;
}

export function useCapabilities(): QueryState<Capabilities> {
  return useApiQuery('capabilities', (api) => loadCapabilities(api));
}

/** Tick every `ms` while `active`, to keep relative times and running durations fresh. */
export function useNow(ms: number, active = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms, active]);
  return now;
}
