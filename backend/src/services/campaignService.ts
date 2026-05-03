import { ethers } from 'ethers';
import { contract } from '../config/ethers';

export class CampaignService {
  /**
   * Create a new campaign
   * @param title Campaign title
   * @param goalInEth Goal amount in ETH
   * @returns Transaction receipt
   */
  static async createCampaign(title: string, goalInEth: string) {
    const goalInWei = ethers.parseEther(goalInEth.toString());
    const tx = await contract.createCampaign(title, goalInWei);
    return await tx.wait(); // Wait for 1 confirmation
  }

  /**
   * Donate ETH to an existing campaign
   * @param campaignId ID of the campaign
   * @param amountInEth Amount to donate in ETH
   * @returns Transaction receipt
   */
  static async donateToCampaign(campaignId: number, amountInEth: string) {
    const amountInWei = ethers.parseEther(amountInEth.toString());
    const tx = await contract.donate(campaignId, { value: amountInWei });
    return await tx.wait();
  }

  /**
   * Get campaign details
   * @param campaignId ID of the campaign
   * @returns Formatted campaign details object
   */
  static async getCampaign(campaignId: number) {
    const campaign = await contract.getCampaign(campaignId);
    
    return {
      ngo: campaign.ngo,
      title: campaign.title,
      goal: ethers.formatEther(campaign.goal),
      raised: ethers.formatEther(campaign.raised),
      active: campaign.active
    };
  }

  /**
   * Create a withdrawal proposal
   * @param campaignId ID of the campaign
   * @param amountInEth Amount requested in ETH
   * @param proofCID IPFS CID containing proof
   * @returns Transaction receipt
   */
  static async createProposal(campaignId: number, amountInEth: string, proofCID: string) {
    const amountInWei = ethers.parseEther(amountInEth.toString());
    const tx = await contract.createProposal(campaignId, amountInWei, proofCID);
    return await tx.wait();
  }

  /**
   * Get proposal details
   * @param proposalId ID of the proposal
   * @returns Formatted proposal details
   */
  static async getProposal(proposalId: number) {
    const proposal = await contract.getProposal(proposalId);
    return {
      campaignId: Number(proposal.campaignId),
      amount: ethers.formatEther(proposal.amount),
      proofCID: proposal.proofCID,
      yesVotes: Number(proposal.yesVotes),
      noVotes: Number(proposal.noVotes),
      deadline: Number(proposal.deadline),
      executed: proposal.executed
    };
  }

  /**
   * Execute a proposal
   * @param proposalId ID of the proposal
   * @returns Transaction receipt
   */
  static async executeProposal(proposalId: number) {
    const tx = await contract.executeProposal(proposalId);
    return await tx.wait();
  }
}
