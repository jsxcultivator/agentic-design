'use client';

import { useState, type FormEvent } from 'react';
import { ArrowRight, PlugZap } from 'lucide-react';
import { ApiError, DEFAULT_API_URL, toApiError } from '@/lib/api';
import { useConnection } from '@/lib/connection';
import { Button, ErrorNote, Field, Input } from './ui';

/** URL + key form, validated with GET /v1/me. Shared by the Connect screen and Settings. */
export function ConnectForm({ submitLabel = 'Connect', onConnected }: { submitLabel?: string; onConnected?: () => void }) {
  const { connect, conn, error: storedError } = useConnection();
  const [url, setUrl] = useState(conn?.baseUrl ?? DEFAULT_API_URL);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await connect(url, key);
      setKey('');
      onConnected?.();
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" autoComplete="off">
      <Field label="API URL" hint="Where the ADI API server is listening.">
        <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="http://localhost:8787" spellCheck={false} inputMode="url" required />
      </Field>
      <Field label="API key" hint="Sent as a Bearer token with every request. It is kept in this browser's local storage only.">
        <Input
          type="password"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="adi_..."
          spellCheck={false}
          autoComplete="off"
          required
          data-autofocus
        />
      </Field>
      <ErrorNote error={error ?? (key ? null : storedError)} />
      <Button type="submit" variant="primary" busy={busy} icon={<PlugZap className="size-4" />}>
        {submitLabel}
      </Button>
    </form>
  );
}

export function ConnectScreen() {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(420px,5fr)_7fr]">
      <div className="flex flex-col justify-center bg-panel px-8 py-12 sm:px-14">
        <div className="w-full max-w-[430px]">
          <p className="font-display text-[15px] font-semibold text-accent">ADI Design Studio</p>
          <h1 className="mt-2 font-display text-[34px] leading-[1.08] font-semibold tracking-[-0.02em]">Connect to your design API</h1>
          <p className="mt-3 text-[14px] text-muted">
            The studio is a client of the Agentic Design Infrastructure API. Point it at a server and paste a key to browse, edit and export every design your agents make.
          </p>
          <div className="mt-8">
            <ConnectForm />
          </div>
        </div>
      </div>
      <aside className="workspace hidden items-center justify-center p-12 lg:flex">
        <div className="w-full max-w-[460px] space-y-3">
          <h2 className="font-display text-[18px] font-semibold">Where do I find a key?</h2>
          <ol className="space-y-3 text-[13.5px] text-ink-2">
            {[
              ['Start the API', 'Run pnpm start:api in the repository. It listens on port 8787 by default.'],
              ['Copy the admin key', 'On first start the server prints an admin key and saves it to .adi-data/admin-key.txt.'],
              ['Create narrower keys later', 'Once connected, the API keys page issues project keys for agents and teammates.'],
            ].map(([title, text], i) => (
              <li key={title} className="flex gap-3 rounded-lg border border-line bg-panel p-3.5">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-ink font-display text-[12px] font-semibold text-white">{i + 1}</span>
                <span>
                  <span className="block font-medium text-ink">{title}</span>
                  <span className="text-muted">{text}</span>
                </span>
              </li>
            ))}
          </ol>
          <p className="flex items-center gap-1.5 pt-1 text-[12.5px] text-muted">
            <ArrowRight className="size-3.5" aria-hidden /> Nothing is sent anywhere except the API URL you enter.
          </p>
        </div>
      </aside>
    </div>
  );
}
