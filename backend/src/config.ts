import { ethers } from 'ethers';

export interface Config {
  port: number;
  rpcUrl: string;
  contractAddress: string;
  cacheTtlMs: number;
  corsOrigin: string;
}

/** Parse and validate environment variables once, at startup, so misconfiguration fails fast. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const contractAddress = env.CONTRACT_ADDRESS ?? '';
  if (!ethers.isAddress(contractAddress)) {
    throw new Error('CONTRACT_ADDRESS must be set to a valid address (see backend/.env.example)');
  }
  const port = Number(env.PORT ?? 3001);
  const cacheTtlMs = Number(env.CACHE_TTL_MS ?? 10_000);
  if (!Number.isInteger(port) || port <= 0) throw new Error('PORT must be a positive integer');
  if (!Number.isFinite(cacheTtlMs) || cacheTtlMs < 0) throw new Error('CACHE_TTL_MS must be >= 0');
  return {
    port,
    rpcUrl: env.RPC_URL ?? 'https://ethereum-sepolia-rpc.publicnode.com',
    contractAddress,
    cacheTtlMs,
    // Read-only public data, but still default to no cross-origin access in production.
    corsOrigin: env.CORS_ORIGIN ?? 'http://localhost:5173',
  };
}
