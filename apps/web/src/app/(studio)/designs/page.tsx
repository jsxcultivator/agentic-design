'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Copy, MoreHorizontal, PenLine, Plus, Search, Shapes, Trash2 } from 'lucide-react';
import type { DesignSummary } from '@/lib/api';
import { useApi } from '@/lib/connection';
import { useAction, useApiQuery, useNow } from '@/lib/hooks';
import { humanize, timeAgo } from '@/lib/format';
import { DesignThumb, KindBadge } from '@/components/design-bits';
import { NewDesignDialog } from '@/components/new-design-dialog';
import { useToast } from '@/components/toast';
import { Button, ConfirmDialog, EmptyState, ErrorNote, IconButton, Input, LoadingBlock, MenuItem, Page, PageHeader, Popover, Segmented } from '@/components/ui';

type Filter = 'all' | 'graphic' | 'ui';
const PAGE_SIZE = 60;

export default function DesignsPage() {
  const api = useApi();
  const router = useRouter();
  const toast = useToast();
  const now = useNow(30000);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [creating, setCreating] = useState(false);
  const [toDelete, setToDelete] = useState<DesignSummary | null>(null);

  useEffect(() => {
    const id = setTimeout(() => setQuery(search.trim()), 250);
    return () => clearTimeout(id);
  }, [search]);

  const list = useApiQuery(`designs:${filter}:${query}:${limit}`, (client, signal) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (filter !== 'all') params.set('kind', filter);
    if (query) params.set('query', query);
    return client.get<{ designs: DesignSummary[] }>(`/v1/designs?${params}`, signal).then((r) => r.designs);
  });

  const duplicate = useAction(async (design: DesignSummary) => {
    const res = await api.tool<{ design_id: string; name: string }>('duplicate_design', { design_id: design.id });
    toast.ok('Design duplicated', res.name);
    list.reload();
    return res;
  });

  const remove = useAction(async (design: DesignSummary) => {
    await api.del(`/v1/designs/${design.id}`);
    list.setData((prev) => prev?.filter((d) => d.id !== design.id));
    toast.ok('Design deleted', design.name);
    setToDelete(null);
  });

  const designs = list.data;
  const filtered = Boolean(query) || filter !== 'all';

  return (
    <Page wide>
      <PageHeader
        title="Designs"
        description="Graphics and interfaces in this project. Open one to edit it, inspect it or export it."
        actions={
          <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
            New design
          </Button>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented
          label="Kind"
          value={filter}
          onChange={(v) => {
            setFilter(v);
            setLimit(PAGE_SIZE);
          }}
          options={[
            { value: 'all', label: 'All' },
            { value: 'graphic', label: 'Graphics' },
            { value: 'ui', label: 'UI' },
          ]}
        />
        <div className="relative w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input type="search" aria-label="Search designs" placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" />
        </div>
        {designs ? <p className="ml-auto text-[12.5px] text-muted tabular-nums">{designs.length === 1 ? '1 design' : `${designs.length} designs`}</p> : null}
      </div>

      <ErrorNote error={duplicate.error} className="mb-4" />

      {list.loading && !designs ? (
        <LoadingBlock label="Loading designs" />
      ) : list.error ? (
        <ErrorNote error={list.error} onRetry={list.reload} />
      ) : designs && designs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line-strong">
          {filtered ? (
            <EmptyState
              icon={<Search className="size-5" />}
              title="Nothing matches"
              action={
                <Button
                  onClick={() => {
                    setSearch('');
                    setFilter('all');
                  }}
                >
                  Clear search and filter
                </Button>
              }
            >
              No design in this project fits the current search and filter.
            </EmptyState>
          ) : (
            <EmptyState
              icon={<Shapes className="size-5" />}
              title="This project has no designs yet"
              action={
                <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
                  New design
                </Button>
              }
            >
              Create one here, or connect an agent on the Agents page and let it call the design tools.
            </EmptyState>
          )}
        </div>
      ) : designs ? (
        <>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-x-5 gap-y-7">
            {designs.map((d) => (
              <li key={d.id} className="group relative min-w-0">
                <Link href={`/designs/${d.id}`} className="block rounded-lg" aria-label={`Open ${d.name}`}>
                  <DesignThumb
                    design={d}
                    className={`aspect-[4/3] rounded-lg border border-line transition-colors group-hover:border-ink/40 ${d.kind === 'graphic' ? 'p-3' : ''}`}
                  />
                </Link>
                <div className="mt-2 flex items-start gap-1">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-medium" title={d.name}>
                      {d.name}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 truncate text-[12px] text-muted">
                      <KindBadge kind={d.kind} />
                      <span className="truncate">
                        {humanize(d.type)}, v{d.version}, {timeAgo(d.updatedAt, now)}
                      </span>
                    </p>
                  </div>
                  <Popover
                    align="right"
                    width="w-44"
                    trigger={({ toggle }) => (
                      <IconButton label={`Actions for ${d.name}`} size="sm" onClick={toggle} className="mt-0.5">
                        <MoreHorizontal className="size-4" />
                      </IconButton>
                    )}
                  >
                    {(close) => (
                      <>
                        <MenuItem
                          icon={<PenLine className="size-3.5" />}
                          onClick={() => {
                            close();
                            router.push(`/designs/${d.id}`);
                          }}
                        >
                          Open in editor
                        </MenuItem>
                        <MenuItem
                          icon={<Copy className="size-3.5" />}
                          disabled={duplicate.pending}
                          onClick={() => {
                            close();
                            void duplicate.run(d);
                          }}
                        >
                          Duplicate
                        </MenuItem>
                        <MenuItem
                          danger
                          icon={<Trash2 className="size-3.5 text-danger" />}
                          onClick={() => {
                            close();
                            remove.reset();
                            setToDelete(d);
                          }}
                        >
                          Delete
                        </MenuItem>
                      </>
                    )}
                  </Popover>
                </div>
              </li>
            ))}
          </ul>
          {designs.length >= limit ? (
            <div className="mt-8 flex justify-center">
              <Button busy={list.refreshing || list.loading} onClick={() => setLimit((l) => l + PAGE_SIZE)}>
                Load more
              </Button>
            </div>
          ) : null}
        </>
      ) : null}

      {creating ? <NewDesignDialog open onClose={() => setCreating(false)} onCreated={(id) => router.push(`/designs/${id}`)} initialGroup={filter === 'ui' ? 'ui' : 'graphic'} /> : null}

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete this design?"
        confirmLabel="Delete design"
        busy={remove.pending}
        error={remove.error}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && void remove.run(toDelete)}
      >
        <strong className="font-medium text-ink">{toDelete?.name}</strong> will be removed from the project, along with its version history.
      </ConfirmDialog>
    </Page>
  );
}
