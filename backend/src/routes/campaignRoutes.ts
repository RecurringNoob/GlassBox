import { Router } from 'express';
import { CampaignService } from '../services/campaignService';

const router = Router();

// POST /campaign
router.post('/campaign', async (req, res) => {
  try {
    const { title, goal } = req.body;
    
    if (!title || !goal) {
      return res.status(400).json({ success: false, error: 'Title and goal (in ETH) are required' });
    }

    const receipt = await CampaignService.createCampaign(title, goal.toString());
    res.status(201).json({ success: true, transactionHash: receipt.hash });
  } catch (error: any) {
    console.error('Error creating campaign:', error);
    res.status(500).json({ success: false, error: error.shortMessage || error.message || 'Failed to create campaign' });
  }
});

// POST /donate
router.post('/donate', async (req, res) => {
  try {
    const { campaignId, amount } = req.body;

    if (!campaignId || !amount) {
      return res.status(400).json({ success: false, error: 'campaignId and amount (in ETH) are required' });
    }

    const receipt = await CampaignService.donateToCampaign(Number(campaignId), amount.toString());
    res.status(200).json({ success: true, transactionHash: receipt.hash });
  } catch (error: any) {
    console.error('Error donating to campaign:', error);
    res.status(500).json({ success: false, error: error.shortMessage || error.message || 'Failed to donate' });
  }
});

// GET /campaign/:id
router.get('/campaign/:id', async (req, res) => {
  try {
    const campaignId = Number(req.params.id);
    const campaign = await CampaignService.getCampaign(campaignId);
    res.status(200).json({ success: true, data: campaign });
  } catch (error: any) {
    console.error('Error fetching campaign:', error);
    res.status(500).json({ success: false, error: error.shortMessage || error.message || 'Failed to fetch campaign' });
  }
});

// POST /proposal
router.post('/proposal', async (req, res) => {
  try {
    const { campaignId, amount, proofCID } = req.body;

    if (!campaignId || !amount || !proofCID) {
      return res.status(400).json({ success: false, error: 'campaignId, amount (in ETH), and proofCID are required' });
    }

    const receipt = await CampaignService.createProposal(Number(campaignId), amount.toString(), proofCID);
    res.status(201).json({ success: true, transactionHash: receipt.hash });
  } catch (error: any) {
    console.error('Error creating proposal:', error);
    res.status(500).json({ success: false, error: error.shortMessage || error.message || 'Failed to create proposal' });
  }
});

// GET /proposal/:id
router.get('/proposal/:id', async (req, res) => {
  try {
    const proposalId = Number(req.params.id);
    const proposal = await CampaignService.getProposal(proposalId);
    res.status(200).json({ success: true, data: proposal });
  } catch (error: any) {
    console.error('Error fetching proposal:', error);
    res.status(500).json({ success: false, error: error.shortMessage || error.message || 'Failed to fetch proposal' });
  }
});

// POST /execute
router.post('/execute', async (req, res) => {
  try {
    const { proposalId } = req.body;

    if (proposalId === undefined || proposalId === null) {
      return res.status(400).json({ success: false, error: 'proposalId is required' });
    }

    const receipt = await CampaignService.executeProposal(Number(proposalId));
    res.status(200).json({ success: true, transactionHash: receipt.hash });
  } catch (error: any) {
    console.error('Error executing proposal:', error);
    res.status(500).json({ success: false, error: error.shortMessage || error.message || 'Failed to execute proposal' });
  }
});

// POST /stake
router.post('/stake', async (req, res) => {
  try {
    const { amount } = req.body;
    if (!amount) return res.status(400).json({ success: false, error: 'amount (in ETH) is required' });
    
    const receipt = await CampaignService.depositStake(amount);
    res.status(200).json({ success: true, transactionHash: receipt.hash });
  } catch (error: any) {
    console.error('Error depositing stake:', error);
    res.status(500).json({ success: false, error: error.shortMessage || error.message || 'Failed to deposit stake' });
  }
});

// POST /challenge
router.post('/challenge', async (req, res) => {
  try {
    const { proposalId, amount } = req.body;
    if (proposalId === undefined || !amount) return res.status(400).json({ success: false, error: 'proposalId and amount (in ETH) are required' });
    
    const receipt = await CampaignService.challengeProposal(Number(proposalId), amount);
    res.status(200).json({ success: true, transactionHash: receipt.hash });
  } catch (error: any) {
    console.error('Error challenging proposal:', error);
    res.status(500).json({ success: false, error: error.shortMessage || error.message || 'Failed to challenge proposal' });
  }
});

// POST /vote
router.post('/vote', async (req, res) => {
  try {
    const { proposalId, support } = req.body;
    if (proposalId === undefined || support === undefined) return res.status(400).json({ success: false, error: 'proposalId and support (boolean) are required' });
    
    const receipt = await CampaignService.vote(Number(proposalId), Boolean(support));
    res.status(200).json({ success: true, transactionHash: receipt.hash });
  } catch (error: any) {
    console.error('Error voting:', error);
    res.status(500).json({ success: false, error: error.shortMessage || error.message || 'Failed to vote' });
  }
});

export default router;
