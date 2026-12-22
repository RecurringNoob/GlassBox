import 'dotenv/config';
import { createApp } from './app';
import { campaignManagerReadABI } from './abi';
import { loadConfig } from './config';
import { CampaignService, createReadContract } from './services/campaignService';

const config = loadConfig();
const contract = createReadContract(config.rpcUrl, config.contractAddress, campaignManagerReadABI);
const app = createApp(new CampaignService(contract, config.cacheTtlMs), config.corsOrigin);

app.listen(config.port, () => {
  console.log(`GlassBox read API listening on http://localhost:${config.port}`);
});
