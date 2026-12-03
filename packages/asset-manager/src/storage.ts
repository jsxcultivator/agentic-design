import fs from 'node:fs/promises';
import path from 'node:path';
import { AdiError } from '@adi/shared';

export interface StorageDriver {
  readonly kind: 'local' | 's3';
  put(key: string, data: Buffer, mime: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  /** Absolute filesystem path when the driver is local (handy for agents on the same machine). */
  localPath?(key: string): string;
}

const safeKey = (key: string) => {
  const k = key.replace(/\\/g, '/');
  if (k.includes('..') || k.startsWith('/') || !/^[A-Za-z0-9._/-]+$/.test(k)) throw new AdiError('invalid_input', `Invalid storage key "${key}".`);
  return k;
};

export class LocalStorage implements StorageDriver {
  readonly kind = 'local' as const;
  constructor(private readonly root: string) {}
  localPath(key: string) { return path.join(this.root, safeKey(key)); }
  async put(key: string, data: Buffer, _mime?: string) { const p = this.localPath(key); await fs.mkdir(path.dirname(p), { recursive: true }); await fs.writeFile(p, data); }
  async get(key: string) {
    try { return await fs.readFile(this.localPath(key)); }
    catch { throw new AdiError('not_found', `Stored file "${key}" was not found.`); }
  }
  async delete(key: string) { await fs.rm(this.localPath(key), { force: true }); }
  async exists(key: string) { try { await fs.access(this.localPath(key)); return true; } catch { return false; } }
}

export interface S3Config { bucket: string; region?: string; endpoint?: string; accessKeyId?: string; secretAccessKey?: string; forcePathStyle?: boolean; prefix?: string }
/** Any S3-compatible object store (AWS S3, Cloudflare R2, MinIO, Backblaze B2, ...). */
export class S3Storage implements StorageDriver {
  readonly kind = 's3' as const;
  private client: import('@aws-sdk/client-s3').S3Client | null = null;
  constructor(private readonly cfg: S3Config) {}
  private key(k: string) { return `${this.cfg.prefix ? `${this.cfg.prefix.replace(/\/$/, '')}/` : ''}${safeKey(k)}`; }
  private async s3() {
    const sdk = await import('@aws-sdk/client-s3');
    this.client ??= new sdk.S3Client({
      region: this.cfg.region ?? 'us-east-1', endpoint: this.cfg.endpoint, forcePathStyle: this.cfg.forcePathStyle ?? !!this.cfg.endpoint,
      ...(this.cfg.accessKeyId && this.cfg.secretAccessKey ? { credentials: { accessKeyId: this.cfg.accessKeyId, secretAccessKey: this.cfg.secretAccessKey } } : {}),
    });
    return { sdk, client: this.client };
  }
  async put(key: string, data: Buffer, mime: string) { const { sdk, client } = await this.s3(); await client.send(new sdk.PutObjectCommand({ Bucket: this.cfg.bucket, Key: this.key(key), Body: data, ContentType: mime })); }
  async get(key: string) {
    const { sdk, client } = await this.s3();
    try {
      const r = await client.send(new sdk.GetObjectCommand({ Bucket: this.cfg.bucket, Key: this.key(key) }));
      return Buffer.from(await r.Body!.transformToByteArray());
    } catch (e) { throw new AdiError('not_found', `Stored object "${key}" could not be read: ${(e as Error).name}`); }
  }
  async delete(key: string) { const { sdk, client } = await this.s3(); await client.send(new sdk.DeleteObjectCommand({ Bucket: this.cfg.bucket, Key: this.key(key) })); }
  async exists(key: string) { const { sdk, client } = await this.s3(); try { await client.send(new sdk.HeadObjectCommand({ Bucket: this.cfg.bucket, Key: this.key(key) })); return true; } catch { return false; } }
}

export function createStorage(env: NodeJS.ProcessEnv = process.env, dataDir = '.adi-data'): StorageDriver {
  if (env.S3_BUCKET) return new S3Storage({ bucket: env.S3_BUCKET, region: env.S3_REGION, endpoint: env.S3_ENDPOINT, accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY, forcePathStyle: env.S3_FORCE_PATH_STYLE ? env.S3_FORCE_PATH_STYLE === 'true' : undefined, prefix: env.S3_PREFIX });
  return new LocalStorage(path.resolve(env.ADI_STORAGE_DIR ?? path.join(dataDir, 'storage')));
}
