import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import { CampaignService, NotFoundError } from './services/campaignService';

/** Parse a non-negative integer path parameter, or return null. */
function parseId(raw: string): number | null {
  return /^\d{1,9}$/.test(raw) ? Number(raw) : null;
}

export function createApp(service: CampaignService, corsOrigin: string) {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: corsOrigin, methods: ['GET'] }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/parameters', async (_req, res) => {
    res.json({ success: true, data: await service.getParameters() });
  });

  app.get('/api/campaigns', async (_req, res) => {
    res.json({ success: true, data: await service.listCampaigns() });
  });

  app.get('/api/campaigns/:id', async (req, res) => {
    const id = parseId(req.params.id);
    if (id === null) return void res.status(400).json({ success: false, error: 'id must be a non-negative integer' });
    res.json({ success: true, data: await service.getCampaign(id) });
  });

  app.get('/api/proposals', async (_req, res) => {
    res.json({ success: true, data: await service.listProposals() });
  });

  app.get('/api/proposals/:id', async (req, res) => {
    const id = parseId(req.params.id);
    if (id === null) return void res.status(400).json({ success: false, error: 'id must be a non-negative integer' });
    res.json({ success: true, data: await service.getProposal(id) });
  });

  app.use((_req, res) => {
    res.status(404).json({ success: false, error: 'Route not found' });
  });

  // Express 5 forwards rejected async handlers here.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof NotFoundError) return void res.status(404).json({ success: false, error: err.message });
    console.error(err);
    // Do not leak RPC URLs or internals to clients.
    res.status(502).json({ success: false, error: 'Upstream blockchain request failed' });
  });

  return app;
}
