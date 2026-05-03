export const CONTRACT_ADDRESS = "0xD7A85fbEe21aEa056D45242efA5e096fAe49B143";

export const campaignManagerABI = [
  "function createCampaign(string _title, uint256 _goal) external",
  "function donate(uint256 _campaignId) external payable",
  "function getCampaign(uint256 _campaignId) external view returns (address ngo, string title, uint256 goal, uint256 raised, bool active)",
  "function getDonation(uint256 _campaignId, address _user) external view returns (uint256)",
  "function campaignCount() external view returns (uint256)",
  "event CampaignCreated(uint256 indexed campaignId, address indexed ngo, string title, uint256 goal)",
  "event DonationReceived(uint256 indexed campaignId, address indexed donor, uint256 amount)"
];
