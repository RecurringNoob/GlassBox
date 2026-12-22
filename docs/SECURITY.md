# Security review

`CampaignManager.sol` holds donors' ETH, so it was reviewed adversarially. This document records the threat model, what was
found, how each issue was **proven** (not just suspected), how it was fixed, and what is still out of scope.

> **Status:** self-reviewed with tests, fuzzing, invariants and mutation testing. It has **not** had an
> independent audit and must not be used with real funds.

## Threat model

**Assets.** Donors' ETH held by the contract; NGO collateral; challenger stakes.

**Actors and what each may try.**

| Actor | Goal | Examples considered |
|---|---|---|
| Malicious NGO | take funds it hasn't earned | withdraw its pool repeatedly, drain other campaigns, vote for itself, pay itself via many wallets, refuse ETH to block settlement, re-enter during payout |
| Malicious donor | swing a vote | donate after a proposal exists, split one donation across wallets |
| Malicious challenger | grief or profit | 1-wei challenges to block the slot, a contract that rejects ETH |
| Anyone | break accounting | call functions in odd orders, at boundary times, with extreme values |

**Trusted:** the EVM and Solidity compiler. **Not trusted:** every caller, including the NGO and the donors.

**Out of scope:** the content behind an IPFS proof CID (nothing on-chain can verify it), real-world identity of NGOs, front-running
by block builders, and key management of users' wallets.

## Method

1. **Exploit first.** Each suspected issue was written as an executable test against the *original* contract and had to pass
   (i.e. the exploit worked) before any fix was written.
2. **Fix, then invert.** Each exploit became a regression test asserting the safe behaviour.
3. **Invariants.** A stateful fuzz test ([`Invariants.t.sol`](../contracts/test/Invariants.t.sol)) fires random sequences of
   donations, proposals, votes, challenges, executions, withdrawals and time jumps, and after every call checks that
   `contract balance == everything owed to anyone`. That single equality catches both insolvency and ETH stranded forever. A
   *guided* handler action assembles complete settlement cycles on purpose, because purely random calls rarely reach them.
4. **Mutation testing.** Known bugs are re-introduced into the fixed contract one at a time
   ([`tools/mutation_test.py`](../tools/mutation_test.py)); the suite must fail for each. **All 17 mutants are killed**: the
   original bugs plus boundary-condition mutants (`<` vs `<=` on deadlines, ties, the exact quorum).

Mutation testing also found two gaps in the project's own tests, now fixed: the exact-quorum boundary was untested, and the
invariant fuzzer initially did not reach "challenged proposal gets approved" or "unchallenged proposal gets rejected", so
those stranded-funds mutants were being caught only by unit tests. Details in [Testing](./TESTING.md#what-mutation-testing-found).

## Findings (all in the original contract, all fixed)

| # | Severity | Finding | Fix | Regression test |
|---|----------|---------|-----|-----------------|
| 1 | **Critical** | **Rug pull.** No cumulative accounting: an NGO could file unlimited proposals for its campaign's full `raised` amount, paid out of the shared ETH pool, i.e. from *other campaigns'* donors. A PoC with a 1 ETH self-funded campaign withdrew 10 ETH. It could also vote for itself, so no donor was needed. | Per-campaign `withdrawn` / `reserved` accounting; a proposal may only claim `raised + slashed - withdrawn - reserved`; NGO cannot vote on its own proposals. | `DrainRegressionTest`, `test_cannotWithdrawSameFundsTwice`, `test_cannotRequestMoreThanRaisedAcrossProposals` |
| 2 | **High** | **Voting was not quadratic.** `sqrt` was taken on the amount in *wei* and then capped at 10, so the cap was hit at 101 wei: every donor had exactly 10 votes, and one 101-wei donor alone met the quorum of 5. The docs claimed "100 ETH = 10 votes". | Power is `sqrt(wei)` with the cap expressed in the same units: 1 ETH = 1 vote, 4 ETH = 2, 100 ETH = 10 (cap). | `test_votingPowerIsQuadraticInDonationSize`, `test_bigDonorsGetMoreVotesThanSmallOnes_untilTheCap`, fuzz tests |
| 3 | **Medium** | **Quorum miss locked funds.** `executeProposal` reverted when quorum was not met, which also rolled back `executed = true`, so the proposal could never be settled and the NGO's 10 % collateral was locked permanently. | Quorum miss now unwinds cleanly: collateral returned, reservation released, challenger refunded. | `test_quorumNotMet_unwindsInsteadOfLockingFunds` |
| 4 | **Medium** | **ETH stranded forever.** No `withdrawStake` existed; slashed collateral on an unchallenged rejection and the challenger's stake on a passing proposal were credited to nobody. | `withdrawStake`; every outcome now distributes every wei (see outcome table in `ARCHITECTURE.md`). | `invariant_balanceEqualsLiabilities` |
| 5 | **Medium** | **Votes could be bought after the fact.** Voting power was read at vote time, so anyone could donate *after* a proposal was created and vote on it. | A donor whose latest donation is not strictly older than the proposal cannot vote on it. | `test_cannotBuyVoteAfterProposalCreated` |
| 6 | **Medium** | **Settlement DoS.** A challenger (or NGO) contract that reverts on receiving ETH made `executeProposal` revert forever. | Push payment with pull-payment fallback (`pendingWithdrawals` / `withdrawPending`). | `test_hostileNgo_cannotBlockExecution_andClaimsViaPull` |
| 7 | **Low** | **1-wei challenges.** Anyone could block the single challenge slot by staking 1 wei. | A challenge must stake at least as much as the NGO's locked collateral. | `test_challenge_reverts` |
| 8 | **Low** | **Code and docs disagreed.** Voting period was hardcoded to 5 minutes (a leftover from demo testing) while docs said 3 days / 24 h. | `votingPeriod`, `challengeWindow`, `quorum` are constructor parameters; `script/Deploy.s.sol` defaults to 3 days / 1 day. | `test_timingMatchesConfiguration`, `DeployTest` |
| 9 | **High** | **Backend held a signing key behind open endpoints.** `POST /vote`, `/donate`, `/execute`, `/stake` signed with one server-side `PRIVATE_KEY` with no authentication, so anyone able to reach the server could spend that wallet. The frontend never used them. | Backend is now read-only: no key, `GET` only. | `backend/src/__tests__/api.test.ts` ("this server is read-only") |

Smaller reliability fixes: `Campaign.active` could never become `false` (dead code), so `closeCampaign` was added;
`proposalCount()` was missing, so proposals could not be listed; proposals now require a non-empty proof CID.

## Known limitations and trust assumptions

These are deliberate scope boundaries, not oversights. Several are pinned by a test so they stay visible.

- **Sybil attacks on quadratic voting.** Quadratic voting only works with one-person-one-identity. On an open chain,
  one person can split a donation across many wallets (100 ETH from one wallet = 10 votes; 100 wallets x 1 ETH = 100
  votes). See `test_knownLimitation_sybilSplittingMultipliesPower`. Mitigating this needs an identity layer
  (proof-of-personhood, KYC'd donors, or conviction/time-weighted voting).
- **An NGO can still control its own vote with enough wallets**, but it can now only ever withdraw funds raised by *its own*
  campaign, never other campaigns' (finding 1).
- **Top-ups forfeit the vote on in-flight proposals.** Donating again after a proposal is created removes that donor's vote on
  that proposal (a conservative guard against finding 5).
- **No identity or verification of NGOs.** Anyone can create a campaign. Proof CIDs are not validated on-chain, and IPFS content
  can be unpinned.
- **Timestamps.** Windows use `block.timestamp`; validator drift (seconds) is irrelevant against hours/days, but would matter
  for very short windows.
- **Frontend is untested** beyond lint, typecheck and build; it has no automated UI tests.
- **No independent audit, no formal verification.**
