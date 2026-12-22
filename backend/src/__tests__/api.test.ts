import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../app';
import { CampaignService } from '../services/campaignService';
import { fakeContract } from './helpers';

const app = (overrides = {}, ttl = 10_000) => {
  const contract = fakeContract(overrides);
  return { contract, app: createApp(new CampaignService(contract, ttl), 'http://localhost:5173') };
};

describe('GET endpoints', () => {
  it('lists campaigns with human-readable ETH amounts', async () => {
    const res = await request(app().app).get('/api/campaigns').expect(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data[0]).toMatchObject({ id: 1, goal: '10.0', raised: '4.0', availableToRequest: '3.0', active: true });
  });

  it('formats scaled on-chain votes as whole votes', async () => {
    const res = await request(app().app).get('/api/proposals/0').expect(200);
    expect(res.body.data).toMatchObject({ yesVotes: '3.0', noVotes: '0.5', challenged: true, lockedCollateral: '0.1' });
  });

  it('exposes governance parameters', async () => {
    const res = await request(app().app).get('/api/parameters').expect(200);
    expect(res.body.data).toEqual({ votingPeriodSeconds: 259200, challengeWindowSeconds: 86400, quorumVotes: '5.0' });
  });

  it('returns 404 for ids that do not exist', async () => {
    await request(app().app).get('/api/campaigns/3').expect(404);
    await request(app().app).get('/api/campaigns/0').expect(404);
    await request(app().app).get('/api/proposals/1').expect(404);
  });

  it('returns 400 for malformed ids instead of passing them to the chain', async () => {
    const { app: a, contract } = app();
    await request(a).get('/api/campaigns/abc').expect(400);
    await request(a).get('/api/campaigns/-1').expect(400);
    await request(a).get('/api/campaigns/1e9').expect(400);
    await request(a).get('/api/proposals/1.5').expect(400);
    expect(contract.calls.campaignCount ?? 0).toBe(0);
  });

  it('caches repeated reads so the RPC node is not hit on every request', async () => {
    const { app: a, contract } = app();
    await request(a).get('/api/campaigns').expect(200);
    await request(a).get('/api/campaigns').expect(200);
    await request(a).get('/api/campaigns/1').expect(200);
    expect(contract.calls.getCampaign).toBe(2); // one per campaign, fetched once
  });

  it('does not leak upstream error details', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { app: a } = app({ campaignCount: async () => { throw new Error('https://secret-rpc.example/KEY123 timed out'); } });
    const res = await request(a).get('/api/campaigns').expect(502);
    expect(JSON.stringify(res.body)).not.toContain('KEY123');
    spy.mockRestore();
  });
});

describe('security: this server is read-only', () => {
  it.each([
    ['post', '/campaign'], ['post', '/donate'], ['post', '/vote'], ['post', '/stake'],
    ['post', '/challenge'], ['post', '/execute'], ['post', '/proposal'],
    ['post', '/api/vote'], ['post', '/api/campaigns'], ['put', '/api/campaigns/1'], ['delete', '/api/campaigns/1'],
  ] as const)('%s %s is not a route', async (method, path) => {
    const res = await request(app().app)[method](path).send({ amount: '1', campaignId: 1 });
    expect(res.status).toBe(404);
  });

  it('only allows GET cross-origin', async () => {
    const res = await request(app().app).options('/api/campaigns')
      .set('Origin', 'http://localhost:5173').set('Access-Control-Request-Method', 'POST');
    expect(res.headers['access-control-allow-methods']).toBe('GET');
  });

  it('does not advertise the framework', async () => {
    const res = await request(app().app).get('/api/health').expect(200);
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
