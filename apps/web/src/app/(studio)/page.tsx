'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowUpRight, Plus, Shapes } from 'lucide-react';
import type { DesignSummary, TaskItem, Usage } from '@/lib/api';
import { useMe } from '@/lib/connection';
import { useApiQuery, useCapabilities, useNow } from '@/lib/hooks';
import { formatBytes, formatDuration, humanize, timeAgo } from '@/lib/format';
import { DesignThumb, KindBadge, TaskStatusBadge } from '@/components/design-bits';
import { NewDesignDialog } from '@/components/new-design-dialog';
import { Badge, Button, EmptyState, ErrorNote, LoadingBlock, Page, PageHeader, SectionTitle, Segmented } from '@/components/ui';

function UsageChart({ byDay, days }: { byDay: Usage['byDay']; days: number }) {
  // Fill the gaps so quiet days show as empty columns instead of disappearing.
  const map = new Map(byDay.map((d) => [d.day, d.calls]));
  const series: { day: string; calls: number }[] = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - i));
    const key = d.toISOString().slice(0, 10);
    series.push({ day: key, calls: map.get(key) ?? 0 });
  }
  const max = Math.max(1, ...series.map((s) => s.calls));
  const label = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return (
    <div>
      <div className="flex h-32 items-end gap-[3px]" role="img" aria-label={`Tool calls per day for the last ${days} days`}>
        {series.map((s) => (
          <div key={s.day} className="group relative flex h-full flex-1 items-end" title={`${label(s.day)}: ${s.calls} calls`}>
            <div
              className={s.calls ? 'w-full rounded-t-[3px] bg-ink group-hover:bg-accent' : 'w-full rounded-t-[3px] bg-ink/10'}
              style={{ height: s.calls ? `${Math.max(4, (s.calls / max) * 100)}%` : '2px' }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[11.5px] text-muted tabular-nums">
        <span>{label(series[0]!.day)}</span>
        <span>peak {max} calls</span>
        <span>{label(series[series.length - 1]!.day)}</span>
      </div>
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0 border-l border-line pl-4 [&:nth-child(3n+1)]:border-l-0 [&:nth-child(3n+1)]:pl-0">
      <p className="text-[12.5px] text-muted">{label}</p>
      <p className="mt-0.5 font-display text-[26px] leading-none font-semibold tracking-[-0.02em] tabular-nums">{value}</p>
      {note ? <p className="mt-1 text-[12px] text-muted">{note}</p> : null}
    </div>
  );
}

export default function OverviewPage() {
  const me = useMe();
  const router = useRouter();
  const [days, setDays] = useState<'7' | '30' | '90'>('30');
  const [creating, setCreating] = useState(false);
  const usage = useApiQuery(`usage:${days}`, (api, signal) => api.get<{ usage: Usage }>(`/v1/usage?days=${days}`, signal).then((r) => r.usage));
  const designs = useApiQuery('overview:designs', (api, signal) => api.get<{ designs: DesignSummary[] }>('/v1/designs?limit=6', signal).then((r) => r.designs));
  const tasks = useApiQuery('overview:tasks', (api, signal) => api.get<{ tasks: TaskItem[] }>('/v1/tasks?limit=7', signal).then((r) => r.tasks));
  const caps = useCapabilities();
  const now = useNow(30000);

  const totals = usage.data?.totals;
  const errorRate = totals && totals.calls ? (totals.errors / totals.calls) * 100 : 0;

  return (
    <Page>
      <PageHeader
        title={me.project.name}
        description={me.project.description || 'Everything agents and people have made in this project.'}
        actions={
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
            New design
          </Button>
        }
      />

      <section className="rounded-xl border border-line bg-panel p-5">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 className="font-display text-[15px] font-semibold">Usage</h2>
          <Segmented
            label="Period"
            size="sm"
            value={days}
            onChange={setDays}
            options={[
              { value: '7', label: '7 days' },
              { value: '30', label: '30 days' },
              { value: '90', label: '90 days' },
            ]}
          />
        </div>
        {usage.loading ? (
          <LoadingBlock label="Loading usage" />
        ) : usage.error ? (
          <ErrorNote error={usage.error} onRetry={usage.reload} />
        ) : usage.data && totals ? (
          <div className="grid gap-8 lg:grid-cols-[1fr_minmax(0,1.1fr)]">
            <div>
              <div className="grid grid-cols-3 gap-y-5">
                <Stat label="Tool calls" value={totals.calls.toLocaleString()} note={`${totals.errors} failed (${errorRate.toFixed(errorRate && errorRate < 10 ? 1 : 0)}%)`} />
                <Stat label="Designs" value={totals.designs.toLocaleString()} />
                <Stat label="Tasks" value={totals.tasks.toLocaleString()} />
                <Stat label="Assets" value={totals.assets.toLocaleString()} />
                <Stat label="Storage" value={formatBytes(totals.storageBytes)} />
              </div>
              <div className="mt-6">
                <UsageChart byDay={usage.data.byDay} days={usage.data.days} />
              </div>
            </div>
            <div className="min-w-0">
              <p className="mb-1.5 text-[12.5px] text-muted">Calls by tool</p>
              {usage.data.byTool.length === 0 ? (
                <p className="py-6 text-[13px] text-muted">No tool has been called in this period. Create a design, or connect an agent from the Agents page.</p>
              ) : (
                <table className="w-full text-[13px]">
                  <thead className="text-left text-[12px] text-muted">
                    <tr className="border-b border-line">
                      <th className="py-1.5 font-medium">Tool</th>
                      <th className="py-1.5 text-right font-medium">Calls</th>
                      <th className="py-1.5 text-right font-medium">Failed</th>
                      <th className="py-1.5 text-right font-medium">Average</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usage.data.byTool.slice(0, 9).map((t) => {
                      const share = (t.calls / Math.max(1, ...usage.data!.byTool.map((x) => x.calls))) * 100;
                      return (
                        <tr key={t.tool} className="border-b border-line/70 last:border-0">
                          <td className="relative py-1.5 pr-3">
                            <span className="absolute inset-y-1 left-0 rounded-sm bg-accent-soft" style={{ width: `${share}%` }} aria-hidden />
                            <span className="relative px-1.5 font-mono text-[12px]">{t.tool}</span>
                          </td>
                          <td className="py-1.5 text-right tabular-nums">{t.calls}</td>
                          <td className={`py-1.5 text-right tabular-nums ${t.errors ? 'text-danger' : 'text-muted'}`}>{t.errors}</td>
                          <td className="py-1.5 text-right text-muted tabular-nums">{formatDuration(t.avgMs)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        ) : null}
      </section>

      <section className="mt-9">
        <SectionTitle
          aside={
            <Link href="/designs" className="inline-flex items-center gap-1 font-medium text-ink-2 hover:text-accent">
              All designs <ArrowUpRight className="size-3.5" />
            </Link>
          }
        >
          Recent designs
        </SectionTitle>
        {designs.loading ? (
          <LoadingBlock />
        ) : designs.error ? (
          <ErrorNote error={designs.error} onRetry={designs.reload} />
        ) : designs.data && designs.data.length ? (
          <div className="grid grid-cols-3 gap-x-4 gap-y-5 lg:grid-cols-6">
            {designs.data.map((d) => (
              <Link key={d.id} href={`/designs/${d.id}`} className="group block rounded-lg">
                <DesignThumb design={d} className="aspect-[4/5] rounded-lg border border-line p-2 group-hover:border-line-strong" />
                <p className="mt-1.5 truncate text-[13px] font-medium group-hover:text-accent">{d.name}</p>
                <p className="flex items-center gap-1.5 text-[12px] text-muted">
                  <KindBadge kind={d.kind} /> {timeAgo(d.updatedAt, now)}
                </p>
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-line-strong">
            <EmptyState
              icon={<Shapes className="size-5" />}
              title="No designs yet"
              action={
                <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
                  Create the first one
                </Button>
              }
            >
              Describe a poster, a landing page or an app and the engine builds an editable design in a few seconds.
            </EmptyState>
          </div>
        )}
      </section>

      <div className="mt-9 grid gap-9 lg:grid-cols-[1.25fr_1fr]">
        <section className="min-w-0">
          <SectionTitle
            aside={
              <Link href="/tasks" className="inline-flex items-center gap-1 font-medium text-ink-2 hover:text-accent">
                All tasks <ArrowUpRight className="size-3.5" />
              </Link>
            }
          >
            Recent tasks
          </SectionTitle>
          <div className="rounded-xl border border-line bg-panel">
            {tasks.loading ? (
              <LoadingBlock />
            ) : tasks.error ? (
              <div className="p-3">
                <ErrorNote error={tasks.error} onRetry={tasks.reload} />
              </div>
            ) : tasks.data && tasks.data.length ? (
              <ul className="divide-y divide-line/70">
                {tasks.data.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 px-4 py-2.5 text-[13px]">
                    <span className="min-w-0 flex-1 truncate font-mono text-[12px]">{t.tool}</span>
                    <TaskStatusBadge status={t.status} />
                    <span className="w-20 text-right text-[12px] text-muted">{timeAgo(t.createdAt, now)}</span>
                    {t.designId ? (
                      <Link href={`/designs/${t.designId}`} className="text-[12.5px] font-medium text-ink-2 underline-offset-2 hover:text-accent hover:underline">
                        Open
                      </Link>
                    ) : (
                      <span className="w-[34px]" />
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 py-8 text-center text-[13px] text-muted">Tasks appear here whenever a tool creates, edits or exports something.</p>
            )}
          </div>
        </section>

        <section className="min-w-0">
          <SectionTitle
            aside={
              <Link href="/providers" className="inline-flex items-center gap-1 font-medium text-ink-2 hover:text-accent">
                Providers <ArrowUpRight className="size-3.5" />
              </Link>
            }
          >
            Engine status
          </SectionTitle>
          <div className="rounded-xl border border-line bg-panel px-4 py-1">
            {caps.loading ? (
              <LoadingBlock />
            ) : caps.error ? (
              <div className="py-3">
                <ErrorNote error={caps.error} onRetry={caps.reload} />
              </div>
            ) : caps.data ? (
              <dl className="divide-y divide-line/70 text-[13px]">
                {Object.entries(caps.data.rendering).map(([name, state]) => {
                  const ok = /available/i.test(state) && !/unavailable|not available/i.test(state);
                  return (
                    <div key={name} className="flex items-center justify-between gap-3 py-2.5">
                      <dt>{humanize(name)} renderer</dt>
                      <dd className="flex items-center gap-2 text-right text-[12.5px] text-muted">
                        {state.replace(/\s*\((always )?available\)/i, '')}
                        <Badge tone={ok ? 'ok' : 'warn'}>{ok ? 'Ready' : 'Check'}</Badge>
                      </dd>
                    </div>
                  );
                })}
                {(['llm', 'image'] as const).map((kind) => {
                  const p = caps.data!.providers[kind];
                  return (
                    <div key={kind} className="flex items-center justify-between gap-3 py-2.5">
                      <dt>{kind === 'llm' ? 'Language model' : 'Image model'}</dt>
                      <dd className="flex items-center gap-2 text-[12.5px] text-muted">
                        {p.configured ? [p.provider, p.model].filter(Boolean).join(' / ') : 'Native engine only'}
                        <Badge tone={p.configured ? 'ok' : 'neutral'}>{p.configured ? 'Connected' : 'Optional'}</Badge>
                      </dd>
                    </div>
                  );
                })}
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt>Built in</dt>
                  <dd className="text-[12.5px] text-muted">
                    {caps.data.fonts.length} fonts, {caps.data.themes.length} themes, {caps.data.ui.blocks.length} UI blocks
                  </dd>
                </div>
              </dl>
            ) : null}
          </div>
        </section>
      </div>

      {creating ? (
        <NewDesignDialog
          open
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            router.push(`/designs/${id}`);
          }}
        />
      ) : null}
    </Page>
  );
}
