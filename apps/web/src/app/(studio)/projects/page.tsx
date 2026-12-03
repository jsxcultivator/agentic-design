'use client';

import { useState, type FormEvent } from 'react';
import { Check, FolderKanban, Plus, Trash2 } from 'lucide-react';
import type { ProjectItem } from '@/lib/api';
import { useApi, useConnection, useMe } from '@/lib/connection';
import { useAction, useApiQuery } from '@/lib/hooks';
import { formatDateTime } from '@/lib/format';
import { useToast } from '@/components/toast';
import { Badge, Button, ConfirmDialog, Dialog, EmptyState, ErrorNote, Field, Input, LoadingBlock, Page, PageHeader, Textarea } from '@/components/ui';

/** Admin keys address this project when no x-adi-project header is sent. */
const DEFAULT_PROJECT_ID = 'prj_default';

export default function ProjectsPage() {
  const api = useApi();
  const me = useMe();
  const { setProject, conn } = useConnection();
  const toast = useToast();
  const isAdmin = me.key.role === 'admin';
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [toDelete, setToDelete] = useState<ProjectItem | null>(null);
  const [confirmName, setConfirmName] = useState('');

  // The list is the same whichever project is selected, so key it without the project scope changing results.
  const list = useApiQuery('projects', (client, signal) => client.get<{ projects: ProjectItem[] }>('/v1/projects', signal).then((r) => r.projects));

  const create = useAction(async () => {
    const res = await api.post<{ project: ProjectItem }>('/v1/projects', { name: name.trim(), description: description.trim() || undefined });
    setCreating(false);
    setName('');
    setDescription('');
    toast.ok('Project created', res.project.name);
    list.reload();
  });

  const switchTo = useAction(async (project: ProjectItem) => {
    // The key's own default project needs no override header.
    await setProject(project.id === DEFAULT_PROJECT_ID ? undefined : project.id);
    toast.ok(`Now working in ${project.name}`);
  });

  const remove = useAction(async (project: ProjectItem) => {
    // Never leave the session pointing at a project that no longer exists.
    if (project.id === me.project.id) await setProject(undefined);
    await api.del(`/v1/projects/${project.id}`);
    setToDelete(null);
    toast.ok('Project deleted', project.name);
    list.reload();
  });

  const onCreate = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) void create.run();
  };

  const projects = list.data;

  return (
    <Page>
      <PageHeader
        title="Projects"
        description={
          isAdmin
            ? 'Each project has its own designs, assets, tasks and keys. Your admin key can work in any of them.'
            : 'Your key is bound to one project. Ask an administrator for an admin key to create or switch projects.'
        }
        actions={
          isAdmin ? (
            <Button
              variant="primary"
              icon={<Plus className="size-4" />}
              onClick={() => {
                create.reset();
                setCreating(true);
              }}
            >
              New project
            </Button>
          ) : null
        }
      />

      <ErrorNote error={switchTo.error} className="mb-4" />

      {list.loading && !projects ? (
        <LoadingBlock label="Loading projects" />
      ) : list.error ? (
        <ErrorNote error={list.error} onRetry={list.reload} />
      ) : projects && projects.length === 0 ? (
        <EmptyState icon={<FolderKanban className="size-5" />} title="No projects">
          Create a project to start collecting designs.
        </EmptyState>
      ) : projects ? (
        <ul className="overflow-hidden rounded-xl border border-line bg-panel">
          {projects.map((p) => {
            const current = p.id === me.project.id;
            return (
              <li key={p.id} className="flex items-center gap-4 border-b border-line/70 px-4 py-3.5 last:border-0">
                <span
                  className={`flex size-9 shrink-0 items-center justify-center rounded-full font-display text-[13px] font-semibold ${current ? 'bg-accent text-white' : 'bg-ink/8 text-ink-2'}`}
                  aria-hidden
                >
                  {p.name.trim().slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-[14px] font-medium">
                    <span className="truncate">{p.name}</span>
                    {current ? (
                      <Badge tone="accent">
                        <Check className="size-3" /> Current
                      </Badge>
                    ) : null}
                  </p>
                  <p className="truncate text-[12.5px] text-muted">
                    {p.description ? `${p.description} ` : ''}
                    <span className="font-mono text-[11.5px]">{p.id}</span>
                  </p>
                </div>
                <div className="w-28 text-right text-[12.5px] text-muted">
                  {p.designs !== undefined ? <p className="text-ink-2 tabular-nums">{p.designs === 1 ? '1 design' : `${p.designs} designs`}</p> : null}
                  <p>{formatDateTime(p.createdAt)}</p>
                </div>
                {isAdmin ? (
                  <div className="flex w-[190px] shrink-0 items-center justify-end gap-2">
                    {!current ? (
                      <Button size="sm" busy={switchTo.pending} onClick={() => void switchTo.run(p)}>
                        Switch to this
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="danger"
                      icon={<Trash2 className="size-3.5" />}
                      onClick={() => {
                        remove.reset();
                        setConfirmName('');
                        setToDelete(p);
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}

      {isAdmin && conn?.projectId ? (
        <p className="mt-3 text-[12.5px] text-muted">
          Requests from this studio carry the header <code className="font-mono text-[12px]">x-adi-project: {conn.projectId}</code>.
        </p>
      ) : null}

      <Dialog open={creating} onClose={() => setCreating(false)} title="New project" width="max-w-md">
        <form onSubmit={onCreate} className="space-y-3.5">
          <Field label="Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Spring campaign" maxLength={80} required data-autofocus />
          </Field>
          <Field label="Description (optional)">
            <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What this project is for" maxLength={300} />
          </Field>
          <ErrorNote error={create.error} compact />
          <div className="flex justify-end gap-2 pt-1">
            <Button onClick={() => setCreating(false)}>Cancel</Button>
            <Button type="submit" variant="primary" busy={create.pending} disabled={!name.trim()}>
              Create project
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete this project?"
        confirmLabel="Delete project and its contents"
        busy={remove.pending}
        error={remove.error}
        confirmDisabled={!toDelete || confirmName.trim() !== toDelete.name}
        onClose={() => setToDelete(null)}
        onConfirm={() => {
          if (toDelete && confirmName.trim() === toDelete.name) void remove.run(toDelete);
        }}
      >
        <p>
          This permanently deletes <strong className="font-medium text-ink">{toDelete?.name}</strong> with all of its designs, assets, tasks and project keys. It cannot be undone.
        </p>
        <Field label={`Type the project name to confirm`} className="mt-3">
          <Input value={confirmName} onChange={(e) => setConfirmName(e.target.value)} placeholder={toDelete?.name} />
        </Field>
      </ConfirmDialog>
    </Page>
  );
}
