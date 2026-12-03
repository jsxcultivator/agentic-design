'use client';

import { useState, type FormEvent } from 'react';
import { KeyRound, Plus, ShieldAlert } from 'lucide-react';
import type { KeyRecord, ProjectItem } from '@/lib/api';
import { useApi, useMe } from '@/lib/connection';
import { useAction, useApiQuery, useNow } from '@/lib/hooks';
import { formatDateTime, timeAgo } from '@/lib/format';
import { useToast } from '@/components/toast';
import { Badge, Button, ConfirmDialog, CopyButton, Dialog, EmptyState, ErrorNote, Field, Input, LoadingBlock, Page, PageHeader, Select } from '@/components/ui';

export default function KeysPage() {
  const api = useApi();
  const me = useMe();
  const toast = useToast();
  const now = useNow(30000);
  const isAdmin = me.key.role === 'admin';
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState<'project' | 'admin'>('project');
  const [projectId, setProjectId] = useState(me.project.id);
  const [issued, setIssued] = useState<{ key: string; record: KeyRecord } | null>(null);
  const [toRevoke, setToRevoke] = useState<KeyRecord | null>(null);
  const [showRevoked, setShowRevoked] = useState(false);

  const list = useApiQuery('keys', (client, signal) => client.get<{ keys: KeyRecord[] }>('/v1/keys', signal).then((r) => r.keys));
  const projects = useApiQuery('keys:projects', (client, signal) => client.get<{ projects: ProjectItem[] }>('/v1/projects', signal).then((r) => r.projects));

  const create = useAction(async () => {
    const body: Record<string, unknown> = { name: name.trim(), role };
    if (role === 'project') body.project_id = projectId;
    const res = await api.post<{ key: string; record: KeyRecord }>('/v1/keys', body);
    setCreating(false);
    setName('');
    // The plaintext key lives only in this component's state until the dialog closes.
    setIssued({ key: res.key, record: res.record });
    list.reload();
  });

  const revoke = useAction(async (record: KeyRecord) => {
    await api.del(`/v1/keys/${record.id}`);
    setToRevoke(null);
    toast.ok('Key revoked', record.name);
    list.reload();
  });

  const onCreate = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) void create.run();
  };

  const projectName = (id: string | null) => (id ? (projects.data?.find((p) => p.id === id)?.name ?? id) : 'All projects');
  const keys = list.data;
  const revokedCount = keys?.filter((k) => k.revokedAt).length ?? 0;
  const shown = keys?.filter((k) => showRevoked || !k.revokedAt);

  return (
    <Page>
      <PageHeader
        title="API keys"
        description="Keys authenticate agents, scripts and this studio. A project key can only touch one project. An admin key can manage every project, key and provider."
        actions={
          <Button
            variant="primary"
            icon={<Plus className="size-4" />}
            onClick={() => {
              create.reset();
              setRole('project');
              setProjectId(me.project.id);
              setCreating(true);
            }}
          >
            Create key
          </Button>
        }
      />

      {list.loading && !keys ? (
        <LoadingBlock label="Loading keys" />
      ) : list.error ? (
        <ErrorNote error={list.error} onRetry={list.reload} />
      ) : shown && shown.length === 0 ? (
        <EmptyState icon={<KeyRound className="size-5" />} title="No keys to show">
          Create a key for each agent or teammate so you can revoke them one at a time.
        </EmptyState>
      ) : shown ? (
        <div className="overflow-hidden rounded-xl border border-line bg-panel">
          <table className="w-full text-[13px]">
            <thead className="text-left text-[12px] text-muted">
              <tr className="border-b border-line">
                <th className="px-4 py-2 font-medium">Name</th>
                <th className="px-2 py-2 font-medium">Key</th>
                <th className="px-2 py-2 font-medium">Access</th>
                <th className="px-2 py-2 font-medium">Created</th>
                <th className="px-2 py-2 font-medium">Last used</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {shown.map((k) => {
                const mine = k.id === me.key.id;
                return (
                  <tr key={k.id} className={`border-b border-line/70 last:border-0 ${k.revokedAt ? 'text-muted' : ''}`}>
                    <td className="max-w-[260px] px-4 py-3">
                      <p className="flex items-center gap-2 font-medium">
                        <span className="truncate">{k.name}</span>
                        {mine ? <Badge tone="accent">This session</Badge> : null}
                      </p>
                    </td>
                    <td className="px-2 py-3 font-mono text-[12px] whitespace-nowrap">{k.prefix}...</td>
                    <td className="px-2 py-3">
                      {k.revokedAt ? <Badge tone="danger">Revoked</Badge> : <Badge tone={k.role === 'admin' ? 'warn' : 'neutral'}>{k.role === 'admin' ? 'Admin' : 'Project'}</Badge>}
                      <span className="ml-2 text-[12.5px] text-muted">{k.role === 'admin' ? 'All projects' : projectName(k.projectId)}</span>
                    </td>
                    <td className="px-2 py-3 text-[12.5px] whitespace-nowrap text-muted">{formatDateTime(k.createdAt)}</td>
                    <td className="px-2 py-3 text-[12.5px] whitespace-nowrap text-muted">{k.lastUsedAt ? timeAgo(k.lastUsedAt, now) : 'Never'}</td>
                    <td className="px-4 py-3 text-right">
                      {k.revokedAt ? (
                        <span className="text-[12px]">{formatDateTime(k.revokedAt)}</span>
                      ) : (
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={mine}
                          title={mine ? 'A key cannot revoke itself. Connect with another key first.' : undefined}
                          onClick={() => {
                            revoke.reset();
                            setToRevoke(k);
                          }}
                        >
                          Revoke
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      {revokedCount > 0 ? (
        <label className="mt-3 flex w-fit items-center gap-2 text-[12.5px] text-muted">
          <input type="checkbox" checked={showRevoked} onChange={(e) => setShowRevoked(e.target.checked)} className="accent-(--color-accent)" />
          Show {revokedCount} revoked {revokedCount === 1 ? 'key' : 'keys'}
        </label>
      ) : null}

      <Dialog open={creating} onClose={() => setCreating(false)} title="Create API key" width="max-w-md">
        <form onSubmit={onCreate} className="space-y-3.5">
          <Field label="Name" hint="Name it after who or what will use it.">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Claude Code on my laptop" maxLength={80} required data-autofocus />
          </Field>
          {isAdmin ? (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Access">
                <Select value={role} onChange={(e) => setRole(e.target.value as 'project' | 'admin')}>
                  <option value="project">Project key</option>
                  <option value="admin">Admin key</option>
                </Select>
              </Field>
              <Field label="Project">
                <Select value={role === 'admin' ? '' : projectId} onChange={(e) => setProjectId(e.target.value)} disabled={role === 'admin'}>
                  {role === 'admin' ? <option value="">All projects</option> : null}
                  {(projects.data ?? [me.project]).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          ) : (
            <p className="text-[12.5px] text-muted">The new key will have access to {me.project.name} only.</p>
          )}
          {role === 'admin' ? (
            <p className="flex items-start gap-2 rounded-md bg-warn-soft px-3 py-2 text-[12.5px] text-warn">
              <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              Admin keys can delete projects, issue keys and change provider settings. Prefer project keys for agents.
            </p>
          ) : null}
          <ErrorNote error={create.error} compact />
          <div className="flex justify-end gap-2 pt-1">
            <Button onClick={() => setCreating(false)}>Cancel</Button>
            <Button type="submit" variant="primary" busy={create.pending} disabled={!name.trim()}>
              Create key
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={issued !== null}
        onClose={() => setIssued(null)}
        title="Copy your new key now"
        width="max-w-lg"
        dismissable={false}
        footer={
          <Button variant="primary" onClick={() => setIssued(null)}>
            I have saved it
          </Button>
        }
      >
        {issued ? (
          <div className="space-y-3">
            <p className="flex items-start gap-2 rounded-md bg-warn-soft px-3 py-2.5 text-[13px] text-warn">
              <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                <strong className="font-semibold">This is the only time the key is shown.</strong> The server stores a hash, so it cannot be displayed again. If you lose it, revoke it and create a new one.
              </span>
            </p>
            <div className="flex items-center gap-2">
              <code data-testid="new-key" className="min-w-0 flex-1 rounded-md border border-line-strong bg-subtle px-3 py-2 font-mono text-[12.5px] break-all select-all">
                {issued.key}
              </code>
              <CopyButton text={issued.key} label="Copy key" />
            </div>
            <p className="text-[12.5px] text-muted">
              {issued.record.name}, {issued.record.role === 'admin' ? 'admin access to all projects' : `project access to ${projectName(issued.record.projectId)}`}.
            </p>
          </div>
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={toRevoke !== null}
        title="Revoke this key?"
        confirmLabel="Revoke key"
        busy={revoke.pending}
        error={revoke.error}
        onClose={() => setToRevoke(null)}
        onConfirm={() => toRevoke && void revoke.run(toRevoke)}
      >
        Anything still using <strong className="font-medium text-ink">{toRevoke?.name}</strong> ({toRevoke?.prefix}...) will get an unauthorized error straight away.
      </ConfirmDialog>
    </Page>
  );
}
