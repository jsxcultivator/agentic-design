'use client';

import { useEffect, useState } from 'react';
import { AppWindow, ImageOff } from 'lucide-react';
import type { TaskStatus } from '@adi/shared';
import type { DesignSummary } from '@/lib/api';
import { useApi } from '@/lib/connection';
import { Badge, Spinner, cx } from './ui';

/** Strip anything executable before an SVG string is injected into the page. */
export function sanitizeSvg(markup: string): string {
  if (typeof window === 'undefined') return '';
  const doc = new DOMParser().parseFromString(markup, 'image/svg+xml');
  const root = doc.documentElement;
  if (!root || root.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) return '';
  root.querySelectorAll('script, foreignObject, iframe, object, embed').forEach((n) => n.remove());
  root.querySelectorAll('*').forEach((node) => {
    for (const attr of Array.from(node.attributes)) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on')) node.removeAttribute(attr.name);
      else if ((name === 'href' || name === 'xlink:href') && /^\s*javascript:/i.test(attr.value)) node.removeAttribute(attr.name);
    }
  });
  return new XMLSerializer().serializeToString(root);
}

/**
 * Preview for a design. Uses the rendered thumbnail when the API has one; for
 * graphics without a render (fresh duplicates, edited docs) it falls back to
 * the live SVG, which needs no fonts because text is outlined.
 */
export function DesignThumb({ design, className }: { design: DesignSummary; className?: string }) {
  const api = useApi();
  const [svgUrl, setSvgUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const needsSvg = (!design.thumbnail || failed) && design.kind === 'graphic';

  useEffect(() => {
    if (!needsSvg) return;
    let active = true;
    let objectUrl: string | null = null;
    api
      .getSvg(design.id)
      .then((res) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(new Blob([res.svg], { type: 'image/svg+xml' }));
        setSvgUrl(objectUrl);
      })
      .catch(() => undefined);
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [api, design.id, design.version, needsSvg]);

  const src = design.thumbnail && !failed ? design.thumbnail.url : svgUrl;
  const isUi = design.kind === 'ui';

  return (
    <div className={cx('relative flex items-center justify-center overflow-hidden bg-canvas', className)}>
      {src ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          onError={() => setFailed(true)}
          className={cx(isUi ? 'size-full object-cover object-top' : 'max-h-full max-w-full object-contain shadow-[0_2px_10px_rgba(21,23,28,0.14)]')}
        />
      ) : needsSvg ? (
        <Spinner />
      ) : (
        <div className="flex flex-col items-center gap-1.5 text-[12px] text-muted">
          {isUi ? <AppWindow className="size-5" aria-hidden /> : <ImageOff className="size-5" aria-hidden />}
          No preview rendered yet
        </div>
      )}
    </div>
  );
}

const STATUS_TONE: Record<TaskStatus, 'neutral' | 'accent' | 'ok' | 'danger' | 'warn'> = {
  queued: 'neutral',
  running: 'accent',
  succeeded: 'ok',
  failed: 'danger',
  cancelled: 'warn',
};

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  return (
    <Badge tone={STATUS_TONE[status]}>
      {status === 'running' ? <span className="size-1.5 animate-pulse rounded-full bg-accent" aria-hidden /> : null}
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </Badge>
  );
}

export function KindBadge({ kind }: { kind: 'graphic' | 'ui' }) {
  return <Badge tone={kind === 'ui' ? 'accent' : 'neutral'}>{kind === 'ui' ? 'UI' : 'Graphic'}</Badge>;
}
