<div align="center">

# 🌍 GlassBox

### Charity donations that can't be spent without the donors' approval

A blockchain-based charity DAO: NGOs must justify every withdrawal with proof, donors vote with
quadratic voting, and dishonest NGOs lose the collateral they locked.

[![CI](https://github.com/RecurringNoob/GlassBox/actions/workflows/ci.yml/badge.svg)](https://github.com/RecurringNoob/GlassBox/actions/workflows/ci.yml)
![Solidity](https://img.shields.io/badge/Solidity-0.8.28-363636?logo=solidity)
![Foundry](https://img.shields.io/badge/tested%20with-Foundry-orange)
![License](https://img.shields.io/badge/license-MIT-blue)

[Quick start](#-quick-start) ·
[How it works](#-how-it-works) ·
[Worked example](#-a-worked-example) ·
[Docs](#-documentation) ·
[Security](docs/SECURITY.md) ·
[📹 Demo video](https://drive.google.com/drive/folders/1qjV8kRrae4tEqNblGp6nY7PhD96WJtif?usp=sharing)

</div>

---

## 💡 The problem

Donors rarely know where their money goes. Once a charity holds the funds, the only safeguard is trust.

GlassBox moves the money into a smart contract instead. **The NGO never holds the donations.** To withdraw, it files a
proposal with IPFS proof (receipts, quotes) and locks 10 % collateral. The people who donated decide whether it is paid.

## ✨ Key features

- **Transparent crowdfunding.** Anyone can launch a campaign. Donations go straight to the contract and are tracked per donor.
- **Withdrawals need a vote.** An NGO requests an amount; that amount is *reserved* so it can't be requested twice.
- **Quadratic voting.** A donor's power is `sqrt(donation)`, capped: 1 ETH = 1 vote, 4 ETH = 2, 100 ETH = 10 (the cap). Large
  donors count for more, but not proportionally more.
- **Staking and slashing.** NGOs lock 10 % collateral per proposal. If donors reject a proposal the collateral is slashed.
- **Open challenges.** Anyone can stake against a suspicious proposal; if donors reject it, the challenger wins the slashed collateral.
- **No stranded funds.** Every outcome pays out every wei, and a hostile recipient can't block settlement.

## 🔍 How it works

```mermaid
sequenceDiagram
    autonumber
    actor D as Donors
    actor N as NGO
    actor C as Challenger
    participant G as GlassBox contract

    D->>G: donate(campaign)
    N->>G: depositStake()
    N->>G: createProposal(amount, proofCID)
    Note over G: locks 10% collateral and reserves the amount
    opt within the challenge window
        C->>G: challengeProposal() with a matching stake
    end
    D->>G: vote(yes or no), power is sqrt of donation
    Note over G: voting period ends
    N->>G: executeProposal(), callable by anyone
    alt approved
        G-->>N: requested ETH, collateral returned
    else rejected
        G-->>C: slashed collateral plus challenger stake
    end
```

| Outcome | NGO receives | NGO collateral | Challenger |
|---|---|---|---|
| Quorum not met | nothing | returned | refunded |
| Approved (yes > no) | requested amount | returned | stake forfeited to the NGO |
| Rejected, challenged | nothing | slashed, paid to challenger | collateral + own stake |
| Rejected, unchallenged | nothing | slashed back into the campaign pool | n/a |

Ties are rejections. Details and diagrams: [Architecture](docs/ARCHITECTURE.md).

### 📸 In the app

**Campaign list.** Every campaign with the amount raised and progress toward its goal.

![Active campaigns page: three campaign cards, each with the amount raised, the goal and a progress bar](docs/images/campaigns.png)

**Campaign page.** Public totals and a donation form for everyone, plus the NGO control panel for the campaign's owner
(shown just after the NGO filed a 5 ETH withdrawal request).

![Campaign page for "Clean Water Initiative": 14 ETH raised of a 20 ETH goal, the on-chain contract address, and the NGO control panel with Deposit Stake, Request Withdrawal and Close Campaign](docs/images/campaign-ngo-panel.png)

**Governance dashboard.** A challenged proposal with its quadratic-vote tally (YES 5.0 vs NO 1.0), and the vote, challenge,
execute and withdraw-collateral actions.

![DAO governance dashboard: proposal status showing 5 ETH requested, YES 5.0 against NO 1.0, a pending status and a red warning that the proposal has been challenged](docs/images/admin-dashboard.png)

<sub>Real screenshots of the app running against a local Anvil chain with seeded demo data. Every number shown is read from the contract.</sub>

## 🧮 A worked example

*"Clean Water" has raised 14 ETH from three donors. The NGO, Aqua, has staked 1 ETH.*

| Donor | Donated | Voting power |
|---|---|---|
| Alice | 9 ETH | 3 votes |
| Bob | 4 ETH | 2 votes |
| Carol | 1 ETH | 1 vote |

Aqua asks for **5 ETH**. The contract locks **0.5 ETH** of its stake and reserves 5 ETH of the pool (9 ETH stays free).

- **If Alice and Bob vote yes and Carol votes no:** yes 5, no 1, and the quorum of 5 is met. The proposal is approved. Aqua
  receives 5 ETH and its 0.5 ETH collateral is returned.
- **If Erin first challenges with 0.5 ETH, and Alice and Bob vote no while Carol votes yes:** no 5, yes 1. The proposal is
  rejected. Aqua receives nothing and loses its 0.5 ETH collateral. Erin gets **1.0 ETH** (her own 0.5 back, plus the 0.5
  slashed). All 14 ETH are available to donors again.

This walkthrough is not just prose: [`WorkedExample.t.sol`](contracts/test/WorkedExample.t.sol) executes it, so these numbers
can't drift from the contract.

## 🛡 Engineering highlights

The contract was reviewed adversarially before it was documented. **9 vulnerabilities were found and fixed**, including a
rug-pull that let one NGO drain other campaigns' donations ([full review](docs/SECURITY.md)).

| | |
|---|---|
| **60** Solidity tests | unit, regression, reentrancy, fuzz and stateful invariant tests |
| **100 %** line / branch / function coverage | on `CampaignManager.sol` (coverage alone proves little; see next row) |
| **17 / 17** mutants killed | each re-introduced bug makes the suite fail ([how](docs/TESTING.md#mutation-testing)) |
| **65,536** random calls per invariant in CI | checking `contract balance == everything owed` |
| **28** backend tests | including "this server has no write routes" |
| **4** CI jobs | contracts, frontend, backend, and a check that the ABIs and generated docs match the compiled contract |

<p align="center">
  <img src="docs/images/mutation-testing.png" width="80%" alt="Terminal: a mutation-testing run in which all 17 re-introduced bugs are killed by the test suite">
</p>

<sub>More terminal output (test summary and coverage) is in [Testing](docs/TESTING.md#coverage).</sub>

## 🚀 Quick start

Prerequisites: [Node.js](https://nodejs.org) 22+, [Foundry](https://getfoundry.sh), and MetaMask for the UI.

```bash
git clone --recurse-submodules https://github.com/RecurringNoob/GlassBox.git
cd GlassBox/contracts
forge test          # runs the full Solidity suite, nothing else to install
```

To run the whole app on a local chain (no testnet ETH needed), follow the
**[Getting started guide](docs/GETTING_STARTED.md)**. In short:

```bash
anvil &                                                     # local chain, prints funded test accounts
VOTING_PERIOD=300 CHALLENGE_WINDOW=180 QUORUM_VOTES=2 \
  forge script script/Deploy.s.sol:Deploy --rpc-url http://127.0.0.1:8545 \
  --mnemonics "test test test test test test test test test test test junk" \
  --sender 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 --broadcast   # note the printed address
cd ../frontend && cp .env.example .env && npm ci && npm run dev    # set VITE_CONTRACT_ADDRESS first
```

> The mnemonic above is Anvil's **public** development mnemonic. Never use it on a real network.

## 🧰 Tech stack

| Layer | Technology |
|---|---|
| Smart contracts | Solidity 0.8.28, Foundry (tests, fuzzing, invariants, deployment) |
| Frontend | React 19, Vite, TypeScript, ethers v6, MetaMask |
| Backend | Node.js, Express 5, TypeScript, ethers v6, Vitest |
| Network | Ethereum Sepolia testnet (local Anvil chain for development) |

## 📚 Documentation

| Read this | To learn |
|---|---|
| [Getting started](docs/GETTING_STARTED.md) | run everything locally, deploy to Sepolia, troubleshoot |
| [Architecture](docs/ARCHITECTURE.md) | components, funds flow, proposal lifecycle, trust model |
| [Contract reference](docs/CONTRACT_REFERENCE.md) | every function, revert message and event (generated from the code) |
| [Design decisions](docs/DESIGN_DECISIONS.md) | why it works this way, and what the alternatives cost |
| [Security review](docs/SECURITY.md) | threat model, the 9 findings, known limitations |
| [Testing](docs/TESTING.md) | how the contract is tested, and how to reproduce the claims above |
| [Backend API](docs/API.md) | the read-only REST API |
| [Roadmap](docs/ROADMAP.md) | what is deliberately not built yet |
| [Literature review](docs/Literature_Review.md) | the research background |

## ⚠️ Status and limitations

A portfolio and educational project. It has had a thorough self-review, but **no independent audit: don't use it with real
funds.** The most important limitation: quadratic voting is vulnerable to Sybil attacks without an identity layer (one person
can split a donation across wallets to gain votes). NGOs are not identity-verified, and the UI has no automated tests.
See [Security](docs/SECURITY.md#known-limitations-and-trust-assumptions).

## 🤝 Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Licensed under the [MIT License](LICENSE).
