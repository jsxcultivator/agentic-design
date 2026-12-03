'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, Sparkles } from 'lucide-react';
import { ApiError, toApiError, type AsyncAccepted } from '@/lib/api';
import { useApi } from '@/lib/connection';
import { useCapabilities } from '@/lib/hooks';
import { humanize } from '@/lib/format';
import { watchTask, type TaskProgress } from '@/lib/tasks';
import { Button, Dialog, ErrorNote, Field, Input, ProgressBar, Select, Textarea, cx } from './ui';

interface FormValues {
  description: string;
  style: string;
  brand: string;
  headline: string;
  option: string;
}

interface KindDef {
  id: string;
  label: string;
  group: 'graphic' | 'ui';
  tool: string;
  about: string;
  /** Extra select shown for this kind (platform, size, ...). */
  option?: { label: string; param: string; choices: [value: string, label: string][] };
  headline?: { label: string; placeholder: string } | false;
  brandRequired?: boolean;
  build: (v: FormValues) => Record<string, unknown>;
}

const clean = (s: string) => s.trim() || undefined;

function graphicInput(v: FormValues): Record<string, unknown> {
  const content: Record<string, string> = {};
  if (clean(v.headline)) content.headline = v.headline.trim();
  if (clean(v.brand)) content.brand = v.brand.trim();
  return {
    description: v.description.trim(),
    style: clean(v.style),
    content: Object.keys(content).length ? content : undefined,
  };
}

function uiInput(type: string, withHero: boolean) {
  return (v: FormValues): Record<string, unknown> => ({
    type,
    description: v.description.trim(),
    style: clean(v.style),
    brand: clean(v.brand),
    content: withHero && clean(v.headline) ? { hero: { headline: v.headline.trim() } } : undefined,
  });
}

const HEADLINE = { label: 'Headline (optional)', placeholder: 'Exact words for the main line' };

const KINDS: KindDef[] = [
  {
    id: 'social',
    label: 'Social post',
    group: 'graphic',
    tool: 'create_social_media_design',
    about: 'Sized for Instagram, X, LinkedIn and more.',
    option: {
      label: 'Platform',
      param: 'platform',
      choices: [
        ['instagram_post', 'Instagram post 4:5'],
        ['instagram_square', 'Instagram square'],
        ['instagram_story', 'Instagram story 9:16'],
        ['facebook_post', 'Facebook post'],
        ['twitter_post', 'X post 16:9'],
        ['linkedin_post', 'LinkedIn post'],
        ['youtube_thumbnail', 'YouTube thumbnail'],
        ['pinterest_pin', 'Pinterest pin'],
        ['og_image', 'Link preview image'],
      ],
    },
    headline: HEADLINE,
    build: (v) => ({ ...graphicInput(v), platform: v.option }),
  },
  {
    id: 'poster',
    label: 'Poster',
    group: 'graphic',
    tool: 'create_poster',
    about: 'Print proportions with bold type.',
    option: {
      label: 'Size',
      param: 'size',
      choices: [
        ['18x24', '18 x 24 in'],
        ['24x36', '24 x 36 in'],
        ['a4', 'A4'],
        ['a3', 'A3'],
        ['square', 'Square'],
        ['landscape', 'Landscape'],
      ],
    },
    headline: HEADLINE,
    build: (v) => ({ ...graphicInput(v), size: v.option }),
  },
  {
    id: 'logo',
    label: 'Logo',
    group: 'graphic',
    tool: 'create_logo',
    about: 'Lockups and an app icon from a brand name.',
    brandRequired: true,
    option: {
      label: 'Symbol concept',
      param: 'concept',
      choices: [
        ['', 'Let the engine pick'],
        ['monogram', 'Monogram'],
        ['overlap', 'Overlap'],
        ['bars', 'Bars'],
        ['arcs', 'Arcs'],
        ['pinwheel', 'Pinwheel'],
        ['prism', 'Prism'],
        ['orbit', 'Orbit'],
        ['wordmark', 'Wordmark'],
      ],
    },
    headline: { label: 'Tagline (optional)', placeholder: 'A short line under the name' },
    build: (v) => ({
      name: v.brand.trim(),
      tagline: clean(v.headline),
      description: clean(v.description),
      style: clean(v.style),
      concept: clean(v.option),
    }),
  },
  {
    id: 'banner',
    label: 'Banner',
    group: 'graphic',
    tool: 'create_banner',
    about: 'Wide headers for sites, profiles and email.',
    option: {
      label: 'Used as',
      param: 'usage',
      choices: [
        ['twitter_header', 'X header'],
        ['web_hero', 'Website hero'],
        ['linkedin_cover', 'LinkedIn cover'],
        ['youtube_channel', 'YouTube channel art'],
        ['email_header', 'Email header'],
        ['leaderboard', 'Leaderboard ad'],
      ],
    },
    headline: HEADLINE,
    build: (v) => ({ ...graphicInput(v), usage: v.option }),
  },
  {
    id: 'slide',
    label: 'Slide',
    group: 'graphic',
    tool: 'create_presentation_slide',
    about: 'A 16:9 presentation slide.',
    headline: { label: 'Slide title (optional)', placeholder: 'Defaults to your description' },
    build: (v) => ({
      title: clean(v.headline) ?? v.description.trim().slice(0, 200),
      description: v.description.trim(),
      style: clean(v.style),
      brand: clean(v.brand),
    }),
  },
  {
    id: 'graphic',
    label: 'Other graphic',
    group: 'graphic',
    tool: 'create_graphic',
    about: 'Ads, illustrations and any preset size.',
    option: { label: 'Format', param: 'type', choices: [] },
    headline: HEADLINE,
    build: (v) => ({ ...graphicInput(v), type: v.option }),
  },
  { id: 'landing_page', label: 'Landing page', group: 'ui', tool: 'create_ui_design', about: 'One focused page for a product or launch.', headline: HEADLINE, build: uiInput('landing_page', true) },
  { id: 'saas_website', label: 'SaaS website', group: 'ui', tool: 'create_ui_design', about: 'Product site with features and pricing.', headline: HEADLINE, build: uiInput('saas_website', true) },
  { id: 'ecommerce_website', label: 'Online shop', group: 'ui', tool: 'create_ui_design', about: 'Storefront with products and collections.', headline: HEADLINE, build: uiInput('ecommerce_website', true) },
  { id: 'portfolio_website', label: 'Portfolio', group: 'ui', tool: 'create_ui_design', about: 'Work showcase for a person or studio.', headline: HEADLINE, build: uiInput('portfolio_website', true) },
  { id: 'marketing_website', label: 'Marketing site', group: 'ui', tool: 'create_ui_design', about: 'Company home page.', headline: HEADLINE, build: uiInput('marketing_website', true) },
  { id: 'dashboard', label: 'Dashboard', group: 'ui', tool: 'create_ui_design', about: 'App shell with KPIs, charts and tables.', headline: false, build: uiInput('dashboard', false) },
  { id: 'analytics_dashboard', label: 'Analytics dashboard', group: 'ui', tool: 'create_ui_design', about: 'Metrics-first reporting view.', headline: false, build: uiInput('analytics_dashboard', false) },
  {
    id: 'mobile_app',
    label: 'Mobile app',
    group: 'ui',
    tool: 'create_mobile_app_design',
    about: 'Several connected phone screens.',
    option: {
      label: 'Platform',
      param: 'platform',
      choices: [
        ['ios', 'iOS'],
        ['android', 'Android'],
      ],
    },
    headline: false,
    build: (v) => ({ description: v.description.trim(), style: clean(v.style), brand: clean(v.brand), platform: v.option }),
  },
];

const STYLE_IDEAS = ['minimal, editorial', 'bold dark tech', 'playful, vibrant', 'luxury, refined', 'organic, calm', 'swiss, typographic'];

type Phase = { step: 'form' } | { step: 'running'; taskId: string; progress: TaskProgress | null } | { step: 'done'; designId: string };

export function NewDesignDialog({
  open,
  onClose,
  onCreated,
  initialGroup = 'graphic',
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (designId: string) => void;
  initialGroup?: 'graphic' | 'ui';
}) {
  const api = useApi();
  const caps = useCapabilities();
  const [kindId, setKindId] = useState(initialGroup === 'ui' ? 'landing_page' : 'social');
  const [values, setValues] = useState<FormValues>({ description: '', style: '', brand: '', headline: '', option: 'instagram_post' });
  const [phase, setPhase] = useState<Phase>({ step: 'form' });
  const [error, setError] = useState<ApiError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const kinds = useMemo(() => {
    const types = caps.data?.graphics.types;
    return KINDS.map((k) => {
      if (k.id !== 'graphic' || !k.option) return k;
      const choices: [string, string][] = types
        ? Object.entries(types)
            .filter(([id]) => id !== 'logo')
            .map(([id, text]) => [id, text.replace(/^\d+x\d+\s*/, '') || humanize(id)])
        : [
            ['advertisement', 'Display / social ad'],
            ['illustration', 'Illustration'],
            ['og_image', 'Link preview image'],
            ['custom', 'Custom size'],
          ];
      return { ...k, option: { ...k.option, choices } };
    });
  }, [caps.data]);

  const kind = kinds.find((k) => k.id === kindId) ?? kinds[0]!;

  const pickKind = (id: string) => {
    const next = kinds.find((k) => k.id === id);
    if (!next) return;
    setKindId(id);
    setValues((v) => ({ ...v, option: next.option?.choices[0]?.[0] ?? '' }));
    setError(null);
  };

  const set = (patch: Partial<FormValues>) => setValues((v) => ({ ...v, ...patch }));

  const close = () => {
    if (phase.step === 'running') return;
    onClose();
  };

  const descriptionRequired = kind.id !== 'logo';
  const canSubmit = (!descriptionRequired || values.description.trim().length >= 3) && (!kind.brandRequired || values.brand.trim().length > 0);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const raw: Record<string, unknown> = { ...kind.build(values), async: true };
      const input = Object.fromEntries(Object.entries(raw).filter(([, val]) => val !== undefined && val !== ''));
      const accepted = await api.tool<AsyncAccepted & { design_id?: string }>(kind.tool, input);
      if (!accepted.task_id) {
        // The server answered synchronously.
        if (accepted.design_id) {
          setPhase({ step: 'done', designId: accepted.design_id });
          onCreated(accepted.design_id);
          return;
        }
        throw new ApiError('The API did not return a task to follow.', { code: 'bad_response', status: 0 });
      }
      setPhase({ step: 'running', taskId: accepted.task_id, progress: null });
      const final = await watchTask(
        api,
        accepted.task_id,
        (progress) => setPhase((p) => (p.step === 'running' ? { ...p, progress } : p)),
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (final.status === 'succeeded' && final.designId) {
        setPhase({ step: 'done', designId: final.designId });
        onCreated(final.designId);
      } else if (final.status === 'cancelled') {
        setPhase({ step: 'form' });
        setError(new ApiError('The task was cancelled before the design was finished.', { code: 'cancelled', status: 499 }));
      } else {
        setPhase({ step: 'form' });
        setError(
          new ApiError(final.error?.message ?? 'The design could not be created.', {
            code: final.error?.code ?? 'failed',
            hint: final.error?.hint,
            status: 0,
          }),
        );
      }
    } catch (err) {
      setPhase({ step: 'form' });
      setError(toApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const cancelTask = async () => {
    if (phase.step !== 'running') return;
    try {
      await api.post(`/v1/tasks/${phase.taskId}/cancel`);
    } catch (err) {
      setError(toApiError(err));
    }
  };

  const running = phase.step === 'running';
  const progress = running ? phase.progress : null;

  return (
    <Dialog
      open={open}
      onClose={close}
      title="New design"
      description="Describe what you need. The engine picks palette, type and layout, and you can edit everything afterwards."
      width="max-w-[760px]"
      dismissable={!running}
    >
      {phase.step === 'form' ? (
        <form onSubmit={submit} className="grid gap-5 md:grid-cols-[250px_1fr]">
          <div className="space-y-3" role="radiogroup" aria-label="Kind of design">
            {(['graphic', 'ui'] as const).map((group) => (
              <div key={group}>
                <p className="mb-1 text-[12.5px] font-medium text-muted">{group === 'graphic' ? 'Graphics' : 'Interfaces'}</p>
                <div className="grid grid-cols-2 gap-1">
                  {kinds
                    .filter((k) => k.group === group)
                    .map((k) => (
                      <button
                        key={k.id}
                        type="button"
                        role="radio"
                        aria-checked={k.id === kind.id}
                        title={k.about}
                        onClick={() => pickKind(k.id)}
                        className={cx(
                          'rounded-md border px-2 py-1.5 text-left text-[12.5px] font-medium transition-colors',
                          k.id === kind.id ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-panel text-ink-2 hover:border-line-strong hover:bg-subtle',
                        )}
                      >
                        {k.label}
                      </button>
                    ))}
                </div>
              </div>
            ))}
            <p className="text-[12.5px] text-muted">{kind.about}</p>
          </div>

          <div className="space-y-3.5">
            <Field label={descriptionRequired ? 'Description' : 'Description (optional)'} hint="Mention the brand, the purpose and who it is for.">
              <Textarea
                rows={3}
                value={values.description}
                onChange={(e) => set({ description: e.target.value })}
                placeholder={kind.group === 'ui' ? 'A landing page for a specialty coffee subscription aimed at home baristas' : 'Launch announcement for a new analytics feature, aimed at data teams'}
                maxLength={2000}
                required={descriptionRequired}
                data-autofocus
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label={kind.brandRequired ? 'Brand name' : 'Brand name (optional)'}>
                <Input value={values.brand} onChange={(e) => set({ brand: e.target.value })} placeholder="Northwind" maxLength={kind.brandRequired ? 40 : 60} required={kind.brandRequired} />
              </Field>
              {kind.option ? (
                <Field label={kind.option.label}>
                  <Select value={values.option} onChange={(e) => set({ option: e.target.value })}>
                    {kind.option.choices.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </Select>
                </Field>
              ) : null}
            </div>
            {kind.headline ? (
              <Field label={kind.headline.label}>
                <Input value={values.headline} onChange={(e) => set({ headline: e.target.value })} placeholder={kind.headline.placeholder} maxLength={kind.id === 'logo' ? 80 : 200} />
              </Field>
            ) : null}
            <Field label="Style (optional)">
              <Input value={values.style} onChange={(e) => set({ style: e.target.value })} placeholder="A few words: minimal, editorial, sophisticated" maxLength={200} />
              <span className="mt-1.5 flex flex-wrap gap-1">
                {STYLE_IDEAS.map((idea) => (
                  <button
                    key={idea}
                    type="button"
                    onClick={() => set({ style: idea })}
                    className="rounded-full border border-line px-2 py-0.5 text-[12px] text-ink-2 hover:border-line-strong hover:bg-subtle"
                  >
                    {idea}
                  </button>
                ))}
              </span>
            </Field>
            <ErrorNote error={error} />
            <div className="flex items-center justify-end gap-2 pt-1">
              <Button onClick={close}>Cancel</Button>
              <Button type="submit" variant="primary" busy={submitting} disabled={!canSubmit} icon={<Sparkles className="size-4" />}>
                Create {kind.label.toLowerCase()}
              </Button>
            </div>
          </div>
        </form>
      ) : (
        <div className="px-2 py-8">
          <div className="mx-auto max-w-sm text-center">
            {phase.step === 'done' ? (
              <>
                <CheckCircle2 className="mx-auto size-8 text-ok" aria-hidden />
                <p className="mt-3 font-display text-[17px] font-semibold">Design ready</p>
                <p className="mt-1 text-[13px] text-muted">Opening it in the editor.</p>
              </>
            ) : (
              <>
                <p className="font-display text-[17px] font-semibold">Creating your {kind.label.toLowerCase()}</p>
                <p className="mt-1 h-5 text-[13px] text-muted" aria-live="polite">
                  {progress?.message ?? (progress?.status === 'queued' || !progress ? 'Waiting in the queue' : 'Working')}
                </p>
                <div className="mt-5">
                  <ProgressBar value={progress?.progress ?? 0} indeterminate={!progress || progress.progress <= 0} />
                </div>
                <p className="mt-2 text-[12px] text-muted tabular-nums">
                  {progress && progress.progress > 0 ? `${Math.round(progress.progress * 100)}% done` : 'Starting'}, task {phase.taskId}
                </p>
                <ErrorNote error={error} compact className="mt-4 text-left" />
                <Button size="sm" variant="ghost" className="mt-5" onClick={cancelTask}>
                  Cancel task
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}
