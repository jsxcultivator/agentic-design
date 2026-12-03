'use client';

import { useEffect, useRef, useState } from 'react';
import { Circle, ImagePlus, Search, Smile, Square, Type, Upload } from 'lucide-react';
import type { Artboard, Theme } from '@adi/shared';
import { ApiError, toApiError, type AssetItem, type Operation } from '@/lib/api';
import { useApi } from '@/lib/connection';
import { useApiQuery } from '@/lib/hooks';
import { Button, Dialog, EmptyState, ErrorNote, IconButton, Input, LoadingBlock, Popover, Spinner } from '@/components/ui';

export function IconPicker({ onPick, compact = false }: { onPick: (icon: string) => void; compact?: boolean }) {
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setDebounced(query.trim()), 220);
    return () => clearTimeout(id);
  }, [query]);
  const icons = useApiQuery(`icons:${debounced}`, (client) =>
    client.tool<{ icons: string[] }>('search_assets', { kind: 'icon', query: debounced, limit: 60 }).then((r) => r.icons ?? []),
  );
  return (
    <div className={compact ? 'w-full' : 'w-[296px]'}>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" aria-hidden />
        <Input autoFocus aria-label="Search icons" placeholder="Search Lucide icons by name" value={query} onChange={(e) => setQuery(e.target.value)} className="h-8 pl-8" />
      </div>
      <div className="thin-scroll mt-2 h-[216px] overflow-y-auto">
        {icons.loading ? (
          <LoadingBlock label="Searching" />
        ) : icons.error ? (
          <ErrorNote error={icons.error} compact onRetry={icons.reload} />
        ) : icons.data && icons.data.length ? (
          <ul className="grid grid-cols-2 gap-x-1">
            {icons.data.map((name) => (
              <li key={name}>
                <button
                  type="button"
                  title={name}
                  aria-label={`Use icon ${name}`}
                  onClick={() => onPick(name)}
                  className="block w-full truncate rounded-md px-2 py-1 text-left font-mono text-[12px] text-ink-2 hover:bg-accent-soft hover:text-accent"
                >
                  {name}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-2 py-8 text-center text-[12.5px] text-muted">No icon matches &quot;{debounced}&quot;. Try a simpler word such as arrow, star or user.</p>
        )}
      </div>
    </div>
  );
}

export function ImagePickerDialog({ open, onClose, onPick, title = 'Place an image' }: { open: boolean; onClose: () => void; onPick: (asset: AssetItem) => void; title?: string }) {
  const api = useApi();
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const assets = useApiQuery(`picker:assets:${open}`, (client, signal) =>
    open ? client.get<{ assets: AssetItem[] }>('/v1/assets?kind=image,svg&limit=120', signal).then((r) => r.assets) : Promise.resolve([] as AssetItem[]),
  );

  const upload = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      onPick(await api.uploadAsset(file));
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setUploading(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description="Pick an image from this project's assets, or upload a new one."
      width="max-w-[720px]"
      footer={
        <>
          <input
            ref={fileInput}
            type="file"
            hidden
            accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void upload(file);
            }}
          />
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" busy={uploading} icon={<Upload className="size-4" />} onClick={() => fileInput.current?.click()}>
            Upload and place
          </Button>
        </>
      }
    >
      <ErrorNote error={error} compact className="mb-3" />
      <div className="thin-scroll max-h-[46vh] min-h-[180px] overflow-y-auto">
        {assets.loading ? (
          <LoadingBlock label="Loading images" />
        ) : assets.error ? (
          <ErrorNote error={assets.error} onRetry={assets.reload} />
        ) : assets.data && assets.data.length ? (
          <ul className="grid grid-cols-4 gap-2.5 sm:grid-cols-5">
            {assets.data.map((a) => (
              <li key={a.asset_id}>
                <button type="button" onClick={() => onPick(a)} title={a.name} className="checker group block aspect-square w-full overflow-hidden rounded-md border border-line hover:border-accent">
                  <img src={a.url} alt={a.name} loading="lazy" className="size-full object-contain" />
                </button>
                <p className="mt-1 truncate text-[11.5px] text-muted">{a.name}</p>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={<ImagePlus className="size-5" />} title="No images in this project yet">
            Upload one with the button below. It is added to your assets and placed on the artboard.
          </EmptyState>
        )}
      </div>
    </Dialog>
  );
}

/** Toolbar buttons that add new elements to the centre of the artboard. */
export function AddTools({ artboard, theme, onAdd, disabled }: { artboard: Artboard; theme: Theme; onAdd: (operations: Operation[]) => Promise<void>; disabled?: boolean }) {
  const [imageOpen, setImageOpen] = useState(false);
  const [iconOpen, setIconOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const unit = Math.round(Math.min(artboard.width, artboard.height));
  const cx0 = artboard.width / 2;
  const cy0 = artboard.height / 2;

  const add = async (element: Record<string, unknown>) => {
    setBusy(true);
    try {
      await onAdd([{ op: 'add_element', artboard_id: artboard.id, element }]);
    } finally {
      setBusy(false);
    }
  };

  const centred = (w: number, h: number) => ({ x: Math.round(cx0 - w / 2), y: Math.round(cy0 - h / 2), width: Math.round(w), height: Math.round(h) });
  const off = disabled || busy;

  return (
    <div className="flex items-center gap-0.5" role="group" aria-label="Add element">
      <IconButton
        label="Add text"
        disabled={off}
        onClick={() => {
          const fontSize = Math.max(18, Math.round(unit / 14));
          const width = Math.round(artboard.width * 0.6);
          void add({
            type: 'text',
            text: 'New text',
            fontFamily: theme.fonts.display,
            fontWeight: theme.fonts.displayWeight,
            fontSize,
            fill: theme.colors.ink,
            align: 'center',
            x: Math.round(cx0 - width / 2),
            y: Math.round(cy0 - fontSize * 0.6),
            width,
          });
        }}
      >
        <Type className="size-4" />
      </IconButton>
      <IconButton label="Add rectangle" disabled={off} onClick={() => void add({ type: 'rect', fill: theme.colors.brand, radius: 0, ...centred(unit * 0.32, unit * 0.22) })}>
        <Square className="size-4" />
      </IconButton>
      <IconButton label="Add ellipse" disabled={off} onClick={() => void add({ type: 'ellipse', fill: theme.colors.accent, ...centred(unit * 0.26, unit * 0.26) })}>
        <Circle className="size-4" />
      </IconButton>
      <Popover
        open={iconOpen}
        onOpenChange={setIconOpen}
        width="w-auto"
        trigger={({ open, toggle }) => (
          <IconButton label="Add icon" active={open} disabled={off} onClick={toggle}>
            <Smile className="size-4" />
          </IconButton>
        )}
      >
        <IconPicker
          onPick={(icon) => {
            setIconOpen(false);
            void add({ type: 'icon', icon, color: theme.colors.ink, ...centred(unit * 0.12, unit * 0.12) });
          }}
        />
      </Popover>
      <IconButton label="Add image" disabled={off} onClick={() => setImageOpen(true)}>
        {busy ? <Spinner /> : <ImagePlus className="size-4" />}
      </IconButton>
      {imageOpen ? (
        <ImagePickerDialog
          open
          onClose={() => setImageOpen(false)}
          onPick={(asset) => {
            setImageOpen(false);
            const ratio = asset.width && asset.height ? asset.width / asset.height : 1;
            let w = artboard.width * 0.5;
            let h = w / ratio;
            if (h > artboard.height * 0.5) {
              h = artboard.height * 0.5;
              w = h * ratio;
            }
            void add({ type: 'image', src: asset.asset_id, name: asset.name.slice(0, 40), fit: 'cover', ...centred(w, h) });
          }}
        />
      ) : null}
    </div>
  );
}
