# Getting started

This guide takes you from a fresh clone to a working GlassBox on your machine, then shows how to deploy to Sepolia.

**On this page:** [Prerequisites](#prerequisites) · [1. Run the tests](#1-run-the-tests) ·
[2. Run everything locally](#2-run-everything-locally) · [3. Try the full flow](#3-try-the-full-flow) ·
[4. Deploy to Sepolia](#4-deploy-to-sepolia) · [Troubleshooting](#troubleshooting)

## Prerequisites

| Tool | Version | Used for |
|---|---|---|
| [Foundry](https://getfoundry.sh) | recent stable (`forge`, `anvil`, `cast`) | compile, test, deploy, local chain |
| [Node.js](https://nodejs.org) | 22+ | frontend and backend |
| [MetaMask](https://metamask.io) | any recent | the UI (not needed for tests or the API) |
| Git | any | the contracts depend on the `forge-std` submodule |

## 1. Run the tests

You don't need MetaMask, a chain or any configuration for this.

```bash
git clone --recurse-submodules https://github.com/RecurringNoob/GlassBox.git
cd GlassBox/contracts
forge test
```

If you cloned without `--recurse-submodules`, fetch the test library first: `git submodule update --init`.

Useful variations:

```bash
forge test --match-contract WorkedExampleTest -vv     # the README walkthrough, with logs
forge test --match-contract InvariantTests -vv        # stateful fuzzing, prints which outcomes were reached
FOUNDRY_PROFILE=ci forge test                         # the heavier run CI does (under a minute)
forge coverage --no-match-coverage "test|script|lib"
```

The backend has its own suite: `cd backend && npm ci && npm test`. See [Testing](./TESTING.md) for what everything covers.

## 2. Run everything locally

You'll need three terminals: the chain, then the frontend (and optionally the API).

### a. Start a local chain and deploy

```bash
# terminal 1
anvil
```

Anvil prints 10 funded test accounts and their private keys. **They are public development keys: never use them on a real
network.** Leave it running.

Deploy with short voting windows so you can finish a whole proposal in minutes (5 minute vote, 3 minute challenge window,
quorum of 2 votes):

```bash
# terminal 2
cd contracts
VOTING_PERIOD=300 CHALLENGE_WINDOW=180 QUORUM_VOTES=2 \
  forge script script/Deploy.s.sol:Deploy --rpc-url http://127.0.0.1:8545 \
  --mnemonics "test test test test test test test test test test test junk" \
  --sender 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 --broadcast
```

Note the line `CampaignManager deployed at: 0x...`. That's your contract address.

Without the environment variables the script uses the production defaults: 3 days, 1 day and a quorum of 5 votes.

### b. Add the local network to MetaMask

Settings → Networks → Add network manually:

| Field | Value |
|---|---|
| Network name | Anvil local |
| RPC URL | `http://127.0.0.1:8545` |
| Chain ID | `31337` |
| Currency symbol | ETH |

Then import one or two of Anvil's printed private keys as accounts (you'll want at least an NGO and a donor).

### c. Start the frontend

```bash
cd frontend
cp .env.example .env        # then set VITE_CONTRACT_ADDRESS to the address from step a
npm ci
npm run dev                 # http://localhost:5173
```

### d. (Optional) Start the read-only API

```bash
cd backend
cp .env.example .env        # set CONTRACT_ADDRESS, and RPC_URL=http://127.0.0.1:8545
npm ci
npm run dev                 # http://localhost:3001/api/campaigns
```

See [Backend API](./API.md). The frontend doesn't depend on it; it talks to the chain directly through MetaMask.

## 3. Try the full flow

Use at least two MetaMask accounts: an **NGO** and a **donor**. (The NGO can't vote on its own proposals.)

| # | As | Where in the UI | What to do |
|---|---|---|---|
| 1 | NGO | **Start Campaign** (`/create`) | Create a campaign, e.g. goal 10 ETH |
| 2 | Donor | the campaign page (`/campaigns/1`) | Donate 4 ETH (worth 2 votes; the demo quorum is 2) |
| 3 | NGO | campaign page, **NGO Control Panel** | **Deposit Stake**, e.g. 1 ETH |
| 4 | NGO | campaign page, **Request Withdrawal** | Ask for 2 ETH with any proof CID. This locks 0.2 ETH collateral |
| 5 | Another account (optional) | **DAO Admin** (`/admin`), *Challenge Proposal* | Challenge proposal `0` with at least 0.2 ETH |
| 6 | Donor | **DAO Admin**, *Vote on Proposal* | Vote on proposal `0` |
| 7 | anyone | wait for the voting period, then **DAO Admin**, *Execute Proposal* | Settle proposal `0` |
| 8 | NGO | **DAO Admin**, *Withdraw Collateral* | Withdraw any free stake |

Proposal ids start at `0`. *Check Proposal Status* on the admin page shows the tally and deadline.

**Skip the waiting on a local chain** by moving Anvil's clock forward past the voting period:

```bash
cast rpc evm_increaseTime 301 --rpc-url http://127.0.0.1:8545
cast rpc evm_mine --rpc-url http://127.0.0.1:8545
```

If a step reverts, MetaMask shows the contract's message. Every message is listed under its function in the
[Contract reference](./CONTRACT_REFERENCE.md).

## 4. Deploy to Sepolia

This uses the same `Deploy.s.sol` as the local deployment above, signed from an encrypted Foundry keystore instead of a
raw key.

You need: Sepolia ETH from a faucet, a Sepolia RPC URL (Alchemy, Infura or a public node), and optionally an Etherscan API
key for source verification.

```bash
# one time: store your key in an encrypted keystore, not in a file or env var
cast wallet import deployer --interactive

cd contracts
forge script script/Deploy.s.sol:Deploy \
  --rpc-url $SEPOLIA_RPC_URL --account deployer --broadcast \
  --verify --etherscan-api-key $ETHERSCAN_API_KEY
```

Then:

1. Put the address in `frontend/.env` (`VITE_CONTRACT_ADDRESS`) and, if you use the API, `backend/.env` (`CONTRACT_ADDRESS`, plus
   a Sepolia `RPC_URL`).
2. Add the verified-contract Etherscan link and address to the top of the README. A reviewer can then read the code that is
   actually running.
3. Pick the windows deliberately. A live demo wants `VOTING_PERIOD=300 CHALLENGE_WINDOW=180 QUORUM_VOTES=2`; anything people
   might actually use wants the defaults. They are immutable once deployed.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `forge test`: *Unable to resolve imports… forge-std* | The submodule is missing. Run `git submodule update --init`. |
| Browser console: *VITE_CONTRACT_ADDRESS is not set* | Create `frontend/.env` from `.env.example` and restart `npm run dev` (Vite reads env at startup). |
| Backend exits with *CONTRACT_ADDRESS must be set to a valid address* | Set it in `backend/.env`. The config is validated at startup on purpose. |
| MetaMask transactions fail or hang after restarting Anvil | MetaMask caches nonces from the old chain. Settings → Advanced → clear activity tab data (wording varies by version). |
| Calls fail with *could not decode result* | The address in `.env` isn't a `CampaignManager` on the network MetaMask is using. Check the chain id and address. |
| *Donated after proposal was created* when voting | Your latest donation to this campaign is newer than the proposal. This stops votes being bought after the fact. Donate earlier, or vote on a later proposal. |
| *Voting period has not ended yet* when executing | Wait, or on a local chain move the clock (see step 3). |
| *Challenge window closed* | Challenges are only accepted during the first `challengeWindow` seconds after a proposal is created. |
| *Insufficient stake* when requesting a withdrawal | The NGO needs free stake of 10 % of the amount. Deposit more first. |
| *NGO cannot vote on its own proposal* | By design. Vote from a different account. |
