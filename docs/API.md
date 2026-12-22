# Backend API

A small **read-only** JSON API in front of the contract: it caches reads, validates input and formats numbers for humans.
It exists for dashboards and integrations. **The frontend does not need it**; the dApp reads and writes through the user's own
wallet.

> **Read-only by design.** The server has no private key and no write routes, so it can't move funds or sign anything. A test
> asserts that `POST`, `PUT` and `DELETE` requests to any path return `404`.
> ([Why](./DESIGN_DECISIONS.md#10-a-read-only-backend))

**On this page:** [Run it](#run-it) · [Conventions](#conventions) · [Endpoints](#endpoints) · [Errors](#errors) ·
[Caching](#caching) · [Configuration](#configuration) · [Limitations](#limitations)

## Run it

```bash
cd backend
cp .env.example .env     # set CONTRACT_ADDRESS (and RPC_URL for a non-Sepolia chain)
npm ci
npm run dev              # http://localhost:3001
```

Production: `npm run build && npm start`.

## Conventions

- Base path `/api`. All routes are `GET`. All responses are JSON.
- Success: `{ "success": true, "data": ... }`. Failure: `{ "success": false, "error": "message" }`.
- **ETH amounts are strings in ETH** (not wei), e.g. `"4.0"`, to avoid precision loss in JSON numbers.
- **Votes are strings in whole votes**, e.g. `"2.0"` (the contract stores them scaled by `1e9`).
- Campaign ids start at `1`; proposal ids start at `0`.
- Times are unix seconds.

## Endpoints

| Method and path | Returns |
|---|---|
| `GET /api/health` | `{ "status": "ok" }`. Liveness only; doesn't touch the chain. |
| `GET /api/parameters` | The deployment's governance settings |
| `GET /api/campaigns` | Every campaign |
| `GET /api/campaigns/:id` | One campaign |
| `GET /api/proposals` | Every proposal |
| `GET /api/proposals/:id` | One proposal |

The examples below come from a real run against a local chain deployed with the demo windows.

### `GET /api/parameters`

```json
{
  "success": true,
  "data": {
    "votingPeriodSeconds": 300,
    "challengeWindowSeconds": 180,
    "quorumVotes": "2.0"
  }
}
```

### `GET /api/campaigns/1`

```json
{
  "success": true,
  "data": {
    "id": 1,
    "ngo": "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
    "title": "Clean Water",
    "goal": "10.0",
    "raised": "4.0",
    "availableToRequest": "2.0",
    "active": true
  }
}
```

| Field | Meaning |
|---|---|
| `raised` | total donated, in ETH |
| `availableToRequest` | ETH in the pool that no live proposal has reserved (`raised + slashed - withdrawn - reserved`) |
| `active` | `false` once the NGO has closed the campaign to new donations |

### `GET /api/proposals/0`

```json
{
  "success": true,
  "data": {
    "id": 0,
    "campaignId": 1,
    "amount": "2.0",
    "proofCID": "ipfs://receipts",
    "yesVotes": "2.0",
    "noVotes": "0.0",
    "deadline": 1797791914,
    "votingOpen": true,
    "executed": false,
    "challenged": false,
    "lockedCollateral": "0.2"
  }
}
```

| Field | Meaning |
|---|---|
| `votingOpen` | computed from the **server's clock**: not executed and `now < deadline` |
| `challenged` | whether someone has staked against the proposal |
| `lockedCollateral` | the NGO's stake locked for this proposal, in ETH |

`GET /api/campaigns` and `GET /api/proposals` return arrays of the objects above.

## Errors

| Status | When | Body |
|---|---|---|
| `400` | the id isn't a non-negative integer (`abc`, `-1`, `1.5`, `1e9`) | `{"success":false,"error":"id must be a non-negative integer"}` |
| `404` | the id doesn't exist, or the route doesn't exist | `{"success":false,"error":"Proposal 7 does not exist"}` |
| `502` | the blockchain node failed or timed out | `{"success":false,"error":"Upstream blockchain request failed"}` |

Malformed ids are rejected **before** any chain call. Upstream error details (which can contain RPC URLs and API keys) are logged
on the server and never returned to clients.

## Caching

Successful reads are cached in memory for `CACHE_TTL_MS` (default 10 s). Concurrent requests for the same key share one chain
call, and **failures are never cached**. Data can therefore be up to one TTL stale; set `CACHE_TTL_MS=0` to disable caching.

## Configuration

Validated once at startup; the server refuses to start on a bad value.

| Variable | Default | Description |
|---|---|---|
| `CONTRACT_ADDRESS` | **required** | address of the deployed `CampaignManager` |
| `RPC_URL` | public Sepolia node | JSON-RPC endpoint (use `http://127.0.0.1:8545` for a local chain) |
| `PORT` | `3001` | listen port |
| `CORS_ORIGIN` | `http://localhost:5173` | the one origin allowed cross-origin; `GET` only |
| `CACHE_TTL_MS` | `10000` | cache lifetime in milliseconds |

There is intentionally **no `PRIVATE_KEY`**.

## Limitations

- **No rate limiting or authentication.** Everything it serves is public chain data, but put it behind a reverse proxy
  (or add middleware) before exposing it to the internet.
- **The cache is per process.** Run several instances and each keeps its own.
- **Listing endpoints read every item.** Fine for a portfolio-scale deployment; a real one would index events (for example with
  a subgraph) instead of looping over ids. See the [roadmap](./ROADMAP.md).
