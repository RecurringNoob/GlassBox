/** Extract a readable message from anything thrown by ethers / MetaMask / our own code. */
export function getErrorMessage(err: unknown, fallback = 'Transaction failed'): string {
  if (typeof err === 'object' && err !== null) {
    const e = err as { reason?: unknown; shortMessage?: unknown; message?: unknown };
    for (const candidate of [e.reason, e.shortMessage, e.message]) {
      if (typeof candidate === 'string' && candidate.length > 0) return candidate;
    }
  }
  return typeof err === 'string' && err.length > 0 ? err : fallback;
}
