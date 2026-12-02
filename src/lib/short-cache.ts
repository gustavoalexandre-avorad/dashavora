/** Bounded, isolate-local cache; callers must authorize before looking up a key. */
export function createShortCache<T>(ttlMs: number, maxEntries = 8) {
  const values = new Map<string, { value: T; expires: number }>();
  const pending = new Map<string, Promise<T>>();
  const generations = new Map<string, number>();
  return {
    async get(key: string, load: () => Promise<T>, force = false): Promise<T> {
      const running = pending.get(key);
      if (running) return running;
      const cached = values.get(key);
      if (!force && cached && cached.expires > Date.now()) return cached.value;
      if (pending.size >= maxEntries) throw new Error("Muitas leituras em andamento. Aguarde e tente novamente.");
      const generation = generations.get(key) ?? 0;
      const work = load().then((value) => {
        if ((generations.get(key) ?? 0) !== generation) return value;
        values.delete(key);
        values.set(key, { value, expires: Date.now() + ttlMs });
        if (values.size > maxEntries) { const oldest = values.keys().next().value; if (oldest !== undefined) values.delete(oldest); }
        return value;
      }).finally(() => { pending.delete(key); generations.delete(key); });
      pending.set(key, work);
      return work;
    },
    invalidate(key: string) {
      values.delete(key);
      if (pending.has(key)) generations.set(key, (generations.get(key) ?? 0) + 1);
    },
  };
}