'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AdiClient, ApiError, normaliseBaseUrl, toApiError, type Connection, type Me } from './api';

const STORAGE_KEY = 'adi.connection.v1';

type Status = 'loading' | 'disconnected' | 'connected';

interface ConnectionContextValue {
  status: Status;
  /** Set when a stored connection could not be validated on load. */
  error: ApiError | null;
  conn: Connection | null;
  me: Me | null;
  api: AdiClient | null;
  connect: (baseUrl: string, apiKey: string) => Promise<Me>;
  disconnect: () => void;
  /** Admin keys only: address another project (undefined = the key's default). */
  setProject: (projectId: string | undefined) => Promise<void>;
  refreshMe: () => Promise<void>;
}

const ConnectionContext = createContext<ConnectionContextValue | null>(null);

function readStored(): Connection | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Connection>;
    if (typeof parsed.baseUrl === 'string' && typeof parsed.apiKey === 'string') {
      return { baseUrl: parsed.baseUrl, apiKey: parsed.apiKey, projectId: parsed.projectId || undefined };
    }
  } catch {
    /* ignore corrupt storage */
  }
  return null;
}

function writeStored(conn: Connection | null) {
  try {
    if (conn) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(conn));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage unavailable */
  }
}

export function ConnectionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [conn, setConn] = useState<Connection | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    let cancelled = false;
    const stored = readStored();
    if (!stored) {
      // Reading localStorage has to wait for the browser, so this state is set after mount.
      queueMicrotask(() => {
        if (!cancelled) setStatus('disconnected');
      });
      return;
    }
    const validate = async (candidate: Connection): Promise<void> => {
      try {
        const res = await new AdiClient(candidate).get<Me>('/v1/me');
        if (cancelled) return;
        setConn(candidate);
        setMe({ key: res.key, project: res.project });
        setStatus('connected');
      } catch (err) {
        if (cancelled) return;
        const apiErr = toApiError(err);
        // A stored project may have been deleted since; fall back to the key's default project.
        if (candidate.projectId && (apiErr.status === 404 || apiErr.status === 403)) {
          const fallback = { baseUrl: candidate.baseUrl, apiKey: candidate.apiKey };
          writeStored(fallback);
          await validate(fallback);
          return;
        }
        setConn(candidate);
        setError(apiErr);
        setStatus('disconnected');
      }
    };
    void validate(stored);
    return () => {
      cancelled = true;
    };
  }, []);

  const connect = useCallback(async (baseUrlInput: string, apiKeyInput: string) => {
    const baseUrl = normaliseBaseUrl(baseUrlInput);
    const apiKey = apiKeyInput.trim();
    if (!baseUrl) throw new ApiError('Enter the API URL.', { code: 'invalid_input', status: 0 });
    if (!apiKey) throw new ApiError('Enter an API key.', { code: 'invalid_input', status: 0, hint: 'Keys start with adi_.' });
    const next: Connection = { baseUrl, apiKey };
    const res = await new AdiClient(next).get<Me>('/v1/me');
    const nextMe: Me = { key: res.key, project: res.project };
    writeStored(next);
    setConn(next);
    setMe(nextMe);
    setError(null);
    setStatus('connected');
    return nextMe;
  }, []);

  const disconnect = useCallback(() => {
    writeStored(null);
    setConn(null);
    setMe(null);
    setError(null);
    setStatus('disconnected');
  }, []);

  const setProject = useCallback(
    async (projectId: string | undefined) => {
      if (!conn) return;
      const next: Connection = { baseUrl: conn.baseUrl, apiKey: conn.apiKey, projectId: projectId || undefined };
      const res = await new AdiClient(next).get<Me>('/v1/me');
      writeStored(next);
      setConn(next);
      setMe({ key: res.key, project: res.project });
    },
    [conn],
  );

  const refreshMe = useCallback(async () => {
    if (!conn) return;
    const res = await new AdiClient(conn).get<Me>('/v1/me');
    setMe({ key: res.key, project: res.project });
  }, [conn]);

  const api = useMemo(() => (conn && status === 'connected' ? new AdiClient(conn) : null), [conn, status]);

  const value = useMemo<ConnectionContextValue>(
    () => ({ status, error, conn, me, api, connect, disconnect, setProject, refreshMe }),
    [status, error, conn, me, api, connect, disconnect, setProject, refreshMe],
  );

  return <ConnectionContext.Provider value={value}>{children}</ConnectionContext.Provider>;
}

export function useConnection(): ConnectionContextValue {
  const ctx = useContext(ConnectionContext);
  if (!ctx) throw new Error('useConnection must be used inside ConnectionProvider');
  return ctx;
}

/** The API client for screens that are only rendered while connected. */
export function useApi(): AdiClient {
  const { api } = useConnection();
  if (!api) throw new Error('Not connected to the ADI API');
  return api;
}

export function useMe(): Me {
  const { me } = useConnection();
  if (!me) throw new Error('Not connected to the ADI API');
  return me;
}
