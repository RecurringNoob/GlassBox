# Design decisions

Each entry records what was decided, what else was considered, and what the choice costs. Most were made during the
[security review](./SECURITY.md), where a simple version of the design turned out to be exploitable.

| # | Decision | Status |
|---|---|---|
| [1](#1-one-pooled-contract-with-per-campaign-accounting) | One pooled contract with per-campaign accounting | Accepted |
| [2](#2-reserve-funds-when-a-proposal-is-created) | Reserve funds when a proposal is created | Accepted |
| [3](#3-quadratic-voting-on-wei-with-a-cap) | Quadratic voting on wei, with a cap | Accepted, with a known limitation |
| [4](#4-block-late-donors-with-a-timestamp-rather-than-snapshots) | Block late donors with a timestamp, not snapshots | Accepted |
| [5](#5-a-missed-quorum-unwinds-instead-of-punishing) | A missed quorum unwinds instead of punishing | Accepted |
| [6](#6-where-slashed-and-forfeited-stakes-go) | Where slashed and forfeited stakes go | Accepted |
| [7](#7-a-challenge-must-match-the-ngos-collateral) | A challenge must match the NGO's collateral | Accepted |
| [8](#8-push-payments-with-a-pull-fallback) | Push payments with a pull fallback | Accepted |
| [9](#9-immutable-parameters-no-admin) | Immutable parameters, no admin | Accepted |
| [10](#10-a-read-only-backend) | A read-only backend | Accepted |
| [11](#11-foundry-as-the-only-contract-toolchain) | Foundry as the only contract toolchain | Accepted |

---

## 1. One pooled contract with per-campaign accounting

**Context.** All campaigns' ETH has to live somewhere. The original contract held it in one balance but only tracked
`raised` per campaign, so nothing stopped one campaign withdrawing another's money.

**Decision.** Keep a single contract and track `withdrawn`, `reserved` and `slashed` per campaign, enforcing
`withdrawn + reserved <= raised + slashed`.

**Alternatives.**
- *One escrow contract per campaign (factory + clones).* Strongest isolation: a bug in the accounting of one can't touch
  another. Costs more gas per campaign and a more complex deployment and frontend.
- *Pull-based vaults per campaign.* Similar trade-off.

**Consequences.** Cheap and simple, but the safety of every campaign depends on the accounting being right, which is why it is
checked by an invariant test (`balance == everything owed`) rather than by inspection alone.

## 2. Reserve funds when a proposal is created

**Context.** An NGO can file several proposals. Checking each against `raised` independently lets them add up to more than the
campaign holds, and lets the same funds be withdrawn repeatedly.

**Decision.** `createProposal` moves the requested amount into `campaignReserved`, and a new proposal may only claim
`raised + slashed - withdrawn - reserved`. Settlement releases the reservation, then either pays it out or returns it.

**Alternatives.** Check only at execution time. That allows many proposals to be *approved* and then only some to be payable,
which is a worse failure for the NGO and for voters.

**Consequences.** Funds under a live proposal can't back another one. An NGO with a stuck proposal waits for its deadline.

## 3. Quadratic voting on wei, with a cap

**Context.** Donors vote, and a proportional scheme (one wei, one vote) lets one wealthy donor decide everything.

**Decision.** Power is `floor(sqrt(total donated in wei))`, capped at `10 * 1e9`. Because `sqrt(1 ether) = 1e9`, a 1 ETH donor has
`1e9` raw units, which is displayed as 1 whole vote; 100 ETH reaches the cap of 10 votes.

**Why wei.** The original took the square root on wei but compared it with a cap written in whole votes (`10`), so the cap was
reached at 101 wei and *every* donor had identical power. The cap must be in the same units as the square root.

**Alternatives.**
- *Linear voting.* Simplest, but plutocratic.
- *One address, one vote.* Trivially Sybil-able and ignores how much someone gave.
- *Conviction or time-weighted voting.* Better against short-term vote buying; more complex.

**Consequences, the known limitation.** Quadratic voting only works if each person has one identity. On an open chain,
splitting 100 ETH across 100 wallets gives 100 votes instead of 10. The contract does not and cannot prevent this; a test pins the
behaviour so it stays visible ([Security](./SECURITY.md#known-limitations-and-trust-assumptions)). Closing it needs an identity
layer (see the [roadmap](./ROADMAP.md)).

## 4. Block late donors with a timestamp rather than snapshots

**Context.** Power was read at vote time, so anyone could donate after a proposal appeared and immediately vote on it.

**Decision.** Record `lastDonationAt[campaign][donor]`. A donor may vote only if that is strictly earlier than the proposal's
`createdAt`.

**Alternatives.** A proper snapshot (ERC-20Votes-style checkpoints) preserves everyone's power at proposal time and lets
people top up freely. It needs per-donor checkpoint arrays and more gas on every donation.

**Consequences.** One user-visible quirk: **topping up after a proposal is created forfeits your vote on that proposal** (not
on later ones). It is conservative and cheap. Checkpoints are the upgrade if this becomes a problem.

## 5. A missed quorum unwinds instead of punishing

**Context.** The original reverted when quorum wasn't met. That also rolled back `executed = true`, so the proposal could never
be settled and the NGO's collateral was locked forever.

**Decision.** A missed quorum is an *expiry*, not a verdict: the reservation is released, the NGO's collateral is returned and
any challenger is refunded. The NGO may simply try again.

**Alternatives.** Slash on a missed quorum. That punishes an NGO for donors being inactive, which is the donors' failure and
not evidence of fraud.

**Consequences.** An NGO can re-file indefinitely. The cost is gas and the 10 % collateral being locked meanwhile.

## 6. Where slashed and forfeited stakes go

Every outcome must distribute every wei; otherwise ETH is stranded.

| Money | Goes to | Why |
|---|---|---|
| NGO collateral, rejected and **challenged** | the challenger | rewards the person who flagged it, which is the incentive to challenge |
| NGO collateral, rejected and **unchallenged** | back into the campaign pool | stays with the cause under donor control |
| Challenger stake, proposal **approved** | the NGO | compensates the NGO for a wrong accusation and makes griefing costly |
| Challenger stake, **quorum missed** | back to the challenger | no verdict was reached |

**Alternatives for the unchallenged slash.** Burn it (needs a burn address and removes value from the cause), send it to a
treasury (there is no admin or treasury), or split it among voters (more code and more edge cases).

**Consequences.** Returning an unchallenged slash to the pool means a rejected NGO could later be paid it back through a
donor-approved proposal. The NGO loses *control* of it, and donors decide, which was judged acceptable.

## 7. A challenge must match the NGO's collateral

**Context.** The original accepted a challenge with any stake. A 1 wei challenge fills the single challenge slot, so an honest
challenger can't use it.

**Decision.** `msg.value >= proposal.stakeAmount`. A challenger risks as much as the NGO.

**Consequences.** Challenging has a real price, which also deters spam. It raises the bar for honest challengers on large
proposals; the match could be made a fraction if that proves too high.

## 8. Push payments with a pull fallback

**Context.** Paying a recipient contract that reverts would make `executeProposal` revert, and a hostile NGO or challenger could
make a proposal impossible to settle.

**Decision.** Try to send; if the call fails, credit `pendingWithdrawals[recipient]` and let them call `withdrawPending()`.
All state changes happen before any external call (checks-effects-interactions), and a test with a re-entrant NGO confirms it
cannot be paid twice.

**Alternatives.** Pure pull payments for everyone is the most robust but makes every payout a second transaction; pure push is
simplest and has the denial-of-service problem above.

**Consequences.** Honest EOAs are paid immediately. Only recipients that refuse ETH need the extra step.

## 9. Immutable parameters, no admin

**Decision.** `votingPeriod`, `challengeWindow` and `quorum` are constructor arguments and immutable. There is no owner, no
pause switch and no proxy.

**Why.** For a contract that exists so that *nobody* can move donors' money, an admin key would be the largest remaining
trust assumption. Making the windows constructor arguments (they were hardcoded to 5 minutes, left over from testing) lets a
demo and a real deployment differ without a code change.

**Alternatives.** Governance-changeable parameters, or an upgradeable proxy.

**Consequences.** A bug can't be patched in place: a fix means a new deployment and a migration. That is the price of having
no one who can interfere.

## 10. A read-only backend

**Context.** The original backend held a private key and exposed unauthenticated `POST /vote`, `/donate`, `/execute` and
`/stake` routes that signed transactions with it. Anyone who could reach the server could spend that wallet. The frontend
never called them.

**Decision.** Remove the key and every write route. What remains is a `GET`-only API that caches reads, validates input and hides
upstream errors ([API](./API.md)).

**Alternatives.** Add authentication to the write routes. That would still make a server a custodian of a signing key, for a
feature the UI doesn't use.

**Consequences.** All writes go through the user's own wallet. The cost is that the backend can't do anything on a user's behalf.

## 11. Foundry as the only contract toolchain

**Context.** The repo carried both Foundry and Hardhat. The Hardhat setup didn't work (`hardhat compile` failed: ESM-only
project, a plugin required but not installed, no deploy scripts).

**Decision.** Foundry only, including deployment (`script/Deploy.s.sol`), which is itself tested.

**Consequences.** One toolchain to learn and maintain. Fuzzing, invariants and coverage come built in.
