# Testing

The contract holds other people's money, so most of the testing effort goes there. This page explains what each kind of test
proves and how to reproduce every number quoted in the README.

**On this page:** [Overview](#overview) · [Running the tests](#running-the-tests) · [Contract tests](#contract-tests) ·
[Property-based tests](#property-based-tests) · [Mutation testing](#mutation-testing) · [Coverage](#coverage) ·
[Backend and tooling](#backend-and-tooling) · [What CI runs](#what-ci-runs) · [What is not covered](#what-is-not-covered)

## Overview

| Layer | Tool | Where | What it proves |
|---|---|---|---|
| Unit and regression | Foundry | [`CampaignManager.t.sol`](../contracts/test/CampaignManager.t.sol) | every function, every revert path, and a test for each bug found in review |
| Reentrancy and hostile receivers | Foundry | same file, [`helpers/Actors.sol`](../contracts/test/helpers/Actors.sol) | a malicious NGO can't be paid twice or block settlement |
| Fuzz | Foundry | `FuzzTests` | voting-power maths holds for arbitrary inputs |
| Stateful invariants | Foundry | [`Invariants.t.sol`](../contracts/test/Invariants.t.sol) | ETH accounting is exact after *any* sequence of actions |
| Worked example | Foundry | [`WorkedExample.t.sol`](../contracts/test/WorkedExample.t.sol) | the README walkthrough matches the contract |
| Deployment | Foundry | [`Deploy.t.sol`](../contracts/test/Deploy.t.sol) | the deploy script uses the right defaults and honours overrides |
| **Mutation** | [`tools/mutation_test.py`](../tools/mutation_test.py) | whole contract suite | the tests above would actually *fail* if a known bug came back |
| Backend | Vitest + Supertest | [`backend/src/__tests__`](../backend/src/__tests__) | validation, caching, error handling, and that no write routes exist |
| ABI sync | [`check-abi.mjs`](../frontend/scripts/check-abi.mjs) | CI | frontend and backend ABIs match the compiled contract |
| Docs sync | [`tools/`](../tools) | CI | the contract reference is current and every doc link resolves |

## Running the tests

```bash
cd contracts
forge test                               # everything (60 tests)
forge test --match-test test_vote -vv    # one area, with logs
FOUNDRY_PROFILE=ci forge test            # the heavier CI run (2000 fuzz runs, 1024 x 64 invariant sequences)

cd ../backend && npm ci && npm test      # 28 tests

cd .. && python3 tools/mutation_test.py  # 17 mutants, a few minutes; needs forge on PATH
node tools/check-links.mjs               # docs links
node tools/gen-contract-reference.mjs --check   # needs `forge build` first
```

## Contract tests

The suite is organised by behaviour rather than by function: `CampaignTests`, `StakingTests`, `ProposalTests`, `VotingTests`,
`ChallengeTests`, `ExecutionTests` and `QuorumBoundaryTests`.

**Every bug found in the [security review](./SECURITY.md) has a regression test** that failed against the original contract.
For example `DrainRegressionTest` replays the rug-pull and asserts it now reverts, and
`test_quorumNotMet_unwindsInsteadOfLockingFunds` asserts the settlement that used to revert forever now succeeds.

**Hostile counterparties** are real contracts in [`helpers/Actors.sol`](../contracts/test/helpers/Actors.sol): a receiver that
refuses ETH (to test the pull-payment fallback) and an NGO that tries to re-enter `executeProposal` and `withdrawPending` the
moment it is paid.

## Property-based tests

### Fuzz tests

| Property | Meaning |
|---|---|
| `testFuzz_sqrtIsExactFloor` | for any `x`, `r*r <= x < (r+1)*(r+1)` where `r = sqrt(x)` |
| `testFuzz_votingPowerIsMonotonicAndCapped` | donating more never lowers your power, and power never exceeds the cap |
| `testFuzz_halvingDonationDoesNotHalveVotes` | doubling a (sub-cap) donation less than doubles power |

### Stateful invariants

Foundry calls a *handler* with random sequences of actions (donate, propose, vote, challenge, execute, withdraw, advance time),
and after **every** call checks:

| Invariant | In words |
|---|---|
| `invariant_balanceEqualsLiabilities` | the contract's ETH balance equals exactly what it owes: campaign pools + free stakes + pending payouts + collateral and challenge stakes locked in live proposals. `<` would mean someone can't be paid; `>` means ETH nobody can ever claim. |
| `invariant_withdrawnAndReservedNeverExceedPool` | for every campaign, `withdrawn + reserved <= raised + slashed`. This is the "an NGO can never take more than it raised" property. |
| `invariant_reservedMatchesLiveProposals` | each campaign's `reserved` equals the sum of its unsettled proposals. |

Random calls alone rarely assemble a complete settlement (several donors, a proposal, a challenge, enough votes, the deadline,
then execution). So the handler also has a **guided cycle** that does exactly that on purpose, with bits of a random number
choosing the scenario. Counters record what was reached; run `forge test --match-contract InvariantTests -vv` to see, for
example:

```
approved / rejected / expired: 7 7 10
  of which challenged:         5 2 7
```

## Mutation testing

Coverage shows which lines *ran*, not whether the tests would notice if they were wrong. Mutation testing checks that
directly: [`tools/mutation_test.py`](../tools/mutation_test.py) re-introduces one bug at a time into the contract and runs the
whole suite. A mutant is **killed** if any test fails, and **survives** if everything still passes, meaning there is a gap.

All 17 are killed. The "caught by" column names one test that fails for that mutant.

![Terminal output of tools/mutation_test.py: all 17 mutants killed, 0 survived](images/mutation-testing.png)

| # | The bug re-introduced | Caught by (example) |
|---|---|---|
| 1 | withdrawn funds not subtracted from what's available (the original rug-pull) | `test_cannotWithdrawSameFundsTwice` |
| 2 | quorum miss doesn't return the NGO's collateral | `test_quorumNotMet_unwindsInsteadOfLockingFunds`, `invariant_balanceEqualsLiabilities` |
| 3 | forfeited challenger stake dropped on approval | `test_approved_challengerForfeitsStakeToNgo`, `invariant_balanceEqualsLiabilities` |
| 4 | unchallenged slash not returned to the pool | `test_rejectedUnchallenged_slashGoesBackToCampaignPool`, `invariant_balanceEqualsLiabilities` |
| 5 | vote cap in the wrong units (the original wei bug) | `test_bigDonorsGetMoreVotesThanSmallOnes_untilTheCap` (+13 more) |
| 6 | NGO may vote on its own proposal | `test_ngoCannotVoteEvenAfterSelfDonating` |
| 7 | votes can be bought after a proposal exists | `test_cannotBuyVoteAfterProposalCreated` |
| 8 | reservation not released on settlement | `invariant_reservedMatchesLiveProposals` |
| 9 | executed flag never set | `invariant_balanceEqualsLiabilities` |
| 10 | challenge stake requirement removed | `test_challenge_reverts` |
| 11 | a tie counts as approval | `test_tieIsRejected_exact` |
| 12 | failed payout reverts instead of falling back | `test_hostileNgo_cannotBlockExecution_andClaimsViaPull` |
| 13 | quorum off by one (`<` becomes `<=`) | `test_exactlyAtQuorumCounts` |
| 14 | challenge window one second short | `test_challenge_windowCloses` |
| 15 | voting open at the deadline | `test_vote_reverts` |
| 16 | settlement only after the deadline, not at it | `test_approved_paysNgoAndReturnsCollateral` (+14 more) |
| 17 | whale cap removed | `test_bigDonorsGetMoreVotesThanSmallOnes_untilTheCap` |

```bash
python3 tools/mutation_test.py          # all of them
python3 tools/mutation_test.py 13       # just one
```

The script always restores the original contract, and reports a mutant as `STALE` if the source it targets has changed, so it
can't silently stop testing anything.

### What mutation testing found

Two real gaps in this project's own tests, both now fixed:

1. **The exact quorum boundary was untested.** Mutant 13 (`<` to `<=`) survived: no test had a tally *exactly* equal to the
   quorum. `QuorumBoundaryTests` now checks that exactly the quorum counts, and that one raw unit below expires.
2. **The invariant fuzzer was weaker than assumed.** Mutants 3 and 4 were killed by unit tests only, not by the balance
   invariant, because random calls rarely reached "challenged proposal gets approved". That is why the handler has the guided
   cycle. After adding it, the balance invariant **alone** kills mutants 2, 3 and 4.

## Coverage

![Terminal output: forge test --summary and forge coverage, with 100 percent coverage](images/tests-and-coverage.png)

`forge coverage --no-match-coverage "test|script|lib"` reports **100 %** of lines, statements, branches and functions of
`CampaignManager.sol`. Treat that as a floor, not a result: the original contract also reported ~93 % line coverage while
containing a fund-draining bug (its *branch* coverage was 48.6 %). The invariants and mutation testing above are what carry
the weight.

## Backend and tooling

- **Backend (Vitest):** the TTL cache (expiry, concurrent de-duplication, never caching failures), config validation, input
  validation, 404 and 400 handling, that upstream error details are not leaked, and a group of tests asserting that **write
  routes do not exist** (`POST /vote`, `/donate`, `/stake`, ...) and that CORS allows `GET` only.
- **ABI sync:** [`check-abi.mjs`](../frontend/scripts/check-abi.mjs) parses the hand-written ABIs in the frontend and backend and
  checks every function and event exists in the compiled contract with identical input and output types.
- **Docs sync:** [`tools/gen-contract-reference.mjs`](../tools/gen-contract-reference.mjs) regenerates the
  [contract reference](./CONTRACT_REFERENCE.md); in `--check` mode CI fails if the committed file is stale.
  [`tools/check-links.mjs`](../tools/check-links.mjs) fails on any broken relative link or anchor.

## What CI runs

| Workflow / job | Runs |
|---|---|
| **CI** / `contracts` | `forge fmt --check`, `forge build --sizes`, `forge test` (CI profile), coverage summary |
| **CI** / `sync` | ABI check, contract-reference `--check`, link check |
| **CI** / `frontend` | `npm ci`, lint, typecheck and build |
| **CI** / `backend` | `npm ci`, typecheck, tests, build |
| **Mutation testing** (weekly and on demand) | `tools/mutation_test.py`, all 17 mutants |

## What is not covered

- **The UI.** The frontend is linted, type-checked and built, but has no component or end-to-end tests.
- **Gas.** There are no gas snapshots or optimisation tests.
- **Formal verification** and an **independent audit**. See [Security](./SECURITY.md).
- **Live networks.** Tests run on Foundry's in-memory chain; the deploy script has also been run against a local Anvil node,
  not a public testnet in CI.
