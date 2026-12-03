'use client';

import { useRef, useState, type DragEvent, type FormEvent } from 'react';
import { Eraser, ExternalLink, FileArchive, FileCode2, FileText, ImagePlus, Link2, Trash2, Upload } from 'lucide-react';
import { ApiError, toApiError, type AssetItem } from '@/lib/api';
import { useApi } from '@/lib/connection';
import { useAction, useApiQuery, useNow } from '@/lib/hooks';
import { formatBytes, timeAgo } from '@/lib/format';
import { useToast } from '@/components/toast';
import { Button, ConfirmDialog, CopyButton, EmptyState, ErrorNote, IconButton, Input, LoadingBlock, Page, PageHeader, Segmented, Spinner, cx } from '@/components/ui';

type Tab = 'images' | 'render' | 'export';
const KIND_PARAM: Record<Tab, string> = { images: 'image,svg', render: 'render', export: 'export' };

function FileGlyph({ mime }: { mime: string }) {
  const Icon = /zip/.test(mime) ? FileArchive : /json|html|css|javascript|xml/.test(mime) ? FileCode2 : FileText;
  return (
    <div className="flex flex-col items-center gap-1.5 text-muted">
      <Icon className="size-7" strokeWidth={1.5} aria-hidden />
      <span className="font-mono text-[11px]">{mime.split('/').pop()}</span>
    </div>
  );
}

function AssetTile({
  asset,
  tab,
  now,
  onDelete,
  onRemoveBackground,
  working,
}: {
  asset: AssetItem;
  tab: Tab;
  now: number;
  onDelete: () => void;
  onRemoveBackground: () => void;
  working: boolean;
}) {
  const isImage = asset.mime.startsWith('image/');
  const canCutOut = tab === 'images' && isImage && asset.mime !== 'image/svg+xml';
  return (
    <li className="group min-w-0">
      <div className="checker relative flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-line">
        {isImage ? (
          <img src={asset.url} alt={asset.name} loading="lazy" className="max-h-full max-w-full object-contain" />
        ) : (
          <div className="flex size-full items-center justify-center bg-subtle">
            <FileGlyph mime={asset.mime} />
          </div>
        )}
        {working ? (
          <div className="absolute inset-0 flex items-center justify-center gap-2 bg-panel/80 text-[12.5px] text-ink-2">
            <Spinner /> Removing background
          </div>
        ) : null}
        <div className="absolute top-1.5 right-1.5 flex gap-1 rounded-md bg-panel/95 p-0.5 opacity-0 shadow-[0_1px_4px_rgba(21,23,28,0.2)] transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
          <a
            href={asset.url}
            target="_blank"
            rel="noreferrer"
            title="Open file"
            aria-label={`Open ${asset.name}`}
            className="inline-flex size-6 items-center justify-center rounded-md text-ink-2 hover:bg-ink/7"
          >
            <ExternalLink className="size-3.5" />
          </a>
          {canCutOut ? (
            <IconButton size="sm" label="Remove background" onClick={onRemoveBackground} disabled={working}>
              <Eraser className="size-3.5" />
            </IconButton>
          ) : null}
          <IconButton size="sm" label="Delete" onClick={onDelete} className="hover:text-danger">
            <Trash2 className="size-3.5" />
          </IconButton>
        </div>
      </div>
      <p className="mt-1.5 truncate text-[13px] font-medium" title={asset.name}>
        {asset.name}
      </p>
      <p className="truncate text-[12px] text-muted">
        {[asset.width && asset.height ? `${asset.width} x ${asset.height}` : null, formatBytes(asset.size_bytes), timeAgo(asset.created_at, now)].filter(Boolean).join(', ')}
      </p>
      <div className="mt-1 flex items-center gap-1.5">
        <code className="min-w-0 truncate rounded bg-ink/6 px-1 py-0.5 font-mono text-[11px] text-ink-2">{asset.asset_id}</code>
        <CopyButton text={asset.asset_id} label="Copy id" className="h-6 px-1.5 text-[11.5px]" />
      </div>
    </li>
  );
}

export default function AssetsPage() {
  const api = useApi();
  const toast = useToast();
  const now = useNow(30000);
  const [tab, setTab] = useState<Tab>('images');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null);
  const [uploadError, setUploadError] = useState<ApiError | null>(null);
  const [url, setUrl] = useState('');
  const [toDelete, setToDelete] = useState<AssetItem | null>(null);
  const [cutting, setCutting] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const list = useApiQuery(`assets:${tab}`, (client, signal) =>
    client.get<{ assets: AssetItem[] }>(`/v1/assets?kind=${encodeURIComponent(KIND_PARAM[tab])}&limit=200`, signal).then((r) => r.assets),
  );

  const upload = async (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/i.test(f.name));
    if (!images.length) {
      setUploadError(new ApiError('Those files are not images.', { code: 'invalid_input', status: 0, hint: 'Upload PNG, JPEG, WebP, GIF or SVG files up to 15 MB.' }));
      return;
    }
    setUploadError(null);
    setUploading({ done: 0, total: images.length });
    let ok = 0;
    for (const file of images) {
      try {
        const asset = await api.uploadAsset(file);
        ok += 1;
        if (tab === 'images') list.setData((prev) => [asset, ...(prev ?? []).filter((a) => a.asset_id !== asset.asset_id)]);
      } catch (err) {
        const e = toApiError(err);
        setUploadError(new ApiError(`${file.name}: ${e.message}`, { code: e.code, hint: e.hint, status: e.status }));
      }
      setUploading((u) => (u ? { ...u, done: u.done + 1 } : u));
    }
    setUploading(null);
    if (ok) toast.ok(ok === 1 ? 'Image uploaded' : `${ok} images uploaded`);
    if (tab !== 'images') setTab('images');
  };

  const importUrl = useAction(async () => {
    const res = await api.post<{ asset: AssetItem }>('/v1/assets', { url: url.trim() });
    setUrl('');
    toast.ok('Image imported', res.asset.name);
    if (tab === 'images') list.setData((prev) => [res.asset, ...(prev ?? []).filter((a) => a.asset_id !== res.asset.asset_id)]);
    else setTab('images');
  });

  const remove = useAction(async (asset: AssetItem) => {
    await api.del(`/v1/assets/${asset.asset_id}`);
    list.setData((prev) => prev?.filter((a) => a.asset_id !== asset.asset_id));
    setToDelete(null);
    toast.ok('Asset deleted', asset.name);
  });

  const removeBackground = async (asset: AssetItem) => {
    setCutting(asset.asset_id);
    try {
      await api.tool('remove_image_background', { asset_id: asset.asset_id });
      toast.ok('Background removed', 'A transparent copy was added to your images.');
      list.reload();
    } catch (err) {
      toast.fail('Could not remove the background', err);
    } finally {
      setCutting(null);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void upload(Array.from(e.dataTransfer.files));
  };

  const onImport = (e: FormEvent) => {
    e.preventDefault();
    if (url.trim()) void importUrl.run();
  };

  const assets = list.data;

  return (
    <Page wide>
      <PageHeader
        title="Assets"
        description="Images you can place in designs, plus every preview render and exported file the project has produced."
        actions={
          <Button variant="primary" icon={<Upload className="size-4" />} busy={uploading !== null} onClick={() => fileInput.current?.click()}>
            Upload images
          </Button>
        }
      />
      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (files.length) void upload(files);
        }}
      />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented
          label="Asset type"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'images', label: 'Images' },
            { value: 'render', label: 'Renders' },
            { value: 'export', label: 'Exports' },
          ]}
        />
        <form onSubmit={onImport} className="ml-auto flex items-center gap-2">
          <div className="relative w-80">
            <Link2 className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input type="url" aria-label="Image URL to import" placeholder="https://example.com/photo.jpg" value={url} onChange={(e) => setUrl(e.target.value)} className="pl-8" />
          </div>
          <Button type="submit" busy={importUrl.pending} disabled={!url.trim()}>
            Import from URL
          </Button>
        </form>
      </div>

      <ErrorNote error={importUrl.error} className="mb-4" />
      <ErrorNote error={uploadError} className="mb-4" />

      {tab === 'images' ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cx(
            'mb-6 flex items-center justify-center gap-3 rounded-xl border border-dashed px-6 py-5 text-[13px] transition-colors',
            dragging ? 'border-accent bg-accent-soft text-accent' : 'border-line-strong text-muted',
          )}
        >
          {uploading ? (
            <>
              <Spinner /> Uploading {Math.min(uploading.done + 1, uploading.total)} of {uploading.total}
            </>
          ) : (
            <>
              <ImagePlus className="size-5" aria-hidden />
              <span>
                Drop images here, or{' '}
                <button type="button" className="font-medium text-ink underline underline-offset-2" onClick={() => fileInput.current?.click()}>
                  choose files
                </button>
                . PNG, JPEG, WebP, GIF or SVG, up to 15 MB each.
              </span>
            </>
          )}
        </div>
      ) : null}

      {list.loading && !assets ? (
        <LoadingBlock label="Loading assets" />
      ) : list.error ? (
        <ErrorNote error={list.error} onRetry={list.reload} />
      ) : assets && assets.length === 0 ? (
        <EmptyState
          icon={<ImagePlus className="size-5" />}
          title={tab === 'images' ? 'No images yet' : tab === 'render' ? 'No renders yet' : 'No exports yet'}
        >
          {tab === 'images'
            ? 'Upload a photo or logo, or import one by URL. Imported images can be placed in any graphic.'
            : tab === 'render'
              ? 'Preview renders are saved here whenever a design is created or screenshotted.'
              : 'Files appear here each time a design is exported from an editor or by an agent.'}
        </EmptyState>
      ) : assets ? (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-x-5 gap-y-6">
          {assets.map((asset) => (
            <AssetTile
              key={asset.asset_id}
              asset={asset}
              tab={tab}
              now={now}
              working={cutting === asset.asset_id}
              onDelete={() => {
                remove.reset();
                setToDelete(asset);
              }}
              onRemoveBackground={() => void removeBackground(asset)}
            />
          ))}
        </ul>
      ) : null}

      <ConfirmDialog
        open={toDelete !== null}
        title="Delete this asset?"
        confirmLabel="Delete asset"
        busy={remove.pending}
        error={remove.error}
        onClose={() => setToDelete(null)}
        onConfirm={() => toDelete && void remove.run(toDelete)}
      >
        <strong className="font-medium text-ink">{toDelete?.name}</strong> will be deleted. Designs that use it will show a missing image.
      </ConfirmDialog>
    </Page>
  );
}
