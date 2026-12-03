'use client';

import { useState, type ReactNode } from 'react';
import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowDownToLine,
  ArrowUpToLine,
  Copy,
  ImageIcon,
  MousePointerClick,
  Trash2,
  Ungroup,
} from 'lucide-react';
import type { Artboard, DesignElement, Fill, TextElement } from '@adi/shared';
import type { FontInfo, Operation } from '@/lib/api';
import { humanize } from '@/lib/format';
import { Button, ColorField, CommitInput, IconButton, NumberField, Popover, Segmented, Select, Textarea, useCommitOnUnmount } from '@/components/ui';
import { IconPicker, ImagePickerDialog } from './add-tools';
import { elementLabel, fillToCss, isGradient } from './model';

export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="border-b border-line px-3.5 py-3">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[12.5px] font-semibold text-ink">{title}</h3>
        {aside}
      </div>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

export function PropRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[78px_1fr] items-center gap-2">
      <span className="text-[12px] text-muted">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Solid colours are editable; gradients are shown as they are and can be swapped for a solid. */
export function FillEditor({ label, value, onChange, disabled }: { label: string; value: Fill | undefined; onChange: (fill: string) => void; disabled?: boolean }) {
  if (isGradient(value)) {
    const first = value.stops[0]?.color ?? '#000000';
    return (
      <div className="space-y-1.5">
        <div className="h-7 rounded-md border border-line-strong" style={{ background: fillToCss(value) }} role="img" aria-label={`${value.type} gradient`} />
        <p className="text-[11.5px] text-muted">
          {humanize(value.type)} gradient, {value.stops.length} stops ({value.stops.map((s) => s.color.toUpperCase()).join(', ')}). Gradients are read only here.
        </p>
        <Button size="sm" disabled={disabled} onClick={() => onChange(first.slice(0, 7).toUpperCase())}>
          Replace with a solid colour
        </Button>
      </div>
    );
  }
  return <ColorField label={label} value={value} onCommit={onChange} disabled={disabled} />;
}

function TextContent({ element, update, disabled }: { element: TextElement; update: (props: Record<string, unknown>) => void; disabled?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const dirty = draft !== null && draft !== element.text;
  const apply = () => {
    if (dirty && draft !== null && draft.trim() !== '') update({ text: draft });
    setDraft(null);
  };
  useCommitOnUnmount(dirty && draft !== null && draft.trim() !== '' ? () => update({ text: draft }) : null);
  return (
    <div>
      <Textarea
        aria-label="Text content"
        data-testid="text-content"
        rows={Math.min(6, Math.max(2, (draft ?? element.text).split('\n').length + 1))}
        value={draft ?? element.text}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={apply}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            apply();
          } else if (e.key === 'Escape') {
            setDraft(null);
          }
        }}
      />
      <p className="mt-1 text-[11.5px] text-muted">{dirty ? 'Press Ctrl+Enter or click away to apply.' : 'Edit the words here. The canvas redraws with real font outlines.'}</p>
    </div>
  );
}

interface PropertiesProps {
  artboard: Artboard;
  element: DesignElement | null;
  fonts: FontInfo[];
  onOps: (operations: Operation[]) => void;
  disabled?: boolean;
}

const WEIGHT_NAMES: Record<number, string> = { 100: 'Thin', 200: 'Extra light', 300: 'Light', 400: 'Regular', 500: 'Medium', 600: 'Semibold', 700: 'Bold', 800: 'Extra bold', 900: 'Black' };

export function PropertiesPanel({ artboard, element, fonts, onOps, disabled }: PropertiesProps) {
  const [replacing, setReplacing] = useState(false);
  const [iconOpen, setIconOpen] = useState(false);

  if (!element) {
    return (
      <>
        <Section title="Artboard">
          <PropRow label="Name">
            <span className="block truncate text-[12.5px]">{artboard.name}</span>
          </PropRow>
          <PropRow label="Size">
            <span className="text-[12.5px] tabular-nums">
              {artboard.width} x {artboard.height} px
            </span>
          </PropRow>
        </Section>
        <Section title="Background">
          <FillEditor label="Background colour" value={artboard.background} disabled={disabled} onChange={(fill) => onOps([{ op: 'set_background', fill, artboard_id: artboard.id }])} />
        </Section>
        <div className="flex flex-col items-center px-6 py-8 text-center text-[12.5px] text-muted">
          <MousePointerClick className="mb-2 size-5" aria-hidden />
          Click an element on the canvas or in the layer list to edit it. Drag to move, pull a handle to resize, use the arrow keys to nudge.
        </div>
      </>
    );
  }

  const el = element;
  const update = (props: Record<string, unknown>) => onOps([{ op: 'update_element', id: el.id, props }]);
  const transform = (change: Record<string, number>) => onOps([{ op: 'transform_element', id: el.id, ...change }]);
  const align = (to: string) => onOps([{ op: 'align_elements', ids: [el.id], align: to, relative_to: 'artboard' }]);
  const off = disabled || el.locked;

  const fontList = el.type === 'text' && !fonts.some((f) => f.family === el.fontFamily) ? [{ family: el.fontFamily, category: 'current', weights: [el.fontWeight ?? 400] }, ...fonts] : fonts;
  const weights = el.type === 'text' ? (fontList.find((f) => f.family === el.fontFamily)?.weights ?? [400, 700]) : [];

  return (
    <>
      <Section
        title={humanize(el.type)}
        aside={
          <div className="flex items-center">
            <IconButton size="sm" label="Duplicate (Ctrl+D)" disabled={disabled} onClick={() => onOps([{ op: 'duplicate_element', id: el.id }])}>
              <Copy className="size-3.5" />
            </IconButton>
            <IconButton size="sm" label="Bring to front" disabled={disabled} onClick={() => onOps([{ op: 'reorder_element', id: el.id, to: 'front' }])}>
              <ArrowUpToLine className="size-3.5" />
            </IconButton>
            <IconButton size="sm" label="Send to back" disabled={disabled} onClick={() => onOps([{ op: 'reorder_element', id: el.id, to: 'back' }])}>
              <ArrowDownToLine className="size-3.5" />
            </IconButton>
            {el.type === 'group' ? (
              <IconButton size="sm" label="Ungroup" disabled={disabled} onClick={() => onOps([{ op: 'ungroup_element', id: el.id }])}>
                <Ungroup className="size-3.5" />
              </IconButton>
            ) : null}
            <IconButton size="sm" label="Delete (Del)" disabled={disabled} onClick={() => onOps([{ op: 'remove_element', id: el.id }])} className="hover:text-danger">
              <Trash2 className="size-3.5" />
            </IconButton>
          </div>
        }
      >
        <CommitInput aria-label="Layer name" value={el.name ?? ''} placeholder={elementLabel(el)} disabled={disabled} onCommit={(name) => update({ name: name.trim() || null })} />
        {el.role ? <p className="text-[11.5px] text-muted">Role: {el.role}</p> : null}
        {el.locked ? (
          <div className="flex items-center justify-between rounded-md bg-warn-soft px-2 py-1.5 text-[12px] text-warn">
            This layer is locked.
            <button type="button" className="font-medium underline underline-offset-2" onClick={() => update({ locked: false })}>
              Unlock
            </button>
          </div>
        ) : null}
      </Section>

      <Section title="Position and size">
        <div className="grid grid-cols-2 gap-2">
          <NumberField label="X" value={el.x} disabled={off} onCommit={(x) => transform({ x })} />
          <NumberField label="Y" value={el.y} disabled={off} onCommit={(y) => transform({ y })} />
          <NumberField label="W" value={el.width} min={1} disabled={off} onCommit={(width) => transform({ width })} />
          <NumberField label="H" value={el.height} min={1} disabled={off} onCommit={(height) => transform({ height })} />
          <NumberField label="Rotate" value={el.rotation ?? 0} min={-360} max={360} disabled={off} onCommit={(rotation) => transform({ rotation })} />
          <NumberField label="Opacity" title="Opacity in percent" value={Math.round((el.opacity ?? 1) * 100)} min={0} max={100} disabled={off} onCommit={(pct) => update({ opacity: pct / 100 })} />
        </div>
        <div className="flex items-center justify-between pt-0.5" role="group" aria-label="Align to artboard">
          {(
            [
              ['left', 'Align left edge', AlignStartVertical],
              ['center', 'Centre horizontally', AlignCenterVertical],
              ['right', 'Align right edge', AlignEndVertical],
              ['top', 'Align top edge', AlignStartHorizontal],
              ['middle', 'Centre vertically', AlignCenterHorizontal],
              ['bottom', 'Align bottom edge', AlignEndHorizontal],
            ] as const
          ).map(([to, label, Icon]) => (
            <IconButton key={to} size="sm" label={`${label} of the artboard`} disabled={off} onClick={() => align(to)} className="size-7">
              <Icon className="size-4" />
            </IconButton>
          ))}
        </div>
      </Section>

      {el.type === 'text' ? (
        <>
          <Section title="Content">
            <TextContent key={el.id} element={el} update={update} disabled={off} />
          </Section>
          <Section title="Type">
            <PropRow label="Font">
              <Select aria-label="Font family" className="h-7.5" value={el.fontFamily} disabled={off} onChange={(e) => update({ fontFamily: e.target.value })}>
                {fontList.map((f) => (
                  <option key={f.family} value={f.family}>
                    {f.family}
                  </option>
                ))}
              </Select>
            </PropRow>
            <PropRow label="Weight">
              <Select aria-label="Font weight" className="h-7.5" value={String(el.fontWeight ?? 400)} disabled={off} onChange={(e) => update({ fontWeight: Number(e.target.value) })}>
                {(weights.includes(el.fontWeight ?? 400) ? weights : [...weights, el.fontWeight ?? 400].sort((a, b) => a - b)).map((w) => (
                  <option key={w} value={w}>
                    {WEIGHT_NAMES[w] ?? w} {w}
                  </option>
                ))}
              </Select>
            </PropRow>
            <div className="grid grid-cols-2 gap-2">
              <NumberField label="Size" value={el.fontSize} min={1} max={2000} disabled={off} onCommit={(fontSize) => update({ fontSize })} />
              <NumberField label="Line" title="Line height (multiple of the font size)" value={el.lineHeight ?? 1.2} min={0.5} max={4} disabled={off} onCommit={(lineHeight) => update({ lineHeight })} />
              <NumberField label="Spacing" title="Letter spacing in em" value={el.letterSpacing ?? 0} min={-0.2} max={2} disabled={off} onCommit={(letterSpacing) => update({ letterSpacing })} />
              <Select aria-label="Letter case" className="h-7.5" value={el.textTransform ?? 'none'} disabled={off} onChange={(e) => update({ textTransform: e.target.value })}>
                <option value="none">As typed</option>
                <option value="uppercase">Uppercase</option>
                <option value="lowercase">Lowercase</option>
              </Select>
            </div>
            <PropRow label="Align">
              <Segmented
                label="Text alignment"
                size="sm"
                value={el.align ?? 'left'}
                onChange={(a) => !off && update({ align: a })}
                options={[
                  { value: 'left', label: <AlignLeft className="size-3.5" />, title: 'Left' },
                  { value: 'center', label: <AlignCenter className="size-3.5" />, title: 'Centre' },
                  { value: 'right', label: <AlignRight className="size-3.5" />, title: 'Right' },
                ]}
              />
            </PropRow>
          </Section>
          <Section title="Colour">
            <FillEditor label="Text colour" value={el.fill} disabled={off} onChange={(fill) => update({ fill })} />
          </Section>
        </>
      ) : null}

      {el.type === 'rect' || el.type === 'ellipse' || el.type === 'path' ? (
        <>
          <Section title="Fill">
            <FillEditor label="Fill colour" value={el.fill} disabled={off} onChange={(fill) => update({ fill })} />
          </Section>
          <Section title="Outline">
            <ColorField label="Outline colour" value={el.stroke} disabled={off} onCommit={(stroke) => update({ stroke, strokeWidth: el.strokeWidth ?? 2 })} />
            <div className="grid grid-cols-2 gap-2">
              <NumberField label="Width" value={el.strokeWidth ?? 0} min={0} max={200} disabled={off} onCommit={(strokeWidth) => update(strokeWidth === 0 ? { strokeWidth: null, stroke: null } : { strokeWidth, stroke: el.stroke ?? '#000000' })} />
              {el.type === 'rect' ? (
                <NumberField
                  label="Radius"
                  title="Corner radius"
                  value={typeof el.radius === 'number' ? el.radius : Array.isArray(el.radius) ? el.radius[0] : 0}
                  min={0}
                  max={5000}
                  disabled={off}
                  onCommit={(radius) => update({ radius })}
                />
              ) : null}
            </div>
          </Section>
        </>
      ) : null}

      {el.type === 'line' ? (
        <Section title="Line">
          <ColorField label="Line colour" value={el.stroke} disabled={off} onCommit={(stroke) => update({ stroke })} />
          <NumberField label="Width" value={el.strokeWidth} min={0.25} max={200} disabled={off} onCommit={(strokeWidth) => update({ strokeWidth })} />
        </Section>
      ) : null}

      {el.type === 'icon' ? (
        <Section title="Icon">
          <PropRow label="Glyph">
            <Popover
              open={iconOpen}
              onOpenChange={setIconOpen}
              align="right"
              width="w-auto"
              trigger={({ toggle }) => (
                <Button size="sm" disabled={off} onClick={toggle} className="max-w-full font-mono">
                  <span className="truncate">{el.icon}</span>
                </Button>
              )}
            >
              <IconPicker
                onPick={(icon) => {
                  setIconOpen(false);
                  update({ icon });
                }}
              />
            </Popover>
          </PropRow>
          <ColorField label="Icon colour" value={el.color} disabled={off} onCommit={(color) => update({ color })} />
          <NumberField label="Stroke" title="Stroke width" value={el.strokeWidth ?? 2} min={0.25} max={6} disabled={off} onCommit={(strokeWidth) => update({ strokeWidth })} />
        </Section>
      ) : null}

      {el.type === 'image' ? (
        <Section title="Image">
          <PropRow label="Fit">
            <Select aria-label="Image fit" className="h-7.5" value={el.fit ?? 'cover'} disabled={off} onChange={(e) => update({ fit: e.target.value })}>
              <option value="cover">Fill the box (crop)</option>
              <option value="contain">Fit inside</option>
              <option value="fill">Stretch</option>
            </Select>
          </PropRow>
          <PropRow label="Shape">
            <Select aria-label="Image shape" className="h-7.5" value={el.clip ?? 'none'} disabled={off} onChange={(e) => update({ clip: e.target.value })}>
              <option value="none">Rectangle</option>
              <option value="ellipse">Ellipse</option>
            </Select>
          </PropRow>
          <NumberField label="Radius" title="Corner radius" value={el.radius ?? 0} min={0} max={5000} disabled={off} onCommit={(radius) => update({ radius })} />
          <Button size="sm" disabled={off} icon={<ImageIcon className="size-3.5" />} onClick={() => setReplacing(true)}>
            Replace image
          </Button>
          <p className="truncate font-mono text-[11px] text-muted" title={el.src}>
            {el.src.startsWith('data:') ? 'Embedded image data' : el.src}
          </p>
          {replacing ? (
            <ImagePickerDialog
              open
              title="Replace image"
              onClose={() => setReplacing(false)}
              onPick={(asset) => {
                setReplacing(false);
                update({ src: asset.asset_id });
              }}
            />
          ) : null}
        </Section>
      ) : null}

      {el.type === 'pattern' ? (
        <Section title="Pattern">
          <PropRow label="Style">
            <Select aria-label="Pattern style" className="h-7.5" value={el.pattern} disabled={off} onChange={(e) => update({ pattern: e.target.value })}>
              {['dots', 'grid', 'lines', 'diagonal', 'cross', 'waves', 'grain', 'rings', 'checker'].map((p) => (
                <option key={p} value={p}>
                  {humanize(p)}
                </option>
              ))}
            </Select>
          </PropRow>
          <ColorField label="Pattern colour" value={el.color} disabled={off} onCommit={(color) => update({ color })} />
          <div className="grid grid-cols-2 gap-2">
            <NumberField label="Cell" title="Cell size in pixels" value={el.scale ?? 24} min={2} max={2000} disabled={off} onCommit={(scale) => update({ scale })} />
            <NumberField label="Weight" value={el.weight ?? 1} min={0.1} max={100} disabled={off} onCommit={(weight) => update({ weight })} />
          </div>
        </Section>
      ) : null}

      {el.type === 'group' ? (
        <Section title="Group">
          <p className="text-[12.5px] text-muted">
            {el.children.length} {el.children.length === 1 ? 'layer' : 'layers'} inside. Double click on the canvas, or expand the group in the layer list, to edit one of them.
          </p>
        </Section>
      ) : null}
    </>
  );
}
