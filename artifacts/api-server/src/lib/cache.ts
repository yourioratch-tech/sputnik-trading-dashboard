/**
 * Shared cache store — enables atomic refresh across all data domains.
 * Each route imports { sharedCache } and reads/writes its own key.
 */

export interface CacheEntry<T> {
  data: T;
  fetchedAt: number;
}

class SharedCache {
  private store = new Map<string, CacheEntry<any>>();

  get<T>(key: string): CacheEntry<T> | undefined {
    return this.store.get(key);
  }

  set<T>(key: string, data: T): void {
    this.store.set(key, { data, fetchedAt: Date.now() });
  }

  clear(key: string): void {
    this.store.delete(key);
  }

  clearAll(): void {
    this.store.clear();
  }

  isStale(key: string, ttlMs: number): boolean {
    const entry = this.store.get(key);
    if (!entry) return true;
    return Date.now() - entry.fetchedAt > ttlMs;
  }
}

export const sharedCache = new SharedCache();
