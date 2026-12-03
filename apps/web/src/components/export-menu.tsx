'use client';

import { useState } from 'react';
import { CheckCircle2, ChevronDown, Download, ExternalLink } from 'lucide-react';
import { ApiError, toApiError, type ExportResult } from '@/lib/api';
import { useApi } from '@/lib/connection';
import { formatBytes } from '@/lib/format';
import { Button, CopyButton, ErrorNote, MenuItem, Popover, Segmented, Spinner } from './ui';

export interface ExportFormat {
  id: string;
  label: string;
  about: string;
  raster?: boolean;
}

export const GRAPHIC_FORMATS: ExportFormat[] = [
  { id: 'png', label: 'PNG', about: 'Lossless image with transparency', raster: true },
  { id: 'jpeg', label: 'JPEG', about: 'Small photo-friendly image', raster: true },
  { id: 'webp', label: 'WebP', about: 'Compact image for the web', raster: true },
  { id: 'svg', label: 'SVG', about: 'Scalable vector file' },
  { id: 'pdf', label: 'PDF', about: 'Vector document for print' },
  { id: 'figma', label: 'Figma', about: 'Import bundle for Figma' },
  { id: 'json', label: 'JSON', about: 'The editable document' },
];

export const UI_FORMATS: ExportFormat[] = [
  { id: 'react', label: 'React project', about: 'Vite + React + Tailwind, zipped' },
  { id: 'html', label: 'HTML', about: 'One self-contained page' },
  { id: 'tailwind', label: 'Tailwind theme', about: 'Theme CSS variables' },
  { id: 'tokens', label: 'Design tokens', about: 'DTCG, CSS and Tailwind bundle' },
  { id: 'png', label: 'PNG', about: 'Full-page screenshot', raster: true },
  { id: 'pdf', label: 'PDF', about: 'Printable document' },
  { id: 'figma', label: 'Figma', about: 'Import bundle for Figma' },
  { id: 'json', label: 'JSON', about: 'The editable document' },
];

/** Calls export_design for the chosen format and offers the returned signed URL. */
export function ExportMenu({ designId, formats, params }: { designId: string; formats: ExportFormat[]; params?: Record<string, unknown> }) {
  const api = useApi();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [scale, setScale] = useState<'1' | '2'>('1');

  const run = async (format: ExportFormat) => {
    setBusy(format.id);
    setError(null);
    setResult(null);
    try {
      const input: Record<string, unknown> = { design_id: designId, format: format.id, ...params };
      if (format.raster && scale !== '1') input.scale = Number(scale);
      const res = await api.tool<ExportResult>('export_design', input);
      setResult(res);
      // Opening right away saves a click when the browser allows it; the link below always works.
      window.open(res.url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Popover
      align="right"
      width="w-[340px]"
      trigger={({ open, toggle }) => (
        <Button variant="primary" size="sm" aria-expanded={open} onClick={toggle} icon={<Download className="size-3.5" />} data-testid="export-button">
          Export <ChevronDown className="size-3.5 opacity-70" />
        </Button>
      )}
    >
      <div className="flex items-center justify-between px-2.5 pt-1.5 pb-2">
        <span className="text-[12px] text-muted">Image scale</span>
        <Segmented
          label="Image scale"
          size="sm"
          value={scale}
          onChange={setScale}
          options={[
            { value: '1', label: '1x' },
            { value: '2', label: '2x' },
          ]}
        />
      </div>
      <ul className="border-t border-line pt-1.5">
        {formats.map((f) => (
          <li key={f.id}>
            <MenuItem disabled={busy !== null} onClick={() => void run(f)} data-format={f.id}>
              <span className="flex items-center gap-2">
                <span className="w-[104px] shrink-0 font-medium">{f.label}</span>
                <span className="min-w-0 flex-1 truncate text-[12px] text-muted">{f.about}</span>
                {busy === f.id ? <Spinner className="size-3.5" /> : null}
              </span>
            </MenuItem>
          </li>
        ))}
      </ul>
      {error ? <ErrorNote error={error} compact className="m-1.5" /> : null}
      {result ? (
        <div className="m-1.5 rounded-md bg-ok-soft px-2.5 py-2 text-[12.5px]" data-testid="export-result">
          <p className="flex items-center gap-1.5 font-medium text-ok">
            <CheckCircle2 className="size-3.5" aria-hidden /> Export ready
          </p>
          <p className="mt-0.5 truncate text-ink-2" title={result.filename}>
            {result.filename}
            {result.size_bytes ? ` (${formatBytes(result.size_bytes)})` : ''}
          </p>
          {result.note ? <p className="mt-0.5 text-[12px] text-muted">{result.note}</p> : null}
          <div className="mt-2 flex items-center gap-2">
            <a
              href={result.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-7 items-center gap-1.5 rounded-md bg-ink px-2.5 text-[12.5px] font-medium text-white hover:bg-ink-2"
            >
              <ExternalLink className="size-3.5" /> Open file
            </a>
            <CopyButton text={result.url} label="Copy link" />
          </div>
        </div>
      ) : null}
    </Popover>
  );
}
