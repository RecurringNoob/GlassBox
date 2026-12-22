export const CONTRACT_ADDRESS: string = import.meta.env.VITE_CONTRACT_ADDRESS || "";

if (!CONTRACT_ADDRESS) {
  console.warn("VITE_CONTRACT_ADDRESS is not set. Copy frontend/.env.example to frontend/.env and fill it in.");
}

/** Raw vote units per whole vote. 1 ETH donated = 1 vote = 1e9 raw (see CampaignManager.VOTE_SCALE). */
export const VOTE_DECIMALS = 9;

export const campaignManagerABI = [
  // campaigns
  "function createCampaign(string _title, uint256 _goal) external",
  "function closeCampaign(uint256 _campaignId) external",
  "function donate(uint256 _campaignId) external payable",
  "function getCampaign(uint256 _campaignId) external view returns (address ngo, string title, uint256 goal, uint256 raised, bool active)",
  "function getDonation(uint256 _campaignId, address _user) external view returns (uint256)",
  "function campaignCount() external view returns (uint256)",
  "function availableFunds(uint256 _campaignId) external view returns (uint256)",
  // staking and payouts
  "function depositStake() external payable",
  "function withdrawStake(uint256 _amount) external",
  "function withdrawPending() external",
  "function stakes(address) external view returns (uint256)",
  "function pendingWithdrawals(address) external view returns (uint256)",
  // proposals
  "function createProposal(uint256 _campaignId, uint256 _amount, string _proofCID) external",
  "function proposalCount() external view returns (uint256)",
  "function getProposal(uint256 _proposalId) external view returns (uint256 campaignId, uint256 amount, string proofCID, uint256 yesVotes, uint256 noVotes, uint256 deadline, bool executed)",
  "function proposals(uint256) external view returns (uint256 campaignId, uint256 amount, string proofCID, uint256 yesVotes, uint256 noVotes, uint256 deadline, bool executed, uint256 stakeAmount, bool challenged, uint256 createdAt)",
  // governance
  "function vote(uint256 _proposalId, bool _support) external",
  "function votingPowerOf(uint256 _donation) external pure returns (uint256)",
  "function challengeProposal(uint256 _proposalId) external payable",
  "function executeProposal(uint256 _proposalId) external",
  "function votingPeriod() external view returns (uint256)",
  "function challengeWindow() external view returns (uint256)",
  "function quorum() external view returns (uint256)",
  // events
  "event CampaignCreated(uint256 indexed campaignId, address indexed ngo, string title, uint256 goal)",
  "event DonationReceived(uint256 indexed campaignId, address indexed donor, uint256 amount)",
];
