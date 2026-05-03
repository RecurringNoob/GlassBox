import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import campaignRoutes from './routes/campaignRoutes';
import { wallet, contract } from './config/ethers';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Basic health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Charity API is running.' });
});

// Mount Campaign Routes
// Routes: /campaign, /donate, /campaign/:id
app.use('/', campaignRoutes);

// Test endpoint to verify blockchain connection
app.get('/test', async (req, res) => {
  try {
    const address = await wallet.getAddress();
    
    // Call a read function to verify contract interaction
    const count = await contract.campaignCount();
    
    let campaignData = null;
    if (count > 0n) {
      // If campaigns exist, fetch the first one as a test
      const c = await contract.getCampaign(1);
      campaignData = {
        id: 1,
        title: c.title,
        goal: c.goal.toString(),
        raised: c.raised.toString(),
        active: c.active
      };
    } else {
      campaignData = "No campaigns created yet, but contract connection is successful!";
    }

    res.json({
      success: true,
      message: "Blockchain connection verified!",
      wallet: address,
      campaignCount: count.toString(),
      campaignData
    });
  } catch (error: any) {
    console.error('Blockchain Connection Test Error:', error);
    res.status(500).json({ 
      success: false, 
      error: error.shortMessage || error.message || 'Failed to connect to blockchain' 
    });
  }
});

// Fallback for 404
app.use((req, res) => {
  res.status(404).json({ success: false, error: 'Route not found' });
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
