import crypto from 'node:crypto';
import { type Asset, type Design, type DesignDoc, type Project, type Task, type TaskStatus, type Theme, newId, notFound } from '@adi/shared';
import type { Db } from './db.ts';

const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v ? new Date(String(v)).toISOString() : '');
const json = (v: unknown) => (typeof v === 'string' ? JSON.parse(v) : v);
type Row = Record<string, unknown>;

export interface ApiKey { id: string; projectId: string | null; name: string; prefix: string; role: 'admin' | 'project'; createdAt: string; lastUsedAt?: string; revokedAt?: string }
export interface DesignSystem { id: string; projectId: string; name: string; theme: Theme; source?: string; createdAt: string }
export const hashKey = (key: string) => crypto.createHash('sha256').update(key).digest('hex');

const toDesign = (r: Row): Design => ({ id: r.id as string, projectId: r.project_id as string, name: r.name as string, kind: r.kind as Design['kind'], type: r.type as string, doc: json(r.doc) as DesignDoc, version: Number(r.version), headVersion: Number(r.head_version), createdAt: iso(r.created_at), updatedAt: iso(r.updated_at) });
const toAsset = (r: Row): Asset => ({ id: r.id as string, projectId: r.project_id as string, name: r.name as string, kind: r.kind as Asset['kind'], mime: r.mime as string, size: Number(r.size), width: r.width == null ? undefined : Number(r.width), height: r.height == null ? undefined : Number(r.height), tags: (json(r.tags) as string[]) ?? [], storageKey: r.storage_key as string, source: r.source as Asset['source'], createdAt: iso(r.created_at) });
const toTask = (r: Row): Task => ({ id: r.id as string, projectId: r.project_id as string, tool: r.tool as string, status: r.status as TaskStatus, progress: Number(r.progress), message: (r.message as string) ?? undefined, input: json(r.input) ?? undefined, result: json(r.result) ?? undefined, error: (json(r.error) as Task['error']) ?? undefined, designId: (r.design_id as string) ?? undefined, createdAt: iso(r.created_at), updatedAt: iso(r.updated_at) });
const toKey = (r: Row): ApiKey => ({ id: r.id as string, projectId: (r.project_id as string) ?? null, name: r.name as string, prefix: r.prefix as string, role: r.role as ApiKey['role'], createdAt: iso(r.created_at), lastUsedAt: r.last_used_at ? iso(r.last_used_at) : undefined, revokedAt: r.revoked_at ? iso(r.revoked_at) : undefined });

/** All persistence. Every read and write is scoped by project id: that is the access-control boundary. */
export class Store {
  constructor(readonly db: Db) {}

  // ---- projects
  async createProject(name: string, description?: string, id = newId('prj')): Promise<Project> {
    const [r] = await this.db.query<Row>('insert into projects (id, name, description) values ($1,$2,$3) returning *', [id, name, description ?? null]);
    return { id: r.id as string, name: r.name as string, description: (r.description as string) ?? undefined, createdAt: iso(r.created_at) };
  }
  async listProjects(): Promise<(Project & { designs: number })[]> {
    const rows = await this.db.query<Row>('select p.*, (select count(*) from designs d where d.project_id = p.id and d.deleted_at is null) as designs from projects p order by p.created_at');
    return rows.map((r) => ({ id: r.id as string, name: r.name as string, description: (r.description as string) ?? undefined, createdAt: iso(r.created_at), designs: Number(r.designs) }));
  }
  async getProject(id: string): Promise<Project> {
    const [r] = await this.db.query<Row>('select * from projects where id = $1', [id]);
    if (!r) throw notFound('Project', id);
    return { id: r.id as string, name: r.name as string, description: (r.description as string) ?? undefined, createdAt: iso(r.created_at) };
  }
  async deleteProject(id: string) { await this.db.query('delete from projects where id = $1', [id]); }

  // ---- api keys (only a SHA-256 hash is stored; the secret is shown once at creation)
  async createApiKey(input: { projectId: string | null; name: string; role?: 'admin' | 'project'; secret?: string }): Promise<{ key: string; record: ApiKey }> {
    const key = input.secret ?? `adi_${crypto.randomBytes(24).toString('base64url')}`;
    const [r] = await this.db.query<Row>('insert into api_keys (id, project_id, name, prefix, hash, role) values ($1,$2,$3,$4,$5,$6) returning *', [newId('key'), input.projectId, input.name, key.slice(0, 10), hashKey(key), input.role ?? 'project']);
    return { key, record: toKey(r) };
  }
  async findApiKey(key: string): Promise<ApiKey | null> {
    const [r] = await this.db.query<Row>('select * from api_keys where hash = $1 and revoked_at is null', [hashKey(key)]);
    if (!r) return null;
    void this.db.query('update api_keys set last_used_at = now() where id = $1', [r.id]).catch(() => undefined);
    return toKey(r);
  }
  async listApiKeys(projectId?: string): Promise<ApiKey[]> {
    const rows = projectId ? await this.db.query<Row>('select * from api_keys where project_id = $1 order by created_at desc', [projectId]) : await this.db.query<Row>('select * from api_keys order by created_at desc');
    return rows.map(toKey);
  }
  async revokeApiKey(id: string) { await this.db.query('update api_keys set revoked_at = now() where id = $1', [id]); }
  async countApiKeys(): Promise<number> { const [r] = await this.db.query<Row>('select count(*) as n from api_keys where revoked_at is null'); return Number(r.n); }

  // ---- designs + versions
  async createDesign(input: { projectId: string; name: string; kind: Design['kind']; type: string; doc: DesignDoc; summary?: string }): Promise<Design> {
    const id = newId('dsn');
    const [r] = await this.db.query<Row>('insert into designs (id, project_id, name, kind, type, doc) values ($1,$2,$3,$4,$5,$6::jsonb) returning *', [id, input.projectId, input.name, input.kind, input.type, JSON.stringify(input.doc)]);
    await this.db.query('insert into design_versions (design_id, version, doc, summary) values ($1,1,$2::jsonb,$3)', [id, JSON.stringify(input.doc), input.summary ?? 'Created']);
    return toDesign(r);
  }
  async getDesign(projectId: string, id: string): Promise<Design> {
    const [r] = await this.db.query<Row>('select * from designs where id = $1 and project_id = $2 and deleted_at is null', [id, projectId]);
    if (!r) throw notFound('Design', id, 'Call list_designs to see the designs in this project.');
    return toDesign(r);
  }
  async listDesigns(projectId: string, o: { kind?: string; query?: string; limit?: number; offset?: number } = {}): Promise<Omit<Design, 'doc'>[]> {
    const where = ['project_id = $1', 'deleted_at is null']; const params: unknown[] = [projectId];
    if (o.kind) { params.push(o.kind); where.push(`kind = $${params.length}`); }
    if (o.query) { params.push(`%${o.query.toLowerCase()}%`); where.push(`(lower(name) like $${params.length} or lower(type) like $${params.length})`); }
    params.push(Math.min(200, o.limit ?? 50), o.offset ?? 0);
    const rows = await this.db.query<Row>(`select id, project_id, name, kind, type, version, head_version, created_at, updated_at, '{}'::jsonb as doc from designs where ${where.join(' and ')} order by updated_at desc limit $${params.length - 1} offset $${params.length}`, params);
    return rows.map((r) => { const { doc: _d, ...rest } = toDesign(r); return rest; });
  }
  /** Save a new version. Any redo history beyond the current version is discarded. */
  async saveDesign(d: Design, doc: DesignDoc, summary: string, patch: { name?: string; type?: string } = {}): Promise<Design> {
    const next = d.version + 1;
    await this.db.query('delete from design_versions where design_id = $1 and version > $2', [d.id, d.version]);
    await this.db.query('insert into design_versions (design_id, version, doc, summary) values ($1,$2,$3::jsonb,$4)', [d.id, next, JSON.stringify(doc), summary]);
    const [r] = await this.db.query<Row>('update designs set doc = $1::jsonb, version = $2, head_version = $2, name = $3, type = $4, updated_at = now() where id = $5 returning *', [JSON.stringify(doc), next, patch.name ?? d.name, patch.type ?? d.type, d.id]);
    return toDesign(r);
  }
  async renameDesign(d: Design, name: string): Promise<Design> { const [r] = await this.db.query<Row>('update designs set name = $1, updated_at = now() where id = $2 returning *', [name, d.id]); return toDesign(r); }
  async listVersions(designId: string): Promise<{ version: number; summary: string; createdAt: string }[]> {
    return (await this.db.query<Row>('select version, summary, created_at from design_versions where design_id = $1 order by version desc', [designId])).map((r) => ({ version: Number(r.version), summary: (r.summary as string) ?? '', createdAt: iso(r.created_at) }));
  }
  /** Move the current-version pointer (undo / redo / restore) without creating a new version. */
  async checkoutVersion(d: Design, version: number): Promise<Design> {
    const [v] = await this.db.query<Row>('select doc from design_versions where design_id = $1 and version = $2', [d.id, version]);
    if (!v) throw notFound('Version', String(version), `Design ${d.id} has versions 1..${d.headVersion}.`);
    const [r] = await this.db.query<Row>('update designs set doc = $1::jsonb, version = $2, updated_at = now() where id = $3 returning *', [JSON.stringify(json(v.doc)), version, d.id]);
    return toDesign(r);
  }
  async deleteDesign(projectId: string, id: string) { await this.getDesign(projectId, id); await this.db.query('update designs set deleted_at = now() where id = $1', [id]); }

  // ---- assets
  async createAsset(a: Omit<Asset, 'id' | 'createdAt'> & { id?: string; meta?: unknown }): Promise<Asset> {
    const [r] = await this.db.query<Row>('insert into assets (id, project_id, name, kind, mime, size, width, height, tags, storage_key, source, meta) values ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12::jsonb) returning *',
      [a.id ?? newId('ast'), a.projectId, a.name, a.kind, a.mime, a.size, a.width ?? null, a.height ?? null, JSON.stringify(a.tags ?? []), a.storageKey, a.source, JSON.stringify(a.meta ?? null)]);
    return toAsset(r);
  }
  async getAsset(projectId: string, id: string): Promise<Asset> {
    const [r] = await this.db.query<Row>('select * from assets where id = $1 and project_id = $2', [id, projectId]);
    if (!r) throw notFound('Asset', id, 'Call search_assets to list assets, or import_asset to add one.');
    return toAsset(r);
  }
  async findAssetByKey(key: string): Promise<Asset | null> { const [r] = await this.db.query<Row>('select * from assets where storage_key = $1', [key]); return r ? toAsset(r) : null; }
  async listAssets(projectId: string, o: { query?: string; kinds?: string[]; limit?: number } = {}): Promise<Asset[]> {
    const where = ['project_id = $1']; const params: unknown[] = [projectId];
    if (o.kinds?.length) { where.push(`kind in (${o.kinds.map((k) => { params.push(k); return `$${params.length}`; }).join(',')})`); }
    if (o.query) { params.push(`%${o.query.toLowerCase()}%`); where.push(`(lower(name) like $${params.length} or lower(tags::text) like $${params.length})`); }
    params.push(Math.min(200, o.limit ?? 40));
    return (await this.db.query<Row>(`select * from assets where ${where.join(' and ')} order by created_at desc limit $${params.length}`, params)).map(toAsset);
  }
  async deleteAsset(projectId: string, id: string): Promise<Asset> { const a = await this.getAsset(projectId, id); await this.db.query('delete from assets where id = $1', [id]); return a; }

  // ---- tasks
  async createTask(t: { projectId: string; tool: string; input: unknown; status?: TaskStatus }): Promise<Task> {
    const [r] = await this.db.query<Row>('insert into tasks (id, project_id, tool, status, input) values ($1,$2,$3,$4,$5::jsonb) returning *', [newId('tsk'), t.projectId, t.tool, t.status ?? 'queued', JSON.stringify(t.input ?? null)]);
    return toTask(r);
  }
  async updateTask(id: string, p: Partial<Pick<Task, 'status' | 'progress' | 'message' | 'result' | 'error' | 'designId'>>): Promise<Task> {
    const sets: string[] = ['updated_at = now()']; const params: unknown[] = [];
    const add = (col: string, v: unknown, cast = '') => { params.push(v); sets.push(`${col} = $${params.length}${cast}`); };
    if (p.status !== undefined) add('status', p.status);
    if (p.progress !== undefined) add('progress', p.progress);
    if (p.message !== undefined) add('message', p.message);
    if (p.result !== undefined) add('result', JSON.stringify(p.result), '::jsonb');
    if (p.error !== undefined) add('error', JSON.stringify(p.error), '::jsonb');
    if (p.designId !== undefined) add('design_id', p.designId);
    params.push(id);
    const [r] = await this.db.query<Row>(`update tasks set ${sets.join(', ')} where id = $${params.length} returning *`, params);
    return toTask(r);
  }
  async getTask(projectId: string, id: string): Promise<Task> {
    const [r] = await this.db.query<Row>('select * from tasks where id = $1 and project_id = $2', [id, projectId]);
    if (!r) throw notFound('Task', id);
    return toTask(r);
  }
  async listTasks(projectId: string, limit = 50): Promise<Task[]> {
    return (await this.db.query<Row>("select id, project_id, tool, status, progress, message, null::jsonb as input, null::jsonb as result, error, design_id, created_at, updated_at from tasks where project_id = $1 order by created_at desc limit $2", [projectId, Math.min(200, limit)])).map(toTask);
  }
  /** Tasks left running by a crashed process can never finish: mark them failed on boot. */
  async failOrphanTasks() { await this.db.query(`update tasks set status = 'failed', error = $1::jsonb, updated_at = now() where status in ('queued','running')`, [JSON.stringify({ code: 'internal', message: 'The server restarted before this task finished.', hint: 'Run the tool again.' })]); }

  // ---- design systems
  async createDesignSystem(projectId: string, name: string, theme: Theme, source?: string): Promise<DesignSystem> {
    const [r] = await this.db.query<Row>('insert into design_systems (id, project_id, name, theme, source) values ($1,$2,$3,$4::jsonb,$5) returning *', [newId('dsy'), projectId, name, JSON.stringify(theme), source ?? null]);
    return { id: r.id as string, projectId, name, theme, source, createdAt: iso(r.created_at) };
  }
  async getDesignSystem(projectId: string, id: string): Promise<DesignSystem> {
    const [r] = await this.db.query<Row>('select * from design_systems where id = $1 and project_id = $2', [id, projectId]);
    if (!r) throw notFound('Design system', id, 'Create one with create_design_system.');
    return { id: r.id as string, projectId, name: r.name as string, theme: json(r.theme) as Theme, source: (r.source as string) ?? undefined, createdAt: iso(r.created_at) };
  }
  async listDesignSystems(projectId: string): Promise<DesignSystem[]> {
    return (await this.db.query<Row>('select * from design_systems where project_id = $1 order by created_at desc', [projectId])).map((r) => ({ id: r.id as string, projectId, name: r.name as string, theme: json(r.theme) as Theme, source: (r.source as string) ?? undefined, createdAt: iso(r.created_at) }));
  }

  // ---- settings / usage
  async getSetting<T>(key: string): Promise<T | null> { const [r] = await this.db.query<Row>('select value from settings where key = $1', [key]); return r ? (json(r.value) as T) : null; }
  async setSetting(key: string, value: unknown) { await this.db.query('insert into settings (key, value) values ($1,$2::jsonb) on conflict (key) do update set value = excluded.value, updated_at = now()', [key, JSON.stringify(value)]); }
  async recordUsage(e: { projectId?: string; apiKeyId?: string; tool: string; ok: boolean; durationMs: number }) {
    await this.db.query('insert into usage_events (id, project_id, api_key_id, tool, ok, duration_ms) values ($1,$2,$3,$4,$5,$6)', [newId('use'), e.projectId ?? null, e.apiKeyId ?? null, e.tool, e.ok, Math.round(e.durationMs)]).catch(() => undefined);
  }
  async usageSummary(projectId: string, days = 30) {
    const since = new Date(Date.now() - days * 86400000).toISOString();
    const byTool = await this.db.query<Row>('select tool, count(*) as calls, sum(case when ok then 0 else 1 end) as errors, avg(duration_ms) as avg_ms from usage_events where project_id = $1 and created_at >= $2 group by tool order by calls desc', [projectId, since]);
    const byDay = await this.db.query<Row>("select to_char(created_at, 'YYYY-MM-DD') as day, count(*) as calls from usage_events where project_id = $1 and created_at >= $2 group by 1 order by 1", [projectId, since]);
    const [counts] = await this.db.query<Row>('select (select count(*) from designs where project_id = $1 and deleted_at is null) as designs, (select count(*) from assets where project_id = $1) as assets, (select coalesce(sum(size),0) from assets where project_id = $1) as bytes, (select count(*) from tasks where project_id = $1) as tasks', [projectId]);
    return {
      days, totals: { calls: byTool.reduce((s, r) => s + Number(r.calls), 0), errors: byTool.reduce((s, r) => s + Number(r.errors), 0), designs: Number(counts.designs), assets: Number(counts.assets), storageBytes: Number(counts.bytes), tasks: Number(counts.tasks) },
      byTool: byTool.map((r) => ({ tool: r.tool as string, calls: Number(r.calls), errors: Number(r.errors), avgMs: Math.round(Number(r.avg_ms)) })),
      byDay: byDay.map((r) => ({ day: r.day as string, calls: Number(r.calls) })),
    };
  }
}
