# Architecture

```mermaid
flowchart LR
    subgraph Browser
      FE[React + Vite + ethers v6]
      MM[MetaMask]
    end
    subgraph Chain[Ethereum Sepolia]
      CM[CampaignManager.sol]
    end
    API[Read-only API<br/>Express + TTL cache]
    FE -- "writes: donate, vote, propose, ..." --> MM -- signed tx --> CM
    FE -- "reads (via wallet provider)" --> CM
    API -- "JSON-RPC reads only, no key" --> CM
    FE -. "optional: cached reads" .-> API
```

All state-changing actions are signed by the user's own wallet in the browser. The backend cannot send transactions:
it has no private key and exposes `GET` routes only.

| Module | Stack | Responsibility |
|--------|-------|----------------|
| `contracts/` | Solidity 0.8.28, Foundry | Funds, governance, staking, slashing. The only component that holds ETH. |
| `backend/` | Node, Express 5, TypeScript, ethers v6, vitest | Read-only, cached, validated JSON API over contract state. |
| `frontend/` | React 19, Vite, TypeScript, ethers v6 | Wallet connection, campaign browsing/donation, NGO and governance dashboards. |

## Funds flow

```
donate() --> campaign pool --createProposal()--> reserved --executeProposal()--> NGO (approved)
                  ^                                 |
                  |                                 +-- rejected, unchallenged: slashed collateral returns to the pool
                  +---------------------------------+-- quorum missed: reservation released
```

Per-campaign invariant, enforced by the contract and fuzzed in `test/Invariants.t.sol`:

```
withdrawn + reserved <= raised + slashed
```

## Proposal lifecycle

1. NGO calls `depositStake()` once, then `createProposal(campaign, amount, proofCID)`. The contract locks
   `amount / 10` of the NGO's stake and **reserves** `amount` in the campaign pool.
2. For `votingPeriod`, donors who gave **before** the proposal was created vote once each. Power = `sqrt(total donated, in wei)`,
   capped. 1 ETH = 1 vote, 4 ETH = 2, 100 ETH = 10 (cap). The NGO itself cannot vote.
3. During the first `challengeWindow`, anyone (except the NGO) may challenge by staking at least the NGO's locked collateral.
4. After the deadline anyone calls `executeProposal`:

| Outcome | NGO receives | NGO collateral | Challenger (if any) |
|---|---|---|---|
| Quorum not met | nothing | returned | stake refunded |
| Approved (yes > no) | the requested amount | returned | stake forfeited **to the NGO** |
| Rejected (yes <= no), challenged | nothing | slashed, paid to challenger | collateral + own stake |
| Rejected (yes <= no), unchallenged | nothing | slashed back into the campaign pool | n/a |

Ties are rejections. Payouts are pushed; if a recipient rejects ETH the amount is parked in `pendingWithdrawals` and
claimed with `withdrawPending()`, so one hostile receiver can never block settlement.

## Configuration

`votingPeriod`, `challengeWindow` and `quorum` are constructor arguments (immutable). Production defaults: 3 days / 1 day /
5 votes. For a live demo, deploy with `VOTING_PERIOD=300 CHALLENGE_WINDOW=180 QUORUM_VOTES=2`.

## Security

See [SECURITY.md](./SECURITY.md) for the review, findings and known limitations, and
[Literature_Review.md](./Literature_Review.md) for the research background.
