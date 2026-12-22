import { describe, expect, it, vi } from 'vitest';
import { TtlCache } from '../cache';

describe('TtlCache', () => {
  it('serves a value from cache within the TTL, then reloads after it expires', async () => {
    let t = 0;
    const cache = new TtlCache(1000, () => t);
    const load = vi.fn(async () => 'v');
    await cache.get('k', load);
    await cache.get('k', load);
    expect(load).toHaveBeenCalledTimes(1);
    t = 1001;
    await cache.get('k', load);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('de-duplicates concurrent loads of the same key', async () => {
    const cache = new TtlCache(1000);
    const load = vi.fn(async () => 'v');
    await Promise.all([cache.get('k', load), cache.get('k', load), cache.get('k', load)]);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('never caches failures', async () => {
    const cache = new TtlCache(1000);
    const load = vi.fn().mockRejectedValueOnce(new Error('rpc down')).mockResolvedValueOnce('ok');
    await expect(cache.get('k', load)).rejects.toThrow('rpc down');
    await expect(cache.get('k', load)).resolves.toBe('ok');
  });

  it('keeps different keys separate', async () => {
    const cache = new TtlCache(1000);
    expect(await cache.get('a', async () => 1)).toBe(1);
    expect(await cache.get('b', async () => 2)).toBe(2);
  });
});
