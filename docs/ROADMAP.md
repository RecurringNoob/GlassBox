# Roadmap

What is deliberately **not** built yet, roughly in order of how much it would improve the project. Nothing here is
promised; it is an honest list of the next steps and why each matters.

## Security and trust

- **Sybil resistance.** The biggest open problem: quadratic voting only works with one identity per person, and wallets are
  free ([details](./SECURITY.md#known-limitations-and-trust-assumptions)). Options: proof-of-personhood (for example World ID
  or BrightID), verified donors, or conviction/time-weighted voting that makes splitting less profitable.
- **Independent audit and formal verification.** The contract has been self-reviewed with tests, fuzzing and mutation
  testing. A third-party audit, or specification checking with a tool such as Certora or Halmos, would be the next level of
  assurance.
- **NGO verification.** Today anyone can create a campaign. A registry of verified NGOs (or attestations) would let donors
  filter out impostors.
- **Vote snapshots.** Replace the "late donors can't vote" timestamp guard with checkpointed balances so donors can top up
  freely ([the trade-off](./DESIGN_DECISIONS.md#4-block-late-donors-with-a-timestamp-rather-than-snapshots)).

## Product

- **Proposal browsing in the UI.** Proposals are currently looked up by id on the admin page. Add a per-campaign proposal list
  with live tallies, deadlines and the proof document.
- **Proof handling.** Upload to IPFS from the UI, and show the document inline instead of asking for a CID.
- **Partial or milestone-based releases.** Pay an approved amount in tranches tied to milestones.
- **Refunds.** Let donors reclaim funds from an abandoned or closed campaign.

## Engineering

- **Event indexing.** Replace the backend's loop-over-ids with an indexer (a subgraph or a small event listener) so listing
  scales.
- **Frontend tests.** Component tests, and end-to-end tests against a local Anvil chain with a scripted wallet.
- **Gas profiling.** Add gas snapshots to CI to catch regressions, then optimise storage layout and loops.
- **Per-campaign escrows.** A factory deploying one minimal escrow per campaign would isolate campaigns completely, at the
  cost of gas ([discussion](./DESIGN_DECISIONS.md#1-one-pooled-contract-with-per-campaign-accounting)).
- **Upgrade path.** The contract is immutable on purpose; a documented migration process for a new version would make that
  practical.
