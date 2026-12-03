'use client';

import { useState, type FormEvent } from 'react';
import { CheckCircle2, CircleDashed, Trash2 } from 'lucide-react';
import type { ProviderState, Providers } from '@/lib/api';
import { useApi, useMe } from '@/lib/connection';
import { invalidateCapabilities, useAction, useApiQuery } from '@/lib/hooks';
import { humanize } from '@/lib/format';
import { useToast } from '@/components/toast';
import { Badge, Button, ErrorNote, Field, Input, LoadingBlock, Page, PageHeader, Select } from '@/components/ui';

type Slot = 'llm' | 'image';

const SLOT_COPY: Record<Slot, { title: string; about: string; modelHint: string }> = {
  llm: {
    title: 'Language model',
    about: 'Writes headlines and section copy from your brief when you do not supply exact words.',
    modelHint: 'For example gpt-4.1-mini, claude-sonnet-4-5, gemini-2.5-flash or llama3.2.',
  },
  image: {
    title: 'Image model',
    about: 'Generates raster imagery for graphics when a tool is called with generate_image.',
    modelHint: 'For example gpt-image-1 or imagen-4.',
  },
};

function ProviderForm({ slot, state, supported, isAdmin, onSaved }: { slot: Slot; state: ProviderState; supported: string[]; isAdmin: boolean; onSaved: () => void }) {
  const api = useApi();
  const toast = useToast();
  const copy = SLOT_COPY[slot];
  const [provider, setProvider] = useState(state.provider ?? supported[0] ?? '');
  const [model, setModel] = useState(state.model ?? '');
  const [baseUrl, setBaseUrl] = useState(state.baseUrl ?? '');
  // Write-only: typed here, sent once, then cleared. Never read back from the API.
  const [apiKey, setApiKey] = useState('');

  const needsBaseUrl = provider === 'openai-compatible' || provider === 'ollama';
  const keyOptional = provider === 'ollama';
  const hasStoredKey = Boolean(state.configured && (state.hasApiKey ?? state.apiKey));

  const save = useAction(async () => {
    const body: Record<string, string> = { provider };
    if (model.trim()) body.model = model.trim();
    if (baseUrl.trim()) body.baseUrl = baseUrl.trim();
    if (apiKey) body.apiKey = apiKey;
    await api.put('/v1/providers', { [slot]: body });
    setApiKey('');
    invalidateCapabilities();
    toast.ok(`${copy.title} saved`, humanize(provider));
    onSaved();
  });

  const remove = useAction(async () => {
    await api.put('/v1/providers', { [slot]: null });
    setApiKey('');
    setModel('');
    setBaseUrl('');
    invalidateCapabilities();
    toast.ok(`${copy.title} removed`, 'The native engine is used instead.');
    onSaved();
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void save.run();
  };

  return (
    <section className="rounded-xl border border-line bg-panel">
      <div className="flex items-start gap-3 border-b border-line px-5 py-4">
        {state.configured ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-ok" aria-hidden /> : <CircleDashed className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden />}
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 font-display text-[15px] font-semibold">
            {copy.title}
            <Badge tone={state.configured ? 'ok' : 'neutral'}>{state.configured ? 'Connected' : 'Not set'}</Badge>
          </h2>
          <p className="mt-0.5 text-[13px] text-muted">{copy.about}</p>
          {state.configured ? (
            <p className="mt-1.5 text-[12.5px] text-ink-2">
              Using {humanize(state.provider ?? 'unknown')}
              {state.model ? `, model ${state.model}` : ''}
              {state.baseUrl ? `, at ${state.baseUrl}` : ''}. {hasStoredKey ? 'An API key is stored on the server.' : 'No API key is stored.'}
            </p>
          ) : null}
        </div>
      </div>
      <form onSubmit={onSubmit} className="space-y-3.5 px-5 py-4" autoComplete="off">
        <fieldset disabled={!isAdmin} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Provider">
              <Select value={provider} onChange={(e) => setProvider(e.target.value)}>
                {supported.map((p) => (
                  <option key={p} value={p}>
                    {p === 'openai' ? 'OpenAI' : p === 'openai-compatible' ? 'OpenAI compatible' : humanize(p)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Model">
              <Input value={model} onChange={(e) => setModel(e.target.value)} placeholder="Provider default" spellCheck={false} />
            </Field>
          </div>
          <p className="-mt-2 text-[12px] text-muted">{copy.modelHint}</p>
          <Field label={needsBaseUrl ? 'Base URL' : 'Base URL (optional)'} hint={needsBaseUrl ? 'The endpoint of your server, for example http://localhost:11434.' : 'Only needed for proxies and gateways.'}>
            <Input type="url" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://" spellCheck={false} required={provider === 'openai-compatible'} />
          </Field>
          <Field
            label={keyOptional ? 'API key (optional)' : 'API key'}
            hint={hasStoredKey ? 'A key is already stored. Leave this empty to keep it, or type a new one to replace it.' : 'Encrypted at rest on the server and never sent back to the browser.'}
          >
            <Input type="password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={hasStoredKey ? 'Stored (hidden)' : 'Paste the provider key'} autoComplete="new-password" spellCheck={false} />
          </Field>
        </fieldset>
        <ErrorNote error={save.error ?? remove.error} compact />
        {isAdmin ? (
          <div className="flex items-center gap-2 pt-1">
            <Button type="submit" variant="primary" busy={save.pending} disabled={!provider}>
              Save {copy.title.toLowerCase()}
            </Button>
            {state.configured ? (
              <Button variant="danger" busy={remove.pending} icon={<Trash2 className="size-3.5" />} onClick={() => void remove.run()}>
                Remove setting
              </Button>
            ) : null}
          </div>
        ) : null}
      </form>
    </section>
  );
}

export default function ProvidersPage() {
  const me = useMe();
  const isAdmin = me.key.role === 'admin';
  const providers = useApiQuery('providers', (api, signal) => api.get<{ providers: Providers }>('/v1/providers', signal).then((r) => r.providers));
  const data = providers.data;

  return (
    <Page>
      <PageHeader
        title="Providers"
        description="Optional model providers. Leave these empty and the native engine still designs, typesets, renders and exports everything on its own."
      />

      {!isAdmin ? (
        <p className="mb-5 rounded-md bg-warn-soft px-3.5 py-2.5 text-[13px] text-warn">You are connected with a project key, so these settings are read only. Connect with an admin key to change them.</p>
      ) : null}

      {providers.loading && !data ? (
        <LoadingBlock label="Loading provider settings" />
      ) : providers.error ? (
        <ErrorNote error={providers.error} onRetry={providers.reload} />
      ) : data ? (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-6">
            {(['llm', 'image'] as const).map((slot) => (
              <ProviderForm
                key={`${slot}:${data[slot].configured}:${data[slot].provider ?? ''}:${data[slot].model ?? ''}:${data[slot].baseUrl ?? ''}`}
                slot={slot}
                state={data[slot]}
                supported={data.supported[slot]}
                isAdmin={isAdmin}
                onSaved={providers.reload}
              />
            ))}
          </div>
          <aside className="rounded-xl border border-line bg-panel px-5 py-4">
            <h2 className="font-display text-[15px] font-semibold">Works without any provider</h2>
            <p className="mt-1 text-[13px] text-muted">The native engine is always on. A provider only adds generated copy and generated photos on top of it.</p>
            <dl className="mt-3 divide-y divide-line/70 text-[13px]">
              {Object.entries(data.native).map(([name, value]) => (
                <div key={name} className="py-2">
                  <dt className="font-medium">{humanize(name.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase())}</dt>
                  <dd className="text-[12.5px] text-muted">{value === true ? 'Always available' : value === false ? 'Not available' : String(value)}</dd>
                </div>
              ))}
            </dl>
          </aside>
        </div>
      ) : null}
    </Page>
  );
}
