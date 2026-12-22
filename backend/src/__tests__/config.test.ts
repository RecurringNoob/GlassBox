import { describe, expect, it } from 'vitest';
import { loadConfig } from '../config';

const ADDR = '0x000000000000000000000000000000000000dEaD';

describe('loadConfig', () => {
  it('applies defaults', () => {
    const c = loadConfig({ CONTRACT_ADDRESS: ADDR });
    expect(c.port).toBe(3001);
    expect(c.cacheTtlMs).toBe(10_000);
    expect(c.corsOrigin).toBe('http://localhost:5173');
  });

  it('fails fast on a missing or malformed contract address', () => {
    expect(() => loadConfig({})).toThrow(/CONTRACT_ADDRESS/);
    expect(() => loadConfig({ CONTRACT_ADDRESS: '0x123' })).toThrow(/CONTRACT_ADDRESS/);
  });

  it('rejects bad numeric settings', () => {
    expect(() => loadConfig({ CONTRACT_ADDRESS: ADDR, PORT: 'abc' })).toThrow(/PORT/);
    expect(() => loadConfig({ CONTRACT_ADDRESS: ADDR, CACHE_TTL_MS: '-1' })).toThrow(/CACHE_TTL_MS/);
  });

  it('does not read or require a private key', () => {
    expect(() => loadConfig({ CONTRACT_ADDRESS: ADDR, PRIVATE_KEY: '0xabc' })).not.toThrow();
    expect(Object.keys(loadConfig({ CONTRACT_ADDRESS: ADDR }))).not.toContain('privateKey');
  });
});
