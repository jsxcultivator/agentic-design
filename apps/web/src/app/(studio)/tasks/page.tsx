'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, ChevronDown, ChevronRight, RefreshCw, Square } from 'lucide-react';
import { type TaskEvent, type TaskItem } from '@/lib/api';
import { useApi } from '@/lib/connection';
import { useApiQuery, useNow, useTaskStream } from '@/lib/hooks';
import { formatDateTime, formatDuration, timeAgo } from '@/lib/format';
import { isTerminal } from '@/lib/tasks';
import { TaskStatusBadge } from '@/components/design-bits';
import { useToast } from '@/components/toast';
import { Badge, Button, EmptyState, ErrorNote, LoadingBlock, Page, PageHeader, ProgressBar, Segmented, Spinner } from '@/components/ui';

type Filter = 'all' | 'active' | 'failed';

function TaskDetail({ id }: { id: string }) {
  const detail = useApiQuery(`task:${id}`, (api, signal) => api.get<{ task: TaskItem }>(`/v1/tasks/${id}`, signal).then((r) => r.task));
  if (detail.loading) {
    return (
      <p className="flex items-center gap-2 text-[12.5px] text-muted">
        <Spinner /> Loading task detail
      </p>
    );
  }
  if (detail.error) return <ErrorNote error={detail.error} compact onRetry={detail.reload} />;
  const task = detail.data;
  if (!task) return null;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="min-w-0">
        <p className="mb-1 text-[12px] font-medium text-muted">Input</p>
        <pre className="thin-scroll max-h-56 overflow-auto rounded-md bg-ink/5 p-2.5 font-mono text-[11.5px] leading-relaxed">{JSON.stringify(task.input ?? {}, null, 2)}</pre>
      </div>
      <div className="min-w-0">
        <p className="mb-1 text-[12px] font-medium text-muted">{task.error ? 'Error' : 'Result'}</p>
        {task.error ? (
          <div className="rounded-md border border-danger/30 bg-danger-soft p-2.5 text-[12.5px] text-danger">
            <p className="font-medium">{task.error.message}</p>
            {task.error.hint ? <p className="mt-0.5">{task.error.hint}</p> : null}
            <p className="mt-1 font-mono text-[11px] opacity-75">{task.error.code}</p>
          </div>
        ) : (
          <pre className="thin-scroll max-h-56 overflow-auto rounded-md bg-ink/5 p-2.5 font-mono text-[11.5px] leading-relaxed">
            {task.result === undefined || task.result === null ? 'No result yet.' : JSON.stringify(task.result, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}

export default function TasksPage() {
  const api = useApi();
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const list = useApiQuery('tasks', (client, signal) => client.get<{ tasks: TaskItem[] }>('/v1/tasks?limit=100', signal).then((r) => r.tasks));
  const { setData, reload } = list;
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const knownIds = useRef<Set<string>>(new Set());
  useEffect(() => {
    knownIds.current = new Set(list.data?.map((t) => t.id));
  }, [list.data]);

  const onEvent = useCallback(
    (e: TaskEvent) => {
      if (!knownIds.current.has(e.id)) {
        // A task we have not listed yet: fetch the list again (debounced) to pick it up.
        if (reloadTimer.current) clearTimeout(reloadTimer.current);
        reloadTimer.current = setTimeout(reload, 300);
        return;
      }
      setData((prev) =>
        prev?.map((t) =>
          t.id === e.id
            ? { ...t, status: e.status, progress: e.progress, message: e.message ?? t.message, error: e.error ?? t.error, designId: e.design_id ?? t.designId, updatedAt: e.updated_at }
            : t,
        ),
      );
    },
    [setData, reload],
  );
  const { live } = useTaskStream('/v1/events', onEvent);

  const tasks = list.data;
  const anyRunning = Boolean(tasks?.some((t) => !isTerminal(t.status)));
  const now = useNow(anyRunning ? 500 : 30000);

  const cancel = async (task: TaskItem) => {
    setCancelling(task.id);
    try {
      const res = await api.post<{ cancelled: boolean }>(`/v1/tasks/${task.id}/cancel`);
      if (res.cancelled) toast.ok('Task cancelled', task.tool);
      else toast.show({ tone: 'info', title: 'The task had already finished', detail: task.tool });
      reload();
    } catch (err) {
      toast.fail('Could not cancel the task', err);
    } finally {
      setCancelling(null);
    }
  };

  const shown = tasks?.filter((t) => (filter === 'all' ? true : filter === 'active' ? !isTerminal(t.status) : t.status === 'failed'));

  return (
    <Page>
      <PageHeader
        title="Tasks"
        description="Every tool call that changes something is recorded here, whether it came from this studio or from an agent."
        actions={
          <>
            <Badge tone={live ? 'ok' : 'neutral'}>
              <span className={`size-1.5 rounded-full ${live ? 'animate-pulse bg-ok' : 'bg-muted'}`} aria-hidden />
              {live ? 'Live' : 'Reconnecting'}
            </Badge>
            <Button icon={<RefreshCw className="size-3.5" />} busy={list.refreshing} onClick={reload}>
              Refresh
            </Button>
          </>
        }
      />

      <div className="mb-4">
        <Segmented
          label="Filter tasks"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All' },
            { value: 'active', label: 'Running' },
            { value: 'failed', label: 'Failed' },
          ]}
        />
      </div>

      {list.loading && !tasks ? (
        <LoadingBlock label="Loading tasks" />
      ) : list.error ? (
        <ErrorNote error={list.error} onRetry={reload} />
      ) : shown && shown.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line-strong">
          <EmptyState icon={<Activity className="size-5" />} title={filter === 'all' ? 'No tasks yet' : filter === 'active' ? 'Nothing is running' : 'No failed tasks'}>
            {filter === 'all'
              ? 'Create or export a design and its task shows up here with live progress.'
              : filter === 'active'
                ? 'New tasks appear here the moment they start. This list updates on its own.'
                : 'Tasks that end with an error are listed here with the reason.'}
          </EmptyState>
        </div>
      ) : shown ? (
        <div className="overflow-hidden rounded-xl border border-line bg-panel">
          <div className="grid grid-cols-[24px_minmax(0,1.5fr)_104px_minmax(0,1.2fr)_84px_120px_120px] items-center gap-3 border-b border-line px-4 py-2 text-[12px] font-medium text-muted">
            <span />
            <span>Tool</span>
            <span>Status</span>
            <span>Progress</span>
            <span className="text-right">Duration</span>
            <span>Started</span>
            <span />
          </div>
          <ul>
            {shown.map((t) => {
              const active = !isTerminal(t.status);
              const started = new Date(t.createdAt).getTime();
              const ended = active ? now : new Date(t.updatedAt).getTime();
              const expanded = open === t.id;
              return (
                <li key={t.id} className="border-b border-line/70 last:border-0">
                  <div className="grid grid-cols-[24px_minmax(0,1.5fr)_104px_minmax(0,1.2fr)_84px_120px_120px] items-center gap-3 px-4 py-2.5 text-[13px]">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-label={expanded ? `Hide details for ${t.tool}` : `Show details for ${t.tool}`}
                      onClick={() => setOpen(expanded ? null : t.id)}
                      className="flex size-6 items-center justify-center rounded text-muted hover:bg-ink/7 hover:text-ink"
                    >
                      {expanded ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                    </button>
                    <div className="min-w-0">
                      <p className="truncate font-mono text-[12.5px]">{t.tool}</p>
                      <p className="truncate font-mono text-[11px] text-muted">{t.id}</p>
                    </div>
                    <div>
                      <TaskStatusBadge status={t.status} />
                    </div>
                    <div className="min-w-0">
                      <ProgressBar
                        value={t.status === 'succeeded' ? 1 : t.progress}
                        indeterminate={t.status === 'running' && t.progress <= 0}
                        tone={t.status === 'succeeded' ? 'ok' : t.status === 'failed' ? 'danger' : t.status === 'cancelled' ? 'muted' : 'accent'}
                      />
                      <p className={`mt-1 truncate text-[12px] ${t.status === 'failed' ? 'text-danger' : 'text-muted'}`} title={t.error?.message ?? t.message}>
                        {t.status === 'failed' ? (t.error?.message ?? 'Failed') : active ? (t.message ?? 'Waiting') : t.status === 'cancelled' ? 'Cancelled' : 'Done'}
                      </p>
                    </div>
                    <span className="text-right text-[12.5px] text-ink-2 tabular-nums">{formatDuration(Math.max(0, ended - started))}</span>
                    <span className="text-[12.5px] text-muted" title={formatDateTime(t.createdAt)}>
                      {timeAgo(t.createdAt, now)}
                    </span>
                    <div className="flex items-center justify-end gap-2">
                      {active ? (
                        <Button size="sm" variant="danger" busy={cancelling === t.id} icon={<Square className="size-3" />} onClick={() => void cancel(t)}>
                          Cancel
                        </Button>
                      ) : null}
                      {t.designId ? (
                        <Link href={`/designs/${t.designId}`} className="text-[12.5px] font-medium text-ink-2 underline-offset-2 hover:text-accent hover:underline">
                          Open design
                        </Link>
                      ) : null}
                    </div>
                  </div>
                  {expanded ? (
                    <div className="border-t border-line/70 bg-subtle/60 px-4 py-3 pl-[52px]">
                      <TaskDetail id={t.id} key={`${t.id}:${t.status}`} />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </Page>
  );
}
