# GlassBox contracts

Foundry project. Solidity 0.8.28, EVM `cancun`.

```bash
git submodule update --init      # forge-std (skip if you cloned with --recurse-submodules)
forge build
forge test                       # 55 tests: unit, reentrancy, fuzz, stateful invariants
forge coverage --no-match-coverage "test|script|lib"
FOUNDRY_PROFILE=ci forge test    # 2000 fuzz runs, 512 x 128 invariant sequences
forge fmt
```

## Layout

| Path | Purpose |
|------|---------|
| `contracts/CampaignManager.sol` | The DAO contract the app uses |
| `contracts/CharityPlatform.sol` | Simple crowdfunding baseline (no governance), kept for comparison |
| `test/CampaignManager.t.sol` | Unit and regression tests (one per audited bug) + fuzz tests |
| `test/Invariants.t.sol` | Stateful fuzzing: `balance == liabilities`, no over-withdrawal |
| `test/helpers/Actors.sol` | Test harness, ETH-rejecting receiver, re-entrant NGO |
| `script/Deploy.s.sol` | Deployment (env-configurable windows) |

## Deploy

```bash
cast wallet import deployer --interactive       # store the key in an encrypted keystore
forge script script/Deploy.s.sol:Deploy \
  --rpc-url $SEPOLIA_RPC_URL --account deployer --broadcast \
  --verify --etherscan-api-key $ETHERSCAN_API_KEY
```

Short windows for a live demo: prefix with `VOTING_PERIOD=300 CHALLENGE_WINDOW=180 QUORUM_VOTES=2`.

See [`docs/SECURITY.md`](../docs/SECURITY.md) and [`docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md).
