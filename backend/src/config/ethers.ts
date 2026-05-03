import { ethers } from 'ethers';
import dotenv from 'dotenv';

dotenv.config();

// Use Alchemy, Infura, or public node for Sepolia
const RPC_URL = process.env.RPC_URL || 'https://ethereum-sepolia-rpc.publicnode.com';
const PRIVATE_KEY = process.env.PRIVATE_KEY || '0x0000000000000000000000000000000000000000000000000000000000000000'; // Default placeholder
const CONTRACT_ADDRESS = process.env.CONTRACT_ADDRESS || '0x0000000000000000000000000000000000000000';

if (PRIVATE_KEY === '0x0000000000000000000000000000000000000000000000000000000000000000') {
  console.warn("⚠️ Warning: PRIVATE_KEY is not configured properly in .env!");
}

// Human-readable ABI for ethers.js v6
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
  "event CampaignCreated(uint256 indexed campaignId, address indexed ngo, string title, uint256 goal)",
  "event DonationReceived(uint256 indexed campaignId, address indexed donor, uint256 amount)"
];

export const provider = new ethers.JsonRpcProvider(RPC_URL);
export const wallet = new ethers.Wallet(PRIVATE_KEY, provider);
export const contract = new ethers.Contract(CONTRACT_ADDRESS, campaignManagerABI, wallet);
