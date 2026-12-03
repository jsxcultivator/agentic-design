'use client';

import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Circle,
  Eye,
  EyeOff,
  Folder,
  Grid2x2,
  Image as ImageIcon,
  Lock,
  Minus,
  Smile,
  Spline,
  Square,
  Trash2,
  Type,
} from 'lucide-react';
import type { DesignElement } from '@adi/shared';
import type { Operation } from '@/lib/api';
import { IconButton, cx } from '@/components/ui';
import { elementLabel } from './model';

const TYPE_ICON: Record<DesignElement['type'], typeof Square> = {
  text: Type,
  rect: Square,
  ellipse: Circle,
  line: Minus,
  path: Spline,
  image: ImageIcon,
  icon: Smile,
  pattern: Grid2x2,
  group: Folder,
};

interface LayersProps {
  elements: DesignElement[];
  selectedId: string | null;
  /** Ids of the groups that contain the selection; these are always expanded. */
  selectedPath: string[];
  onSelect: (id: string) => void;
  onOps: (operations: Operation[]) => void;
  disabled?: boolean;
}

function LayerRow({
  element,
  depth,
  index,
  count,
  props,
  expanded,
  toggle,
}: {
  element: DesignElement;
  depth: number;
  /** Position in z-order within its parent (0 = bottom). */
  index: number;
  count: number;
  props: LayersProps;
  expanded: Set<string>;
  toggle: (id: string) => void;
}) {
  const { selectedId, onSelect, onOps } = props;
  const Icon = TYPE_ICON[element.type] ?? Square;
  const selected = element.id === selectedId;
  const hidden = element.visible === false;
  const isGroup = element.type === 'group';
  const open = isGroup && (expanded.has(element.id) || props.selectedPath.includes(element.id));
  const label = elementLabel(element);

  return (
    <li>
      <div
        className={cx(
          'group/row flex h-8 items-center gap-1 pr-1.5 text-[12.5px]',
          selected ? 'bg-accent-soft text-accent' : 'text-ink hover:bg-ink/5',
          hidden && !selected && 'text-muted',
        )}
        style={{ paddingLeft: 6 + depth * 14 }}
      >
        {isGroup ? (
          <button
            type="button"
            aria-label={open ? `Collapse ${label}` : `Expand ${label}`}
            aria-expanded={open}
            onClick={() => toggle(element.id)}
            className="flex size-5 shrink-0 items-center justify-center rounded text-muted hover:bg-ink/8"
          >
            {open ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
          </button>
        ) : (
          <span className="size-5 shrink-0" />
        )}
        <button type="button" onClick={() => onSelect(element.id)} aria-pressed={selected} className="flex h-full min-w-0 flex-1 items-center gap-1.5 text-left" title={label}>
          <Icon className={cx('size-3.5 shrink-0', selected ? 'text-accent' : 'text-muted')} aria-hidden />
          <span className={cx('truncate', hidden && 'line-through decoration-muted/60')}>{label}</span>
          {element.locked ? <Lock className="size-3 shrink-0 text-muted" aria-label="Locked" /> : null}
        </button>
        <div className={cx('flex shrink-0 items-center', selected ? 'flex' : 'hidden group-focus-within/row:flex group-hover/row:flex')}>
          <IconButton size="sm" label="Bring forward" disabled={props.disabled || index >= count - 1} onClick={() => onOps([{ op: 'reorder_element', id: element.id, to: 'forward' }])}>
            <ArrowUp className="size-3.5" />
          </IconButton>
          <IconButton size="sm" label="Send backward" disabled={props.disabled || index <= 0} onClick={() => onOps([{ op: 'reorder_element', id: element.id, to: 'backward' }])}>
            <ArrowDown className="size-3.5" />
          </IconButton>
          <IconButton size="sm" label={`Delete ${label}`} disabled={props.disabled} onClick={() => onOps([{ op: 'remove_element', id: element.id }])} className="hover:text-danger">
            <Trash2 className="size-3.5" />
          </IconButton>
        </div>
        <IconButton
          size="sm"
          label={hidden ? `Show ${label}` : `Hide ${label}`}
          disabled={props.disabled}
          onClick={() => onOps([{ op: 'update_element', id: element.id, props: { visible: hidden } }])}
          className={cx(!hidden && !selected && 'opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100')}
        >
          {hidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
        </IconButton>
      </div>
      {isGroup && open ? (
        <ul>
          {[...element.children].reverse().map((child, i, arr) => (
            <LayerRow key={child.id} element={child} depth={depth + 1} index={arr.length - 1 - i} count={arr.length} props={props} expanded={expanded} toggle={toggle} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/** Z-order list, top-most element first (the way it stacks on the canvas). */
export function LayersPanel(props: LayersProps) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const { elements } = props;
  if (!elements.length) {
    return <p className="px-3 py-6 text-center text-[12.5px] text-muted">This artboard is empty. Add text, a shape or an image from the toolbar.</p>;
  }
  return (
    <ul className="py-1">
      {[...elements].reverse().map((el, i, arr) => (
        <LayerRow key={el.id} element={el} depth={0} index={arr.length - 1 - i} count={arr.length} props={props} expanded={expanded} toggle={toggle} />
      ))}
    </ul>
  );
}
