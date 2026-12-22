# Architecture

**On this page:** [Components](#components) · [Trust model](#trust-model) · [Data model](#data-model) ·
[Funds flow](#funds-flow) · [Proposal lifecycle](#proposal-lifecycle) · [Settlement outcomes](#settlement-outcomes) ·
[Voting power](#voting-power) · [Configuration](#configuration) · [Glossary](#glossary)

## Components

```mermaid
flowchart LR
    subgraph Browser
      FE["React dApp (Vite, ethers v6)"]
      MM["MetaMask"]
    end
    subgraph Chain["Ethereum (Sepolia or local Anvil)"]
      CM["CampaignManager.sol"]
    end
    API["Read-only API (Express, TTL cache)"]

    FE -- "write: donate, vote, propose..." --> MM
    MM -- "signed transaction" --> CM
    FE -- "read via wallet provider" --> CM
    API -- "JSON-RPC reads, no private key" --> CM
    FE -. "optional: cached reads" .-> API
```

| Module | Stack | Responsibility |
|---|---|---|
| [`contracts/`](../contracts) | Solidity 0.8.28, Foundry | Holds all ETH. Enforces campaigns, voting, staking, slashing and settlement. |
| [`frontend/`](../frontend) | React 19, Vite, TypeScript, ethers v6 | Wallet connection, campaign browsing and donation, NGO panel, governance dashboard. |
| [`backend/`](../backend) | Node, Express 5, TypeScript | Read-only, cached, validated JSON API over contract state ([API](./API.md)). |
| [`tools/`](../tools) | Node, Python | Generated contract reference, mutation testing, Markdown link checking. |

Every state-changing action is signed by the user's own wallet in the browser. **The backend cannot send transactions**: it
has no private key and exposes `GET` routes only.

## Trust model

| Who | Trusted to | Not trusted to |
|---|---|---|
| The contract | hold funds and enforce the rules exactly as written | be upgraded or paused: there is no owner, no admin key and no proxy |
| Donors (collectively) | judge whether an NGO's proof is genuine | be unique individuals ([Sybil limitation](./SECURITY.md#known-limitations-and-trust-assumptions)) |
| NGOs | nothing: they never hold donations before approval | spend more than their own campaign raised |
| Challengers | nothing: they put their own stake at risk | block settlement (it is callable by anyone) |
| The backend | serve data | move money (it has no key) |
| IPFS proof content | nothing on-chain checks it; donors read it | stay available (CIDs can be unpinned) |

## Data model

```mermaid
erDiagram
    CAMPAIGN ||--o{ PROPOSAL : "funds"
    CAMPAIGN ||--o{ DONATION : "receives"
    PROPOSAL ||--o| CHALLENGE : "may have"
    PROPOSAL ||--o{ VOTE : "collects"
    CAMPAIGN {
        address ngo
        string title
        uint goal
        uint raised
        bool active
    }
    PROPOSAL {
        uint amount
        string proofCID
        uint yesVotes
        uint noVotes
        uint deadline
        bool executed
        uint stakeAmount
        bool challenged
        uint createdAt
    }
    DONATION {
        uint total
        uint lastDonationAt
    }
    CHALLENGE {
        address challenger
        uint stake
    }
    VOTE {
        address voter
        bool support
    }
```

Per-campaign accounting (all in wei) lives in separate mappings: `campaignWithdrawn`, `campaignReserved`, `campaignSlashed`.
NGO collateral is tracked per address in `stakes`. See the [contract reference](./CONTRACT_REFERENCE.md#public-getters).

## Funds flow

All ETH sits in one contract, so the accounting has to guarantee that one campaign can never spend another's money.

```mermaid
flowchart LR
    D["donate()"] --> P["campaign pool"]
    P -- "createProposal() reserves the amount" --> R["reserved"]
    R -- "approved" --> N["NGO"]
    R -- "rejected or quorum missed" --> P
    S["NGO collateral (10%)"] -- "rejected and unchallenged: slashed" --> P
```

Two properties are enforced by the contract and fuzz-tested in [`Invariants.t.sol`](../contracts/test/Invariants.t.sol):

```
per campaign:   withdrawn + reserved  <=  raised + slashed
globally:       contract balance      ==  everything owed to anyone
```

The second line is an *equality*: it catches ETH that is owed but missing (insolvency) and ETH that nobody can ever claim
(stranded funds).

## Proposal lifecycle

```mermaid
stateDiagram-v2
    [*] --> Voting : createProposal()
    Voting --> Voting : vote() / challengeProposal()
    Voting --> Settled : voting period ends, executeProposal()
    Settled --> [*]

    state Settled {
        [*] --> Outcome
        Outcome --> Expired : quorum missed
        Outcome --> Approved : quorum met and yes > no
        Outcome --> Rejected : quorum met and yes <= no
    }
```

1. **Create.** The NGO calls `depositStake()` once, then `createProposal(campaign, amount, proofCID)`. The contract locks
   `amount / 10` of the NGO's stake and **reserves** `amount` in the campaign's pool.
2. **Vote.** For `votingPeriod`, donors who gave **before** the proposal existed vote once each. The NGO can't vote.
3. **Challenge.** During the first `challengeWindow`, anyone except the NGO may challenge by staking at least the NGO's locked
   collateral. One challenge per proposal.
4. **Settle.** After the deadline anyone calls `executeProposal()`, exactly once.

## Settlement outcomes

| Outcome | NGO receives | NGO collateral | Challenger (if any) |
|---|---|---|---|
| Quorum not met (**expired**) | nothing | returned | stake refunded |
| **Approved** (yes > no) | the requested amount | returned | stake forfeited **to the NGO** |
| **Rejected**, challenged | nothing | slashed, paid to the challenger | collateral + own stake |
| **Rejected**, unchallenged | nothing | slashed back into the campaign pool | n/a |

Ties are rejections. Payments are pushed; if a recipient refuses ETH the amount is parked in `pendingWithdrawals` and claimed
with `withdrawPending()`, so one hostile contract can never block a settlement. The reasoning behind each choice is in
[Design decisions](./DESIGN_DECISIONS.md).

## Voting power

Power is `sqrt(total donated, in wei)`, capped. Whole votes are stored scaled by `VOTE_SCALE = 1e9`, because
`sqrt(1 ether) = 1e9`.

| Donation | Votes | Raw units |
|---|---|---|
| 1 ETH | 1 | `1e9` |
| 4 ETH | 2 | `2e9` |
| 9 ETH | 3 | `3e9` |
| 100 ETH or more | 10 (cap) | `10e9` |

The quorum is configured in whole votes at deployment and stored in raw units.

## Configuration

`votingPeriod`, `challengeWindow` and `quorum` are constructor arguments and **immutable** after deployment.

| Setting | Production default | Demo |
|---|---|---|
| `VOTING_PERIOD` | 3 days | 300 s |
| `CHALLENGE_WINDOW` | 1 day | 180 s |
| `QUORUM_VOTES` | 5 | 2 |

Constants in code: `STAKE_DIVISOR = 10` (10 % collateral), `MAX_VOTING_POWER = 10e9`.

## Glossary

| Term | Meaning |
|---|---|
| **NGO** | The address that created a campaign. The only one that can request withdrawals from it. |
| **Pool** | A campaign's donated ETH, in the shared contract, accounted per campaign. |
| **Reserved** | Part of the pool earmarked by a live proposal; can't be requested again. |
| **Collateral / stake** | ETH an NGO deposits and has partly locked while a proposal is live. |
| **Slashing** | Taking an NGO's locked collateral after a rejected proposal. |
| **Quorum** | Minimum total voting power for a result to count. |
| **CID** | IPFS content identifier of the proof documents. |

## See also

[Security review](./SECURITY.md) · [Design decisions](./DESIGN_DECISIONS.md) · [Testing](./TESTING.md) ·
[Literature review](./Literature_Review.md)
