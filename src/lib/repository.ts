import type { PoolCareStateData } from '@/types/domain';
import { createSeedData } from '@/data/seed';

export const STORAGE_KEY = 'leo_poolcare_state_v1';
export const CURRENT_SCHEMA_VERSION = 1;

/**
 * Repository contract designed so an authorized REST/GraphQL/SQL backend adapter
 * can replace the LocalStorage adapter later without rewriting UI modules.
 *
 * NOTE: This frontend-only demo does NOT implement production authentication,
 * encryption, or server-side persistence.
 */
export interface PoolCareRepository {
  load(): PoolCareStateData;
  save(data: PoolCareStateData): void;
  reset(): PoolCareStateData;
  exportBackup(data: PoolCareStateData): string;
  validateBackup(rawJson: string): {
    ok: boolean;
    data?: PoolCareStateData;
    errors: string[];
  };
}

function validateSnapshot(parsed: unknown): { ok: boolean; data?: PoolCareStateData; errors: string[] } {
  const errors: string[] = [];
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, errors: ['Backup content is not a valid JSON object.'] };
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.schemaVersion !== CURRENT_SCHEMA_VERSION) {
    errors.push(`Unsupported schema version: expected ${CURRENT_SCHEMA_VERSION}, got ${String(obj.schemaVersion)}.`);
  }

  const requiredArrays = [
    'branches',
    'staff',
    'customers',
    'pools',
    'contracts',
    'visits',
    'readings',
    'equipment',
    'workOrders',
    'supplies',
    'supplyMovements',
    'invoices',
    'payments',
    'commDrafts',
    'auditLogs',
  ];

  for (const key of requiredArrays) {
    if (!Array.isArray(obj[key])) {
      errors.push(`Missing or invalid collection: "${key}".`);
    }
  }

  if (!obj.settings || typeof obj.settings !== 'object') {
    errors.push('Missing or invalid "settings" object.');
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  // Referential integrity checks
  const data = parsed as PoolCareStateData;
  const branchIds = new Set(data.branches.map((b) => b.id));
  const poolIds = new Set(data.pools.map((p) => p.id));
  const contractIds = new Set(data.contracts.map((c) => c.id));
  const supplyIds = new Set(data.supplies.map((s) => s.id));

  for (const p of data.pools) {
    if (!branchIds.has(p.branchId)) {
      errors.push(`Pool ${p.refCode} references missing branch "${p.branchId}".`);
    }
  }
  for (const c of data.contracts) {
    if (!poolIds.has(c.poolId)) {
      errors.push(`Contract ${c.refCode} references missing pool "${c.poolId}".`);
    }
  }
  for (const v of data.visits) {
    if (!contractIds.has(v.contractId)) {
      errors.push(`Visit ${v.refCode} references missing contract "${v.contractId}".`);
    }
  }
  for (const r of data.readings) {
    if (!poolIds.has(r.poolId)) {
      errors.push(`Reading ${r.refCode} references missing pool "${r.poolId}".`);
    }
  }
  for (const m of data.supplyMovements) {
    if (!supplyIds.has(m.supplyItemId)) {
      errors.push(`Movement ${m.refCode} references missing supply SKU "${m.supplyItemId}".`);
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors: errors.slice(0, 12) };
  }

  return { ok: true, data, errors: [] };
}

class LocalStoragePoolCareRepository implements PoolCareRepository {
  load(): PoolCareStateData {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = createSeedData();
        this.save(seed);
        return seed;
      }
      const parsed = JSON.parse(raw);
      const result = validateSnapshot(parsed);
      if (!result.ok || !result.data) {
        console.warn('LEO PoolCare: Stored data failed validation; restoring seed.', result.errors);
        const seed = createSeedData();
        this.save(seed);
        return seed;
      }
      return result.data;
    } catch {
      const seed = createSeedData();
      this.save(seed);
      return seed;
    }
  }

  save(data: PoolCareStateData): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (err) {
      console.error('LEO PoolCare: Failed to persist state to localStorage.', err);
    }
  }

  reset(): PoolCareStateData {
    const seed = createSeedData();
    this.save(seed);
    return seed;
  }

  exportBackup(data: PoolCareStateData): string {
    return JSON.stringify(data, null, 2);
  }

  validateBackup(rawJson: string) {
    try {
      const parsed = JSON.parse(rawJson);
      return validateSnapshot(parsed);
    } catch {
      return { ok: false, errors: ['File is not valid JSON syntax.'] };
    }
  }
}

export const poolCareRepository: PoolCareRepository = new LocalStoragePoolCareRepository();
export { validateSnapshot };
