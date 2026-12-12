import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { and, desc, eq } from 'drizzle-orm';
import type { ApiKeyRecord, KeyStore } from '@ai-toolkit/security-auth';
import { db } from './db';
import { gatewayApiKeys } from './db/schema';

/**
 * File-backed key store for development. Keys live in
 * `$GATEWAY_DATA_DIR/keys.json` (gitignored). Production should swap this
 * for a database behind the same `KeyStore` interface.
 */
export class FileKeyStore implements KeyStore {
  private readonly file: string;
  private cache: Map<string, ApiKeyRecord> | undefined;

  constructor(dataDir = process.env.GATEWAY_DATA_DIR ?? './data') {
    this.file = join(dataDir, 'keys.json');
  }

  private load(): Map<string, ApiKeyRecord> {
    if (!this.cache) {
      this.cache = new Map();
      try {
        const raw = readFileSync(this.file, 'utf-8');
        const records = JSON.parse(raw) as ApiKeyRecord[];
        if (Array.isArray(records)) {
          for (const record of records) {
            if (record && typeof record.id === 'string') {
              this.cache.set(record.id, record);
            }
          }
        }
      } catch {
        // missing or corrupt file behaves as an empty store
      }
    }
    return this.cache;
  }

  async save(record: ApiKeyRecord): Promise<void> {
    const records = this.load();
    records.set(record.id, record);
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify([...records.values()], null, 2));
  }

  async findById(id: string): Promise<ApiKeyRecord | undefined> {
    return this.load().get(id);
  }
}

export interface ManagedApiKey {
  id: string;
  label: string;
  createdAt: number;
  expiresAt: number | null;
  budgetCap: number | null;
  revoked: boolean;
}

export class DatabaseKeyStore implements KeyStore {
  async save(
    record: ApiKeyRecord,
    ownerId = record.tenantId,
    label = 'API key',
  ): Promise<void> {
    await db.insert(gatewayApiKeys).values({
      id: record.id,
      ownerId,
      keyHash: record.keyHash,
      salt: record.salt,
      tenantId: record.tenantId,
      label,
      scopes: [...record.scopes],
      budgetCap: record.budgetCap ?? null,
      expiresAt: record.expiresAt ?? null,
      createdAt: record.createdAt,
      revoked: record.revoked ?? false,
    });
  }

  async findById(id: string): Promise<ApiKeyRecord | undefined> {
    const [record] = await db
      .select()
      .from(gatewayApiKeys)
      .where(eq(gatewayApiKeys.id, id))
      .limit(1);

    if (!record) return undefined;
    return {
      id: record.id,
      keyHash: record.keyHash,
      salt: record.salt,
      tenantId: record.tenantId,
      scopes: record.scopes,
      ...(record.budgetCap === null ? {} : { budgetCap: record.budgetCap }),
      ...(record.expiresAt === null ? {} : { expiresAt: record.expiresAt }),
      createdAt: record.createdAt,
      revoked: record.revoked,
    };
  }

  async listForOwner(ownerId: string): Promise<ManagedApiKey[]> {
    return db
      .select({
        id: gatewayApiKeys.id,
        label: gatewayApiKeys.label,
        createdAt: gatewayApiKeys.createdAt,
        expiresAt: gatewayApiKeys.expiresAt,
        budgetCap: gatewayApiKeys.budgetCap,
        revoked: gatewayApiKeys.revoked,
      })
      .from(gatewayApiKeys)
      .where(eq(gatewayApiKeys.ownerId, ownerId))
      .orderBy(desc(gatewayApiKeys.createdAt));
  }

  async revokeForOwner(ownerId: string, id: string): Promise<boolean> {
    const revoked = await db
      .update(gatewayApiKeys)
      .set({ revoked: true })
      .where(
        and(
          eq(gatewayApiKeys.id, id),
          eq(gatewayApiKeys.ownerId, ownerId),
          eq(gatewayApiKeys.revoked, false),
        ),
      )
      .returning({ id: gatewayApiKeys.id });
    return revoked.length > 0;
  }
}

export class GatewayKeyStore extends DatabaseKeyStore {
  private readonly legacyFileStore = new FileKeyStore();

  async findById(id: string): Promise<ApiKeyRecord | undefined> {
    const databaseRecord = await super.findById(id);
    return databaseRecord ?? this.legacyFileStore.findById(id);
  }
}
