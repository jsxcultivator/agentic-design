import type { TaskStatus } from '@adi/shared';
import type { AdiClient, TaskError, TaskEvent, TaskItem } from './api';

export interface TaskProgress {
  id: string;
  status: TaskStatus;
  progress: number;
  message?: string;
  designId?: string;
  error?: TaskError;
}

export function isTerminal(status: TaskStatus): boolean {
  return status === 'succeeded' || status === 'failed' || status === 'cancelled';
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const id = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(id);
      resolve();
    });
  });

/**
 * Follow one task until it finishes. Live updates come from the task's SSE
 * stream; a slow poll runs alongside so a dropped stream or a task that ended
 * before the stream opened still resolves.
 */
export async function watchTask(
  api: AdiClient,
  taskId: string,
  onUpdate: (progress: TaskProgress) => void,
  signal: AbortSignal,
): Promise<TaskProgress> {
  let latest: TaskProgress = { id: taskId, status: 'queued', progress: 0 };
  let finished = false;
  const inner = new AbortController();
  signal.addEventListener('abort', () => inner.abort());

  const push = (next: TaskProgress) => {
    if (finished) return;
    // Never move backwards if the poll returns an older snapshot than the stream.
    if (!isTerminal(next.status) && next.progress < latest.progress) next = { ...next, progress: latest.progress };
    latest = next;
    if (isTerminal(next.status)) finished = true;
    onUpdate(next);
  };

  const streaming = api
    .stream(
      `/v1/tasks/${taskId}/events`,
      (event, data) => {
        if (event !== 'task' || !data || typeof data !== 'object') return;
        const e = data as TaskEvent;
        push({ id: e.id, status: e.status, progress: e.progress, message: e.message, designId: e.design_id, error: e.error });
      },
      inner.signal,
    )
    .catch(() => undefined);

  const polling = (async () => {
    while (!finished && !inner.signal.aborted) {
      await sleep(1500, inner.signal);
      if (finished || inner.signal.aborted) break;
      try {
        const { task } = await api.get<{ task: TaskItem }>(`/v1/tasks/${taskId}`, inner.signal);
        push({ id: task.id, status: task.status, progress: task.progress, message: task.message, designId: task.designId, error: task.error });
      } catch {
        /* keep trying; the stream may still deliver */
      }
    }
  })();

  await Promise.race([
    (async () => {
      while (!finished && !inner.signal.aborted) await sleep(120, inner.signal);
    })(),
    Promise.all([streaming, polling]),
  ]);
  inner.abort();
  return latest;
}
