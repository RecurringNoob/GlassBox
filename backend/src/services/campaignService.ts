import { ethers } from 'ethers';
import { TtlCache } from '../cache';

/** Whole votes are stored on-chain scaled by 1e9 (CampaignManager.VOTE_SCALE). */
const VOTE_DECIMALS = 9;

/** The subset of ethers.Contract this service needs; lets tests inject a fake. */
export interface ReadableContract {
  campaignCount(): Promise<bigint>;
  getCampaign(id: number): Promise<{ ngo: string; title: string; goal: bigint; raised: bigint; active: boolean }>;
  availableFunds(id: number): Promise<bigint>;
  proposalCount(): Promise<bigint>;
  proposals(id: number): Promise<{
    campaignId: bigint; amount: bigint; proofCID: string; yesVotes: bigint; noVotes: bigint;
    deadline: bigint; executed: boolean; stakeAmount: bigint; challenged: boolean; createdAt: bigint;
  }>;
  votingPeriod(): Promise<bigint>;
  challengeWindow(): Promise<bigint>;
  quorum(): Promise<bigint>;
}

export class NotFoundError extends Error {}

export class CampaignService {
  private cache: TtlCache;

  constructor(private contract: ReadableContract, cacheTtlMs: number) {
    this.cache = new TtlCache(cacheTtlMs);
  }

  async getParameters() {
    return this.cache.get('params', async () => {
      const [votingPeriod, challengeWindow, quorum] = await Promise.all([
        this.contract.votingPeriod(), this.contract.challengeWindow(), this.contract.quorum(),
      ]);
      return {
        votingPeriodSeconds: Number(votingPeriod),
        challengeWindowSeconds: Number(challengeWindow),
        quorumVotes: ethers.formatUnits(quorum, VOTE_DECIMALS),
      };
    });
  }

  async getCampaign(id: number) {
    return this.cache.get(`campaign:${id}`, async () => {
      const count = Number(await this.contract.campaignCount());
      if (id < 1 || id > count) throw new NotFoundError(`Campaign ${id} does not exist`);
      const [c, available] = await Promise.all([this.contract.getCampaign(id), this.contract.availableFunds(id)]);
      return {
        id,
        ngo: c.ngo,
        title: c.title,
        goal: ethers.formatEther(c.goal),
        raised: ethers.formatEther(c.raised),
        availableToRequest: ethers.formatEther(available),
        active: c.active,
      };
    });
  }

  async listCampaigns() {
    return this.cache.get('campaigns', async () => {
      const count = Number(await this.contract.campaignCount());
      const ids = Array.from({ length: count }, (_, i) => i + 1);
      return Promise.all(ids.map(id => this.getCampaign(id)));
    });
  }

  async getProposal(id: number) {
    return this.cache.get(`proposal:${id}`, async () => {
      const count = Number(await this.contract.proposalCount());
      if (id < 0 || id >= count) throw new NotFoundError(`Proposal ${id} does not exist`);
      const p = await this.contract.proposals(id);
      const deadline = Number(p.deadline);
      return {
        id,
        campaignId: Number(p.campaignId),
        amount: ethers.formatEther(p.amount),
        proofCID: p.proofCID,
        yesVotes: ethers.formatUnits(p.yesVotes, VOTE_DECIMALS),
        noVotes: ethers.formatUnits(p.noVotes, VOTE_DECIMALS),
        deadline,
        votingOpen: !p.executed && Date.now() / 1000 < deadline,
        executed: p.executed,
        challenged: p.challenged,
        lockedCollateral: ethers.formatEther(p.stakeAmount),
      };
    });
  }

  async listProposals() {
    return this.cache.get('proposals', async () => {
      const count = Number(await this.contract.proposalCount());
      return Promise.all(Array.from({ length: count }, (_, i) => this.getProposal(i)));
    });
  }
}

/** Build the real ethers-backed contract. Provider only: this server holds no keys and cannot send transactions. */
export function createReadContract(rpcUrl: string, address: string, abi: readonly string[]): ReadableContract {
  const provider = new ethers.JsonRpcProvider(rpcUrl);
  return new ethers.Contract(address, abi, provider) as unknown as ReadableContract;
}
