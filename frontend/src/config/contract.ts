export const CONTRACT_ADDRESS = import.meta.env.VITE_CONTRACT_ADDRESS || "";

export const campaignManagerABI = [
  "function createCampaign(string _title, uint256 _goal) external",
  "function donate(uint256 _campaignId) external payable",
  "function getCampaign(uint256 _campaignId) external view returns (address ngo, string title, uint256 goal, uint256 raised, bool active)",
  "function getDonation(uint256 _campaignId, address _user) external view returns (uint256)",
  "function campaignCount() external view returns (uint256)",
  "function createProposal(uint256 _campaignId, uint256 _amount, string memory _proofCID) external",
  "function getProposal(uint256 _proposalId) external view returns (uint256 campaignId, uint256 amount, string memory proofCID, uint256 yesVotes, uint256 noVotes, uint256 deadline, bool executed)",
  "function executeProposal(uint256 _proposalId) external",
  "function depositStake() external payable",
  "function challengeProposal(uint256 _proposalId) external payable",
  "function vote(uint256 _proposalId, bool _support) external",
  "function proposals(uint256) external view returns (uint256 campaignId, uint256 amount, string proofCID, uint256 yesVotes, uint256 noVotes, uint256 deadline, bool executed, uint256 stakeAmount, bool challenged)",
  "event CampaignCreated(uint256 indexed campaignId, address indexed ngo, string title, uint256 goal)",
  "event DonationReceived(uint256 indexed campaignId, address indexed donor, uint256 amount)"
];
