'use client';

import { useState } from 'react';
import type { UIBlock } from '@adi/shared';
import type { BlockSpec, Operation } from '@/lib/api';
import { humanize } from '@/lib/format';
import { Button, CommitInput, Select, Textarea, cx, useCommitOnUnmount } from '@/components/ui';
import { PropRow, Section } from '@/components/graphic/properties';

type Primitive = string | number | boolean;
const isPrimitive = (v: unknown): v is Primitive => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';

function label(key: string): string {
  return humanize(key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\./g, ' ').toLowerCase());
}

function PrimitiveField({ path, value, onSet, disabled, name }: { path: string; value: Primitive; onSet: (path: string, value: unknown) => void; disabled?: boolean; name?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  // Only the multi-line text field keeps a draft here; the single-line fields use CommitInput.
  useCommitOnUnmount(typeof value === 'string' && draft !== null && draft !== value ? () => onSet(path, draft) : null);
  const title = label(name ?? path);
  if (typeof value === 'boolean') {
    return (
      <label className="flex items-center gap-2 text-[12.5px]">
        <input type="checkbox" checked={value} disabled={disabled} onChange={(e) => onSet(path, e.target.checked)} className="accent-(--color-accent)" />
        {title}
      </label>
    );
  }
  if (typeof value === 'number') {
    return (
      <label className="block">
        <span className="mb-1 block text-[12px] text-muted">{title}</span>
        <CommitInput
          numeric
          value={String(value)}
          disabled={disabled}
          onCommit={(raw) => {
            const n = Number.parseFloat(raw);
            if (Number.isFinite(n)) onSet(path, n);
          }}
        />
      </label>
    );
  }
  const long = value.length > 48 || value.includes('\n');
  return (
    <label className="block">
      <span className="mb-1 block text-[12px] text-muted">{title}</span>
      {long ? (
        <Textarea
          rows={Math.min(6, Math.max(2, Math.ceil(value.length / 38)))}
          value={draft ?? value}
          disabled={disabled}
          data-prop={path}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            if (draft !== null && draft !== value) onSet(path, draft);
            setDraft(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) (e.target as HTMLTextAreaElement).blur();
          }}
        />
      ) : (
        <CommitInput value={value} disabled={disabled} data-prop={path} onCommit={(next) => onSet(path, next)} />
      )}
    </label>
  );
}

/** JSON editor for arrays and nested objects: validates as you type, applies on demand. */
function JsonField({ name, value, onApply, disabled }: { name: string; value: unknown; onApply: (value: unknown) => void; disabled?: boolean }) {
  const original = JSON.stringify(value, null, 2);
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? original;
  const wantArray = Array.isArray(value);

  let parsed: unknown;
  let problem: string | null = null;
  if (draft !== null) {
    try {
      parsed = JSON.parse(draft);
      if (wantArray && !Array.isArray(parsed)) problem = 'This property is a list, so the JSON must start with [ and end with ].';
      else if (!wantArray && (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed))) problem = 'This property is an object, so the JSON must start with { and end with }.';
    } catch (err) {
      problem = err instanceof Error ? err.message.replace(/^JSON\.parse: /, '') : 'Invalid JSON.';
    }
  }
  const dirty = draft !== null && draft !== original;
  const count = wantArray ? `${(value as unknown[]).length} items` : `${Object.keys(value as object).length} fields`;

  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between">
        <span className="text-[12px] text-muted">{label(name)}</span>
        <span className="text-[11px] text-muted">{count}, JSON</span>
      </div>
      <Textarea
        aria-label={`${label(name)} as JSON`}
        aria-invalid={problem ? true : undefined}
        data-prop={name}
        spellCheck={false}
        rows={Math.min(14, Math.max(4, text.split('\n').length))}
        value={text}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        className={cx('font-mono text-[11.5px] leading-relaxed whitespace-pre', problem && 'border-danger focus:border-danger')}
      />
      {problem ? (
        <p role="alert" className="mt-1 text-[11.5px] text-danger">
          {problem}
        </p>
      ) : null}
      {dirty ? (
        <div className="mt-1.5 flex gap-1.5">
          <Button
            size="sm"
            variant="primary"
            disabled={disabled || problem !== null}
            onClick={() => {
              onApply(parsed);
              setDraft(null);
            }}
          >
            Apply
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
            Reset
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function BlockEditor({ block, spec, onOps, disabled }: { block: UIBlock; spec: BlockSpec | undefined; onOps: (operations: Operation[]) => void; disabled?: boolean }) {
  const setProp = (path: string, value: unknown) => onOps([{ op: 'set_prop', block_id: block.id, path, value }]);
  const entries = Object.entries(block.props).filter(([, v]) => v !== null && v !== undefined);
  // Show plain values first, then small objects, then the JSON editors.
  const rank = (v: unknown) => (isPrimitive(v) ? 0 : Array.isArray(v) ? 2 : 1);
  const order = spec?.props ?? [];
  entries.sort(([ka, a], [kb, b]) => rank(a) - rank(b) || (order.indexOf(ka) + 1 || 99) - (order.indexOf(kb) + 1 || 99));

  return (
    <>
      <Section title={`${spec?.component ?? humanize(block.type)} block`}>
        {spec?.about ? <p className="text-[12px] text-muted">{spec.about}</p> : null}
        {spec?.variants?.length ? (
          <PropRow label="Variant">
            <Select
              aria-label="Block variant"
              className="h-7.5"
              value={block.variant ?? ''}
              disabled={disabled}
              onChange={(e) => onOps([{ op: 'update_block', block_id: block.id, variant: e.target.value }])}
            >
              {!block.variant || !spec.variants.includes(block.variant) ? <option value={block.variant ?? ''}>{block.variant ? humanize(block.variant) : 'Default'}</option> : null}
              {spec.variants.map((v) => (
                <option key={v} value={v}>
                  {humanize(v)}
                </option>
              ))}
            </Select>
          </PropRow>
        ) : null}
        <p className="font-mono text-[10.5px] text-muted">{block.id}</p>
      </Section>

      <Section title="Content">
        {entries.length === 0 ? <p className="text-[12.5px] text-muted">This block has no editable properties.</p> : null}
        <div className="space-y-3">
          {entries.map(([key, value]) => {
            if (isPrimitive(value)) return <PrimitiveField key={key} path={key} value={value} onSet={setProp} disabled={disabled} />;
            if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
              const fields = Object.entries(value as Record<string, unknown>);
              if (fields.length > 0 && fields.length <= 5 && fields.every(([, v]) => isPrimitive(v))) {
                return (
                  <fieldset key={key} className="space-y-2 rounded-md border border-line p-2">
                    <legend className="px-1 text-[12px] font-medium text-ink-2">{label(key)}</legend>
                    {fields.map(([sub, v]) => (
                      <PrimitiveField key={sub} path={`${key}.${sub}`} name={sub} value={v as Primitive} onSet={setProp} disabled={disabled} />
                    ))}
                  </fieldset>
                );
              }
            }
            return <JsonField key={key} name={key} value={value} disabled={disabled} onApply={(next) => onOps([{ op: 'update_block', block_id: block.id, props: { [key]: next } }])} />;
          })}
        </div>
      </Section>

    </>
  );
}
