# GlassBox: Decentralized Charity DAO

[![CI](https://github.com/RecurringNoob/GlassBox/actions/workflows/ci.yml/badge.svg)](https://github.com/RecurringNoob/GlassBox/actions/workflows/ci.yml)

Donors give ETH to a smart contract, and **NGOs cannot withdraw it without the donors' approval**. To get paid, an NGO
files a proposal with IPFS proof (receipts, quotes). Donors vote with quadratic voting, anyone can challenge a suspicious
proposal by staking ETH, and dishonest NGOs lose the collateral they locked.

📹 [Demo video](https://drive.google.com/drive/folders/1qjV8kRrae4tEqNblGp6nY7PhD96WJtif?usp=sharing) ·
🏗 [Architecture](docs/ARCHITECTURE.md) ·
🔒 [Security review](docs/SECURITY.md) ·
📚 [Literature review](docs/Literature_Review.md)

## How it works

- **Transparent crowdfunding.** Anyone can launch a campaign; donations go straight to the contract and are tracked per donor.
- **Withdrawals need a vote.** An NGO requests an amount and locks **10 % collateral**; that amount is reserved so it can't be
  requested twice.
- **Quadratic voting.** Donors who gave *before* the proposal vote once. Power is `sqrt(donation)`, capped: 1 ETH = 1 vote,
  4 ETH = 2, 100 ETH = 10 (cap). This limits whales; it does **not** stop Sybil splitting (see [limitations](docs/SECURITY.md#known-limitations-and-trust-assumptions)).
- **Challenge and slash.** Within the challenge window anyone can stake against a proposal. If it is rejected, the NGO's
  collateral is slashed to the challenger. If it passes, the challenger's stake goes to the NGO. Every outcome distributes
  every wei (no stranded funds).

| Outcome | NGO receives | NGO collateral | Challenger |
|---|---|---|---|
| Quorum not met | nothing | returned | refunded |
| Approved | requested amount | returned | stake forfeited to NGO |
| Rejected + challenged | nothing | slashed to challenger | collateral + own stake |
| Rejected, unchallenged | nothing | slashed back into campaign pool | n/a |

## Engineering

The smart contract was reviewed adversarially and **9 vulnerabilities were found and fixed**, including a rug-pull that let an
NGO drain other campaigns' donations. Each was proven with an executable exploit before being fixed
([details](docs/SECURITY.md)).

- **55 Solidity tests**: unit, reentrancy, fuzz and **stateful invariant** tests (65,536 random calls in CI) asserting
  `contract balance == everything owed`. 100 % line / branch / function coverage.
- **Mutation-tested**: re-introducing each original bug makes the suite fail (9/9 caught).
- **Read-only backend** (no private key, `GET` only) with validation, TTL caching and 28 tests.
- **ABI-drift check** in CI so the frontend/backend ABIs can't silently diverge from the compiled contract.
- **CI** for contracts, frontend (lint + typecheck + build), backend and ABI sync.

## Stack

| | |
|---|---|
| Contracts | Solidity 0.8.28, Foundry (tests, fuzzing, deployment) |
| Frontend | React 19, Vite, TypeScript, ethers v6, MetaMask |
| Backend | Node, Express 5, TypeScript, ethers v6, vitest |
| Network | Ethereum Sepolia testnet |

## Quick start (local chain, no testnet ETH needed)

Prerequisites: Node 22+, [Foundry](https://getfoundry.sh), MetaMask.

```bash
git clone --recurse-submodules https://github.com/RecurringNoob/GlassBox.git && cd GlassBox

# 1. Contracts: test
cd contracts && forge test

# 2. Start a local chain and deploy with short demo windows (5 min vote, 3 min challenge window)
anvil &                                   # prints funded accounts; import one into MetaMask (chain id 31337)
VOTING_PERIOD=300 CHALLENGE_WINDOW=180 QUORUM_VOTES=2 \
  forge script script/Deploy.s.sol:Deploy --rpc-url http://127.0.0.1:8545 \
  --mnemonics "test test test test test test test test test test test junk" \
  --sender 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 --broadcast
# note the printed "CampaignManager deployed at: 0x..."

# 3. Frontend
cd ../frontend && cp .env.example .env    # set VITE_CONTRACT_ADDRESS
npm ci && npm run dev                     # http://localhost:5173

# 4. (optional) read-only API
cd ../backend && cp .env.example .env     # set CONTRACT_ADDRESS and RPC_URL=http://127.0.0.1:8545
npm ci && npm run dev                     # GET /api/campaigns, /api/proposals, /api/parameters
```

The mnemonic above is Anvil's public development mnemonic. **Never use it, or any key printed by Anvil, on a real network.**
For Sepolia, deploy from an encrypted keystore (`cast wallet import`); see [`contracts/README.md`](contracts/README.md).

## Repository layout

```
contracts/   Foundry project: CampaignManager.sol, tests, deploy script
backend/     Read-only cached API
frontend/    React dApp
docs/        Architecture, security review, literature review
.github/     CI
```

## Status and limitations

Portfolio/educational project. It has had a thorough self-review but **no independent audit**; do not use with real funds.
Quadratic voting is Sybil-vulnerable without an identity layer, NGOs are not identity-verified, and the frontend has no
automated UI tests. See [docs/SECURITY.md](docs/SECURITY.md).
