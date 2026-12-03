'use client';

import { useMemo, useState } from 'react';
import { ChevronRight, Search } from 'lucide-react';
import type { JsonSchema, ToolInfo } from '@/lib/api';
import { useConnection, useMe } from '@/lib/connection';
import { useApiQuery } from '@/lib/hooks';
import { Badge, CopyButton, ErrorNote, Input, LoadingBlock, Page, PageHeader, Segmented, cx } from '@/components/ui';

const KEY_PLACEHOLDER = 'YOUR_ADI_API_KEY';

type ClientId = 'hermes' | 'claude' | 'cursor' | 'stdio' | 'rest';

interface Snippet {
  title: string;
  file?: string;
  language: string;
  code: string;
  note?: string;
}

function buildSnippets(client: ClientId, api: string, key: string, projectId: string | undefined): { intro: string; snippets: Snippet[] } {
  const mcp = `${api}/mcp`;
  const projectEnv = projectId ? `,\n        "ADI_PROJECT": "${projectId}"` : '';
  switch (client) {
    case 'hermes':
      return {
        intro: 'Add the server to your Hermes configuration, then restart Hermes. The design tools appear with the adi prefix.',
        snippets: [
          {
            title: 'Remote server over HTTP',
            file: '~/.hermes/config.yaml',
            language: 'yaml',
            code: `mcp_servers:\n  adi:\n    url: "${mcp}"\n    headers:\n      Authorization: "Bearer ${key}"`,
          },
        ],
      };
    case 'claude':
      return {
        intro: 'Run this once in a terminal. Claude Code stores the server and connects to it in every session.',
        snippets: [
          {
            title: 'Add the server',
            language: 'shell',
            code: `claude mcp add --transport http adi ${mcp} --header "Authorization: Bearer ${key}"`,
            note: 'Check it with: claude mcp list',
          },
        ],
      };
    case 'cursor':
      return {
        intro: 'Cursor, Windsurf, VS Code and most other MCP clients read an mcp.json file with this shape.',
        snippets: [
          {
            title: 'Remote server over HTTP',
            file: '.cursor/mcp.json',
            language: 'json',
            code: JSON.stringify({ mcpServers: { adi: { url: mcp, headers: { Authorization: `Bearer ${key}` } } } }, null, 2),
          },
        ],
      };
    case 'stdio':
      return {
        intro: 'For clients that only speak stdio. The local process forwards every call to this API when ADI_API_URL and ADI_API_KEY are set. Without them it runs the whole engine in-process with its own data folder.',
        snippets: [
          {
            title: 'Local process, proxying to this API (pnpm)',
            file: 'mcp.json',
            language: 'json',
            code: `{\n  "mcpServers": {\n    "adi": {\n      "command": "pnpm",\n      "args": ["--dir", "/path/to/adi", "exec", "tsx", "apps/mcp-server/src/main.ts"],\n      "env": {\n        "ADI_API_URL": "${api}",\n        "ADI_API_KEY": "${key}"${projectEnv}\n      }\n    }\n  }\n}`,
            note: 'Replace /path/to/adi with the folder where the repository is checked out.',
          },
          {
            title: 'The same with npx',
            file: 'mcp.json',
            language: 'json',
            code: `{\n  "mcpServers": {\n    "adi": {\n      "command": "npx",\n      "args": ["tsx", "apps/mcp-server/src/main.ts"],\n      "cwd": "/path/to/adi",\n      "env": {\n        "ADI_API_URL": "${api}",\n        "ADI_API_KEY": "${key}"${projectEnv}\n      }\n    }\n  }\n}`,
          },
        ],
      };
    case 'rest':
    default:
      return {
        intro: 'No MCP support? Every tool is a plain HTTP endpoint: POST the input as JSON and read the result.',
        snippets: [
          {
            title: 'Create a graphic',
            language: 'shell',
            code: `curl -X POST ${api}/v1/tools/create_graphic \\\n  -H "Authorization: Bearer ${key}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"type":"instagram_post","description":"A premium promotional graphic for a technology brand","style":"modern, bold, editorial"}'`,
            note: 'The response contains design_id and previews with signed image URLs.',
          },
          {
            title: 'List the tools and their JSON schemas',
            language: 'shell',
            code: `curl ${api}/v1/tools -H "Authorization: Bearer ${key}"`,
          },
        ],
      };
  }
}

function CodeBlock({ snippet, copyText }: { snippet: Snippet; copyText: string }) {
  return (
    <figure className="overflow-hidden rounded-lg border border-line">
      <figcaption className="flex items-center gap-3 border-b border-line bg-subtle px-3.5 py-2">
        <span className="text-[13px] font-medium">{snippet.title}</span>
        {snippet.file ? <code className="font-mono text-[11.5px] text-muted">{snippet.file}</code> : null}
        <CopyButton text={copyText} className="ml-auto" />
      </figcaption>
      <pre className="thin-scroll overflow-x-auto bg-rail px-4 py-3.5 font-mono text-[12.5px] leading-relaxed text-[#e6e8ee]">
        <code>{snippet.code}</code>
      </pre>
      {snippet.note ? <p className="border-t border-line bg-panel px-3.5 py-2 text-[12.5px] text-muted">{snippet.note}</p> : null}
    </figure>
  );
}

function schemaType(schema: JsonSchema): string {
  if (schema.enum) return schema.enum.map((v) => JSON.stringify(v)).join(' | ');
  if (schema.anyOf) return schema.anyOf.map(schemaType).join(' | ');
  if (schema.type === 'array') return `${schema.items ? schemaType(schema.items) : 'any'}[]`;
  if (Array.isArray(schema.type)) return schema.type.join(' | ');
  return schema.type ?? 'any';
}

function ToolRow({ tool }: { tool: ToolInfo }) {
  const [open, setOpen] = useState(false);
  const [raw, setRaw] = useState(false);
  const props = Object.entries(tool.input_schema.properties ?? {});
  const required = new Set(tool.input_schema.required ?? []);
  return (
    <li className="border-b border-line/70 last:border-0">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="flex w-full items-start gap-2.5 px-4 py-2.5 text-left hover:bg-subtle/70">
        <ChevronRight className={cx('mt-0.5 size-4 shrink-0 text-muted transition-transform', open && 'rotate-90')} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <code className="font-mono text-[13px] font-medium">{tool.name}</code>
            {tool.read_only ? <Badge>Read only</Badge> : null}
            {tool.supports_async ? <Badge tone="accent">Async</Badge> : null}
          </span>
          <span className={cx('mt-0.5 block text-[12.5px] text-muted', !open && 'line-clamp-1')}>{tool.description}</span>
        </span>
        <span className="shrink-0 pt-0.5 text-[12px] text-muted tabular-nums">{props.length} inputs</span>
      </button>
      {open ? (
        <div className="px-4 pb-4 pl-[42px]">
          <div className="mb-2 flex items-center gap-2">
            <Segmented
              label="Schema view"
              size="sm"
              value={raw ? 'raw' : 'table'}
              onChange={(v) => setRaw(v === 'raw')}
              options={[
                { value: 'table', label: 'Inputs' },
                { value: 'raw', label: 'JSON Schema' },
              ]}
            />
            <CopyButton text={() => JSON.stringify(tool.input_schema, null, 2)} label="Copy schema" />
          </div>
          {raw ? (
            <pre className="thin-scroll max-h-96 overflow-auto rounded-md bg-ink/5 p-3 font-mono text-[11.5px] leading-relaxed">{JSON.stringify(tool.input_schema, null, 2)}</pre>
          ) : props.length === 0 ? (
            <p className="text-[12.5px] text-muted">This tool takes no input.</p>
          ) : (
            <table className="w-full text-[12.5px]">
              <tbody>
                {props.map(([name, schema]) => (
                  <tr key={name} className="border-t border-line/70 align-top">
                    <td className="w-[210px] py-1.5 pr-3">
                      <code className="font-mono text-[12px] font-medium">{name}</code>
                      {required.has(name) ? <span className="ml-1.5 text-[11px] font-medium text-danger">required</span> : null}
                    </td>
                    <td className="w-[190px] py-1.5 pr-3 font-mono text-[11.5px] break-words text-ink-2">{schemaType(schema)}</td>
                    <td className="py-1.5 text-muted">{schema.description ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : null}
    </li>
  );
}

const GROUPS: { id: string; label: string; about: string }[] = [
  { id: 'graphic', label: 'Graphic tools', about: 'Posts, posters, logos, banners, slides and illustrations.' },
  { id: 'ui', label: 'UI tools', about: 'Websites, dashboards, mobile apps, components and design systems.' },
  { id: 'general', label: 'General tools', about: 'Inspect, render, export, assets and tasks.' },
];

export default function ConnectAgentPage() {
  const { conn } = useConnection();
  const me = useMe();
  const [client, setClient] = useState<ClientId>('claude');
  const [includeKey, setIncludeKey] = useState(false);
  const [filter, setFilter] = useState('');
  const tools = useApiQuery('tools', (api, signal) => api.get<{ count: number; tools: ToolInfo[] }>('/v1/tools', signal));

  const apiUrl = conn?.baseUrl ?? '';
  const shown = useMemo(() => buildSnippets(client, apiUrl, KEY_PLACEHOLDER, conn?.projectId), [client, apiUrl, conn?.projectId]);
  // The real key is substituted only into the clipboard text, never into the page.
  const copyable = useMemo(
    () => buildSnippets(client, apiUrl, includeKey && conn ? conn.apiKey : KEY_PLACEHOLDER, conn?.projectId),
    [client, apiUrl, includeKey, conn],
  );

  const grouped = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const all = tools.data?.tools ?? [];
    const match = q ? all.filter((t) => t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)) : all;
    const known = new Set(GROUPS.map((g) => g.id));
    return GROUPS.map((g) => ({ ...g, tools: match.filter((t) => (known.has(t.group) ? t.group === g.id : g.id === 'general')) }));
  }, [tools.data, filter]);

  return (
    <Page>
      <PageHeader
        title="Connect an agent"
        description="Give any AI agent the same design tools this studio uses. Pick your client, copy the configuration and the agent can create, edit, inspect and export designs."
      />

      <section className="rounded-xl border border-line bg-panel p-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <Segmented
            label="Agent client"
            value={client}
            onChange={setClient}
            options={[
              { value: 'claude', label: 'Claude Code' },
              { value: 'hermes', label: 'Hermes' },
              { value: 'cursor', label: 'Cursor / mcp.json' },
              { value: 'stdio', label: 'Local stdio' },
              { value: 'rest', label: 'REST' },
            ]}
          />
          <label className="ml-auto flex items-center gap-2 text-[12.5px] text-ink-2">
            <input type="checkbox" checked={includeKey} onChange={(e) => setIncludeKey(e.target.checked)} className="accent-(--color-accent)" />
            Put my current key in copied text
          </label>
        </div>
        <p className="mt-4 max-w-[75ch] text-[13.5px] text-ink-2">{shown.intro}</p>
        <div className="mt-4 space-y-4">
          {shown.snippets.map((snippet, i) => (
            <CodeBlock key={`${client}:${snippet.title}`} snippet={snippet} copyText={copyable.snippets[i]?.code ?? snippet.code} />
          ))}
        </div>
        <p className="mt-4 text-[12.5px] text-muted">
          {includeKey
            ? `Copied text will contain the ${me.key.role} key this browser is connected with (${me.key.name}). The page keeps showing the placeholder.`
            : `Replace ${KEY_PLACEHOLDER} with a key. Create a separate project key for each agent on the API keys page so you can revoke it on its own.`}
          {me.key.role === 'admin' && includeKey ? ' Admin keys are powerful: a project key is the safer choice for agents.' : ''}
        </p>
      </section>

      <section className="mt-9">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-[17px] font-semibold">Tool catalog</h2>
            <p className="text-[13px] text-muted">
              {tools.data ? `${tools.data.count} tools, served live from ${apiUrl}/v1/tools.` : 'Loaded live from the API.'} Call any of them with POST /v1/tools/{'{name}'}.
            </p>
          </div>
          <div className="relative w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input type="search" aria-label="Filter tools" placeholder="Filter tools" value={filter} onChange={(e) => setFilter(e.target.value)} className="pl-8" />
          </div>
        </div>
        {tools.loading ? (
          <LoadingBlock label="Loading tools" />
        ) : tools.error ? (
          <ErrorNote error={tools.error} onRetry={tools.reload} />
        ) : (
          <div className="space-y-6">
            {grouped.map((g) => (
              <div key={g.id}>
                <div className="mb-1.5 flex items-baseline gap-2.5">
                  <h3 className="font-display text-[14.5px] font-semibold">{g.label}</h3>
                  <span className="text-[12.5px] text-muted">
                    {g.tools.length}. {g.about}
                  </span>
                </div>
                {g.tools.length ? (
                  <ul className="overflow-hidden rounded-xl border border-line bg-panel">
                    {g.tools.map((t) => (
                      <ToolRow key={t.name} tool={t} />
                    ))}
                  </ul>
                ) : (
                  <p className="rounded-xl border border-dashed border-line-strong px-4 py-4 text-[13px] text-muted">No tool in this group matches the filter.</p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </Page>
  );
}
