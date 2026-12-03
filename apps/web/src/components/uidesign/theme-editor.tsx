'use client';

import type { Theme } from '@adi/shared';
import type { Capabilities, Operation } from '@/lib/api';
import { ColorField, NumberField, Segmented, Select } from '@/components/ui';
import { PropRow, Section } from '@/components/graphic/properties';

const COLOURS: { key: 'brand' | 'accent' | 'bg' | 'ink' | 'surface' | 'muted' | 'line'; label: string; about: string }[] = [
  { key: 'brand', label: 'Brand', about: 'Buttons, links and highlights' },
  { key: 'accent', label: 'Accent', about: 'Secondary highlight' },
  { key: 'bg', label: 'Background', about: 'Page background' },
  { key: 'ink', label: 'Ink', about: 'Main text' },
  { key: 'surface', label: 'Surface', about: 'Cards and raised areas' },
  { key: 'muted', label: 'Muted', about: 'Secondary text' },
  { key: 'line', label: 'Line', about: 'Borders and dividers' },
];

/** Every control applies an update_theme operation, which re-skins all screens at once. */
export function ThemeEditor({ theme, caps, onOps, disabled }: { theme: Theme; caps: Capabilities | undefined; onOps: (operations: Operation[]) => void; disabled?: boolean }) {
  const apply = (patch: Record<string, unknown>) => onOps([{ op: 'update_theme', theme: patch }]);
  const fonts = caps?.fonts ?? [];
  const withCurrent = (current: string) => (fonts.some((f) => f.family === current) ? fonts : [{ family: current, category: 'current', weights: [] }, ...fonts]);

  return (
    <>
      <Section title="Mode">
        <div className="flex items-center justify-between">
          <Segmented
            label="Colour scheme"
            size="sm"
            value={theme.dark ? 'dark' : 'light'}
            onChange={(v) => !disabled && apply({ dark: v === 'dark' })}
            options={[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
          <span className="text-[11.5px] text-muted">Theme: {theme.name}</span>
        </div>
        {caps?.themes.length ? (
          <PropRow label="Preset">
            <Select
              aria-label="Theme preset"
              className="h-7.5"
              value=""
              disabled={disabled}
              onChange={(e) => {
                if (e.target.value) apply({ theme: e.target.value });
              }}
            >
              <option value="">Apply a built-in theme</option>
              {caps.themes.map((t) => (
                <option key={t.name} value={t.name}>
                  {t.name} ({t.dark ? 'dark' : 'light'}, {t.fonts})
                </option>
              ))}
            </Select>
          </PropRow>
        ) : null}
      </Section>

      <Section title="Colours">
        <div className="space-y-2.5">
          {COLOURS.map((c) => (
            <div key={c.key}>
              <div className="mb-1 flex items-baseline justify-between">
                <span className="text-[12px] font-medium text-ink-2">{c.label}</span>
                <span className="text-[11px] text-muted">{c.about}</span>
              </div>
              <ColorField label={`${c.label} colour`} value={theme.colors[c.key]} disabled={disabled} onCommit={(hex) => apply({ colors: { [c.key]: hex } })} />
            </div>
          ))}
        </div>
      </Section>

      <Section title="Typography">
        <PropRow label="Display">
          <Select aria-label="Display font" className="h-7.5" value={theme.fonts.display} disabled={disabled} onChange={(e) => apply({ fonts: { display: e.target.value } })}>
            {withCurrent(theme.fonts.display).map((f) => (
              <option key={f.family} value={f.family}>
                {f.family}
              </option>
            ))}
          </Select>
        </PropRow>
        <PropRow label="Body">
          <Select aria-label="Body font" className="h-7.5" value={theme.fonts.body} disabled={disabled} onChange={(e) => apply({ fonts: { body: e.target.value } })}>
            {withCurrent(theme.fonts.body).map((f) => (
              <option key={f.family} value={f.family}>
                {f.family}
              </option>
            ))}
          </Select>
        </PropRow>
      </Section>

      <Section title="Shape">
        <NumberField label="Radius" title="Base corner radius in pixels" value={theme.radius} min={0} max={48} disabled={disabled} onCommit={(radius) => apply({ radius })} />
        <div className="flex gap-1">
          {[0, 4, 8, 14, 24].map((r) => (
            <button
              key={r}
              type="button"
              disabled={disabled}
              onClick={() => apply({ radius: r })}
              aria-label={`Radius ${r}`}
              className={`flex h-8 flex-1 items-center justify-center border text-[11.5px] tabular-nums ${theme.radius === r ? 'border-accent bg-accent-soft text-accent' : 'border-line text-ink-2 hover:bg-subtle'}`}
              style={{ borderRadius: Math.min(r, 14) }}
            >
              {r}
            </button>
          ))}
        </div>
      </Section>
    </>
  );
}
