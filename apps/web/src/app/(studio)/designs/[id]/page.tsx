'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useApiQuery } from '@/lib/hooks';
import { GraphicEditor } from '@/components/graphic/editor';
import { UiEditor } from '@/components/uidesign/editor';
import { ErrorNote, Spinner } from '@/components/ui';

export default function DesignPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const query = useApiQuery(`design:${id}`, (api) => api.getDesign(encodeURIComponent(id)));

  if (query.loading) {
    return (
      <div className="workspace flex h-full items-center justify-center gap-2 text-[13px] text-muted" role="status">
        <Spinner /> Opening the design
      </div>
    );
  }
  if (query.error || !query.data) {
    return (
      <div className="flex h-full items-center justify-center p-8">
        <div className="w-full max-w-md space-y-4">
          {query.error ? <ErrorNote error={query.error} onRetry={query.reload} /> : null}
          <Link href="/designs" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-2 hover:text-accent">
            <ArrowLeft className="size-4" /> Back to all designs
          </Link>
        </div>
      </div>
    );
  }

  const { design, versions } = query.data;
  // Keyed by id so switching designs (or projects) starts a clean editing session.
  return design.kind === 'ui' ? <UiEditor key={design.id} initial={design} versions={versions} /> : <GraphicEditor key={design.id} initial={design} versions={versions} />;
}
