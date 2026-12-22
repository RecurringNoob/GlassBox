/** Read-only slice of the CampaignManager ABI. Verified against the compiled contract in CI (check-abi). */
export const campaignManagerReadABI = [
  "function campaignCount() external view returns (uint256)",
  "function getCampaign(uint256 _campaignId) external view returns (address ngo, string title, uint256 goal, uint256 raised, bool active)",
  "function availableFunds(uint256 _campaignId) external view returns (uint256)",
  "function proposalCount() external view returns (uint256)",
  "function getProposal(uint256 _proposalId) external view returns (uint256 campaignId, uint256 amount, string proofCID, uint256 yesVotes, uint256 noVotes, uint256 deadline, bool executed)",
  "function proposals(uint256) external view returns (uint256 campaignId, uint256 amount, string proofCID, uint256 yesVotes, uint256 noVotes, uint256 deadline, bool executed, uint256 stakeAmount, bool challenged, uint256 createdAt)",
  "function votingPeriod() external view returns (uint256)",
  "function challengeWindow() external view returns (uint256)",
  "function quorum() external view returns (uint256)",
];
