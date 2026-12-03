'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, ScanSearch, Wand2 } from 'lucide-react';
import type { InspectionIssue, InspectionReport } from '@adi/shared';
import { ApiError, toApiError, type Operation } from '@/lib/api';
import { useApi } from '@/lib/connection';
import { Button, ErrorNote, Spinner, cx } from './ui';

const SEVERITY = {
  error: { icon: AlertCircle, tone: 'text-danger', label: 'Error' },
  warning: { icon: AlertTriangle, tone: 'text-warn', label: 'Warning' },
  info: { icon: Info, tone: 'text-accent', label: 'Note' },
} as const;

/**
 * Runs inspect_design and lists what it found. Clicking an issue focuses the
 * related element or block; issues that carry `fix` operations can be applied.
 */
export function InspectPanel({
  designId,
  params,
  revision,
  onFocus,
  onApplyFix,
  slowHint,
}: {
  designId: string;
  /** Extra tool input, e.g. { artboard_id } or { screen_id }. */
  params?: Record<string, unknown>;
  /** Current document revision; results from an older one are flagged as stale. */
  revision: number;
  onFocus: (issue: InspectionIssue) => void;
  onApplyFix: (operations: Operation[]) => Promise<boolean>;
  slowHint?: string;
}) {
  const api = useApi();
  const [report, setReport] = useState<{ data: InspectionReport; revision: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [fixing, setFixing] = useState<number | 'all' | null>(null);
  const latestRevision = useRef(revision);
  useEffect(() => {
    latestRevision.current = revision;
  });

  const inspect = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.inspect(designId, params);
      // Pin the result to the revision that is current now (a fix may have bumped it meanwhile).
      setReport({ data, revision: latestRevision.current });
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const applyFix = async (operations: Operation[], which: number | 'all') => {
    setFixing(which);
    const ok = await onApplyFix(operations);
    setFixing(null);
    if (ok) await inspect();
  };

  const stale = report !== null && report.revision !== revision;
  const data = report?.data;
  const fixable = data?.issues.filter((i) => i.fix && i.fix.length) ?? [];

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line px-3.5 py-3">
        <div className="flex items-center gap-3">
          {data ? (
            <div
              className={cx(
                'flex size-12 shrink-0 items-center justify-center rounded-full border-[3px] font-display text-[16px] font-semibold tabular-nums',
                data.score >= 90 ? 'border-ok text-ok' : data.score >= 70 ? 'border-warn text-warn' : 'border-danger text-danger',
              )}
              aria-label={`Quality score ${data.score} out of 100`}
              data-testid="inspect-score"
            >
              {data.score}
            </div>
          ) : (
            <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-ink/6 text-muted">
              <ScanSearch className="size-5" aria-hidden />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-medium">{data ? (data.passed ? 'Passed' : 'Needs attention') : 'Quality check'}</p>
            <p className="text-[12px] text-muted">
              {data
                ? `${data.counts.error} errors, ${data.counts.warning} warnings, ${data.counts.info} notes`
                : 'Checks bounds, overflow, contrast, overlap, alignment and hierarchy.'}
            </p>
          </div>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <Button size="sm" variant={data ? 'secondary' : 'primary'} busy={loading} onClick={() => void inspect()}>
            {data ? 'Run again' : 'Run inspection'}
          </Button>
          {fixable.length > 1 ? (
            <Button
              size="sm"
              icon={<Wand2 className="size-3.5" />}
              busy={fixing === 'all'}
              disabled={loading || stale || fixing !== null}
              onClick={() => void applyFix(fixable.flatMap((i) => i.fix as Operation[]), 'all')}
            >
              Apply all {fixable.length} fixes
            </Button>
          ) : null}
        </div>
        {loading && slowHint ? <p className="mt-2 text-[12px] text-muted">{slowHint}</p> : null}
        {stale ? <p className="mt-2 rounded-md bg-warn-soft px-2 py-1.5 text-[12px] text-warn">The design changed since this check. Run it again for current results.</p> : null}
        <ErrorNote error={error} compact className="mt-2" />
      </div>

      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto">
        {loading && !data ? (
          <p className="flex items-center justify-center gap-2 py-10 text-[12.5px] text-muted">
            <Spinner /> Inspecting the design
          </p>
        ) : data && data.issues.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-10 text-center">
            <CheckCircle2 className="size-7 text-ok" aria-hidden />
            <p className="mt-2 text-[13px] font-medium">{data.summary || 'No issues found.'}</p>
            <p className="mt-1 text-[12px] text-muted">Checked: {data.checked.map((c) => c.replace(/_/g, ' ')).join(', ')}.</p>
          </div>
        ) : data ? (
          <ul>
            {data.issues.map((issue, i) => {
              const sev = SEVERITY[issue.severity] ?? SEVERITY.info;
              const Icon = sev.icon;
              const target = issue.elementId;
              return (
                <li key={`${issue.code}:${issue.elementId ?? ''}:${i}`} className="border-b border-line/70 px-3.5 py-2.5">
                  <button type="button" onClick={() => onFocus(issue)} className="flex w-full items-start gap-2 rounded text-left" title={target ? 'Select the related item' : undefined}>
                    <Icon className={cx('mt-0.5 size-4 shrink-0', sev.tone)} aria-label={sev.label} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12.5px] font-medium break-words">{issue.message}</span>
                      {issue.suggestion ? <span className="mt-0.5 block text-[12px] break-words text-muted">{issue.suggestion}</span> : null}
                      <span className="mt-1 block font-mono text-[10.5px] text-muted">
                        {issue.code}
                        {issue.viewport ? ` @ ${issue.viewport}` : ''}
                      </span>
                    </span>
                  </button>
                  {issue.fix && issue.fix.length ? (
                    <Button
                      size="sm"
                      className="mt-2 ml-6"
                      icon={<Wand2 className="size-3.5" />}
                      busy={fixing === i}
                      disabled={stale || loading || fixing !== null}
                      onClick={() => void applyFix(issue.fix as Operation[], i)}
                    >
                      Apply fix
                    </Button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : !loading ? (
          <p className="px-6 py-10 text-center text-[12.5px] text-muted">Run the inspection to get a 0 to 100 score and a list of concrete issues, each with a suggested correction.</p>
        ) : null}
      </div>
    </div>
  );
}
