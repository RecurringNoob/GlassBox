import type { ReadableContract } from '../services/campaignService';

export const ONE_ETH = 10n ** 18n;
export const ONE_VOTE = 10n ** 9n;

export function fakeContract(overrides: Partial<ReadableContract> = {}): ReadableContract & { calls: Record<string, number> } {
  const calls: Record<string, number> = {};
  const count = <K extends keyof ReadableContract>(name: K, fn: ReadableContract[K]): ReadableContract[K] =>
    ((...args: unknown[]) => {
      calls[name] = (calls[name] ?? 0) + 1;
      return (fn as (...a: unknown[]) => unknown)(...args);
    }) as ReadableContract[K];

  const base: ReadableContract = {
    campaignCount: async () => 2n,
    getCampaign: async id => ({
      ngo: '0x000000000000000000000000000000000000dEaD',
      title: `Campaign ${id}`,
      goal: 10n * ONE_ETH,
      raised: 4n * ONE_ETH,
      active: true,
    }),
    availableFunds: async () => 3n * ONE_ETH,
    proposalCount: async () => 1n,
    proposals: async () => ({
      campaignId: 1n,
      amount: ONE_ETH,
      proofCID: 'ipfs://proof',
      yesVotes: 3n * ONE_VOTE,
      noVotes: ONE_VOTE / 2n,
      deadline: 4_000_000_000n,
      executed: false,
      stakeAmount: ONE_ETH / 10n,
      challenged: true,
      createdAt: 1n,
    }),
    votingPeriod: async () => 259200n,
    challengeWindow: async () => 86400n,
    quorum: async () => 5n * ONE_VOTE,
  };
  const merged = { ...base, ...overrides } as ReadableContract;
  const wrapped = Object.fromEntries(
    Object.entries(merged).map(([k, v]) => [k, count(k as keyof ReadableContract, v as never)]),
  ) as unknown as ReadableContract;
  return Object.assign(wrapped, { calls });
}
