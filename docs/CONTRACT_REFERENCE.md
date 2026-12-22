<!-- GENERATED FILE: do not edit by hand. Source: tools/gen-contract-reference.mjs (run after `forge build`). -->

# Contract reference: `CampaignManager`

This page is generated from the compiled ABI, the NatSpec comments and the `require` / `emit` statements in
[`CampaignManager.sol`](../contracts/contracts/CampaignManager.sol), so it always matches the code. CI fails if it is stale.

**Contents:** [Units](#units-and-conventions) · [Constructor](#constructor) · [Functions](#functions) · [Public getters](#public-getters) · [Events](#events)

## Units and conventions

- **ETH amounts are in wei** (1 ETH = 10^18 wei) everywhere on-chain.
- **Votes are raw integers scaled by `VOTE_SCALE` (10^9).** One whole vote is `1e9` raw units, so a 1 ETH donor has `1e9` and a 4 ETH donor `2e9`.
- **Campaign ids start at 1; proposal ids start at 0.**
- **Time is unix seconds** (`block.timestamp`).
- Every revert uses a string message, listed below under each function.

## Constructor

```solidity
constructor(uint256 _votingPeriod, uint256 _challengeWindow, uint256 _quorumVotes)
```

Parameters are immutable once deployed.

| Parameter | Type | Description |
|---|---|---|
| `_votingPeriod` | `uint256` | seconds donors have to vote (e.g. 3 days; 5 minutes for a live demo) |
| `_challengeWindow` | `uint256` | seconds after creation during which a proposal can be challenged |
| `_quorumVotes` | `uint256` | minimum total votes, in whole votes (1 vote = a 1 ETH donation) |

**Reverts:**
- `"Voting period must be > 0"`
- `"Challenge window must be < voting period"`
- `"Quorum must be > 0"`

## Functions

### Campaigns

#### `createCampaign`

```solidity
function createCampaign(string _title, uint256 _goal) external
```

Create a fundraising campaign. The caller becomes its NGO.

| Parameter | Type | Description |
|---|---|---|
| `_title` | `string` | Human-readable title; must be non-empty. |
| `_goal` | `uint256` | Fundraising goal in wei; must be > 0. Informational: donations are not capped at the goal. |

**Reverts:** `"Title cannot be empty"` · `"Goal must be greater than 0"`

**Emits:** [`CampaignCreated`](#campaigncreated)

#### `donate`

```solidity
function donate(uint256 _campaignId) external payable
```

Donate ETH to a campaign. Donating gives the sender voting power on that campaign's proposals.

> Send ETH with the call (`msg.value`).

| Parameter | Type | Description |
|---|---|---|
| `_campaignId` | `uint256` | Id of an existing, active campaign. |

**Reverts:** `"Invalid campaign ID"` · `"Donation amount must be greater than 0"` · `"Campaign is no longer active"`

**Emits:** [`DonationReceived`](#donationreceived)

#### `closeCampaign`

```solidity
function closeCampaign(uint256 _campaignId) external
```

Stop accepting donations. Only the campaign's NGO may call this.

Raised funds stay in the pool and can still be requested through proposals.

| Parameter | Type | Description |
|---|---|---|
| `_campaignId` | `uint256` | Id of an existing, active campaign. |

**Reverts:** `"Invalid campaign ID"` · `"Only the campaign creator can close it"` · `"Campaign is already closed"`

**Emits:** [`CampaignClosed`](#campaignclosed)

#### `getCampaign`

```solidity
function getCampaign(uint256 _campaignId) external view returns (address ngo, string title, uint256 goal, uint256 raised, bool active)
```

Read a campaign's details.

| Parameter | Type | Description |
|---|---|---|
| `_campaignId` | `uint256` | Id of an existing campaign. |

| Returns | Type | Description |
|---|---|---|
| `ngo` | `address` | Address of the NGO that owns the campaign. |
| `title` | `string` | The campaign title. |
| `goal` | `uint256` | Fundraising goal in wei. |
| `raised` | `uint256` | Total wei donated so far. |
| `active` | `bool` | False once the NGO has closed the campaign to new donations. |

**Reverts:** `"Invalid campaign ID"`

#### `getDonation`

```solidity
function getDonation(uint256 _campaignId, address _user) external view returns (uint256)
```

Total wei a donor has given to a campaign.

| Parameter | Type | Description |
|---|---|---|
| `_campaignId` | `uint256` | Id of an existing campaign. |
| `_user` | `address` | The donor; must not be the zero address. |

| Returns | Type | Description |
|---|---|---|
| (unnamed) | `uint256` | Total donated by `_user`, in wei. |

**Reverts:** `"Invalid campaign ID"` · `"Invalid user address"`

#### `availableFunds`

```solidity
function availableFunds(uint256 _campaignId) external view returns (uint256)
```

Wei in the campaign's pool that no proposal has claimed yet (raised + slashed - withdrawn - reserved).

| Parameter | Type | Description |
|---|---|---|
| `_campaignId` | `uint256` | Id of a campaign. |

| Returns | Type | Description |
|---|---|---|
| (unnamed) | `uint256` | Wei that can still be requested in a new proposal. |

### Staking and payouts

#### `depositStake`

```solidity
function depositStake() external payable
```

Deposit ETH as collateral for future proposals. Any address may deposit; NGOs need it to create proposals.

Collateral is locked per proposal and withdrawable with withdrawStake() when free.

> Send ETH with the call (`msg.value`).

**Reverts:** `"Stake must be greater than 0"`

**Emits:** [`StakeDeposited`](#stakedeposited)

#### `withdrawStake`

```solidity
function withdrawStake(uint256 _amount) external
```

Withdraw collateral that is not locked in a live proposal.

| Parameter | Type | Description |
|---|---|---|
| `_amount` | `uint256` | Wei to withdraw; must be > 0 and <= the caller's free stake. |

**Reverts:** `"Amount must be greater than 0"` · `"Insufficient free stake"` · `"ETH transfer failed"`

**Emits:** [`StakeWithdrawn`](#stakewithdrawn)

#### `withdrawPending`

```solidity
function withdrawPending() external
```

Claim payouts that could not be pushed to you during executeProposal().

**Reverts:** `"Nothing to withdraw"` · `"ETH transfer failed"`

**Emits:** [`PendingWithdrawn`](#pendingwithdrawn)

### Proposals

#### `createProposal`

```solidity
function createProposal(uint256 _campaignId, uint256 _amount, string _proofCID) external
```

Ask donors for permission to withdraw funds from the campaign pool. Only the campaign's NGO may call this.

Locks `_amount / STAKE_DIVISOR` of the NGO's stake and reserves `_amount` in the pool, so concurrent or repeated proposals can never over-commit the campaign's funds.

| Parameter | Type | Description |
|---|---|---|
| `_campaignId` | `uint256` | Id of the NGO's campaign. |
| `_amount` | `uint256` | Wei requested; must be <= availableFunds() and large enough that 10% is non-zero. |
| `_proofCID` | `string` | IPFS CID of the supporting documents (receipts, quotes); must be non-empty. |

**Reverts:** `"Invalid campaign ID"` · `"Only the campaign creator can create proposals"` · `"Proposal amount must be greater than 0"` · `"Proof CID required"` · `"Requested amount exceeds available funds"` · `"Amount too small to stake against"` · `"Insufficient stake"`

**Emits:** [`ProposalCreated`](#proposalcreated)

#### `proposalCount`

```solidity
function proposalCount() external view returns (uint256)
```

Number of proposals created so far. Valid proposal ids are 0 to proposalCount() - 1.

| Returns | Type | Description |
|---|---|---|
| (unnamed) | `uint256` |  |

#### `getProposal`

```solidity
function getProposal(uint256 _proposalId) external view returns (uint256 campaignId, uint256 amount, string proofCID, uint256 yesVotes, uint256 noVotes, uint256 deadline, bool executed)
```

Read a proposal's core fields. Use the public `proposals(id)` getter for collateral, challenge flag and creation time.

| Parameter | Type | Description |
|---|---|---|
| `_proposalId` | `uint256` | Id of an existing proposal. |

| Returns | Type | Description |
|---|---|---|
| `campaignId` | `uint256` | Campaign the funds would come from. |
| `amount` | `uint256` | Wei requested. |
| `proofCID` | `string` | IPFS CID of the NGO's supporting documents. |
| `yesVotes` | `uint256` | Voting power in favour, in raw units (VOTE_SCALE = 1 whole vote). |
| `noVotes` | `uint256` | Voting power against, in raw units. |
| `deadline` | `uint256` | Unix time at which voting ends. |
| `executed` | `bool` | True once the proposal has been settled. |

**Reverts:** `"Invalid proposal ID"`

#### `getVotes`

```solidity
function getVotes(uint256 _proposalId) external view returns (uint256 yesVotes, uint256 noVotes)
```

Current tally for a proposal, in raw units (VOTE_SCALE = 1 whole vote).

| Parameter | Type | Description |
|---|---|---|
| `_proposalId` | `uint256` | Id of an existing proposal. |

| Returns | Type | Description |
|---|---|---|
| `yesVotes` | `uint256` | Voting power in favour. |
| `noVotes` | `uint256` | Voting power against. |

**Reverts:** `"Invalid proposal ID"`

### Voting

#### `votingPowerOf`

```solidity
function votingPowerOf(uint256 _donation) external pure returns (uint256 power)
```

Voting power for a given total donation: sqrt(donation) in wei, capped at MAX_VOTING_POWER.

1 ETH => 1e9 (one whole vote), 4 ETH => 2e9, 100 ETH or more => 10e9 (the cap).

| Parameter | Type | Description |
|---|---|---|
| `_donation` | `uint256` | Total wei donated by one address to one campaign. |

| Returns | Type | Description |
|---|---|---|
| `power` | `uint256` | Voting power in raw units. |

#### `vote`

```solidity
function vote(uint256 _proposalId, bool _support) external
```

Cast a yes/no vote on a proposal, once, with power derived from your donation.

Excluded: the campaign's own NGO, and anyone whose latest donation is not strictly older than the proposal (no buying votes after the fact).

| Parameter | Type | Description |
|---|---|---|
| `_proposalId` | `uint256` | Id of a proposal whose voting period is still open. |
| `_support` | `bool` | True to vote yes, false to vote no. |

**Reverts:** `"Invalid proposal ID"` · `"Voting period has ended"` · `"NGO cannot vote on its own proposal"` · `"You have already voted"` · `"Only donors can vote"` · `"Donated after proposal was created"`

**Emits:** [`Voted`](#voted)

### Challenges

#### `challengeProposal`

```solidity
function challengeProposal(uint256 _proposalId) external payable
```

Flag a proposal as suspicious by staking at least as much as the NGO locked. One challenge per proposal.

Rejected: the challenger wins the NGO's slashed collateral plus their own stake. Approved: the challenger's stake is forfeited to the NGO. Quorum missed: the stake is refunded.

> Send ETH with the call (`msg.value`).

| Parameter | Type | Description |
|---|---|---|
| `_proposalId` | `uint256` | Id of a proposal that is unexecuted, unchallenged and within the challenge window. |

**Reverts:** `"Invalid proposal ID"` · `"Proposal has already been executed"` · `"Proposal already challenged"` · `"Challenge window closed"` · `"NGO cannot challenge its own proposal"` · `"Challenge stake too low"`

**Emits:** [`ProposalChallenged`](#proposalchallenged)

### Settlement

#### `executeProposal`

```solidity
function executeProposal(uint256 _proposalId) external
```

Settle a proposal after its voting period ends. Callable by anyone, exactly once.

Outcome: quorum missed => unwound; yes > no => approved and paid; otherwise rejected and collateral slashed. Payments that a recipient refuses are parked in pendingWithdrawals. See docs/ARCHITECTURE.md for the outcome table.

| Parameter | Type | Description |
|---|---|---|
| `_proposalId` | `uint256` | Id of a proposal whose voting period has ended. |

**Reverts:** `"Invalid proposal ID"` · `"Voting period has not ended yet"` · `"Proposal has already been executed"`

**Emits:** [`ProposalExpired`](#proposalexpired) · [`ProposalExecuted`](#proposalexecuted) · [`StakeSlashed`](#stakeslashed) · [`PayoutDeferred`](#payoutdeferred)

## Public getters

Auto-generated by Solidity for public state variables and constants.

### Constants and configuration

| Name | Type | Description |
|---|---|---|
| `MAX_VOTING_POWER()` | `uint256` | Anti-whale cap on one donor's voting power. Reached at a 100 ETH donation (10 whole votes). |
| `STAKE_DIVISOR()` | `uint256` | Collateral an NGO must lock per proposal is `amount / STAKE_DIVISOR` (10%). |
| `VOTE_SCALE()` | `uint256` | sqrt(1 ether). One whole "vote" is VOTE_SCALE raw units, so a 1 ETH donor has 1 vote. |
| `campaignCount()` | `uint256` | Number of campaigns created so far; the id of the newest campaign. |
| `challengeWindow()` | `uint256` | How long after creation a proposal can be challenged. Always < votingPeriod. |
| `quorum()` | `uint256` | Minimum total voting power (raw units) for a result to count. |
| `votingPeriod()` | `uint256` | How long donors can vote on a proposal. |

### State lookups

| Getter | Returns | Description |
|---|---|---|
| `campaignReserved(uint256)` | `uint256` | Wei earmarked by a campaign's live (unexecuted) proposals. |
| `campaignSlashed(uint256)` | `uint256` | Slashed NGO collateral that was returned to a campaign's pool. |
| `campaignWithdrawn(uint256)` | `uint256` | Wei already paid out of a campaign's pool to its NGO. |
| `campaigns(uint256)` | `address ngo, string title, uint256 goal, uint256 raised, bool active` | Campaign records by id (ids start at 1). |
| `challenger(uint256)` | `address` | The address that challenged a proposal (zero if unchallenged). |
| `challengerStakes(uint256)` | `uint256` | Wei the challenger staked on a proposal. |
| `lastDonationAt(uint256, address)` | `uint256` | Timestamp of a donor's latest donation to a campaign. Used to stop votes being bought after a proposal exists. |
| `pendingWithdrawals(address)` | `uint256` | Payouts whose direct transfer failed (e.g. the recipient contract reverts); claim with withdrawPending(). |
| `proposals(uint256)` | `uint256 campaignId, uint256 amount, string proofCID, uint256 yesVotes, uint256 noVotes, uint256 deadline, bool executed, uint256 stakeAmount, bool challenged, uint256 createdAt` | All withdrawal proposals, indexed by proposal id (ids start at 0). |
| `stakes(address)` | `uint256` | An NGO's collateral that is free, i.e. not locked in a live proposal. Withdrawable. |
| `userDonations(uint256, address)` | `uint256` | Total wei a donor has given to a campaign. Indexed as campaignId => donor. |

## Events

| Event | Parameters | Emitted by |
|---|---|---|
| <a id="campaignclosed"></a>`CampaignClosed` | `uint256 indexed campaignId` | `closeCampaign` |
| <a id="campaigncreated"></a>`CampaignCreated` | `uint256 indexed campaignId, address indexed ngo, string title, uint256 goal` | `createCampaign` |
| <a id="donationreceived"></a>`DonationReceived` | `uint256 indexed campaignId, address indexed donor, uint256 amount` | `donate` |
| <a id="payoutdeferred"></a>`PayoutDeferred` | `address indexed to, uint256 amount` | `executeProposal` |
| <a id="pendingwithdrawn"></a>`PendingWithdrawn` | `address indexed to, uint256 amount` | `withdrawPending` |
| <a id="proposalchallenged"></a>`ProposalChallenged` | `uint256 indexed proposalId, address indexed challenger` | `challengeProposal` |
| <a id="proposalcreated"></a>`ProposalCreated` | `uint256 indexed proposalId, uint256 indexed campaignId, uint256 amount` | `createProposal` |
| <a id="proposalexecuted"></a>`ProposalExecuted` | `uint256 indexed proposalId, bool success` | `executeProposal` |
| <a id="proposalexpired"></a>`ProposalExpired` | `uint256 indexed proposalId` | `executeProposal` |
| <a id="stakedeposited"></a>`StakeDeposited` | `address indexed ngo, uint256 amount` | `depositStake` |
| <a id="stakeslashed"></a>`StakeSlashed` | `uint256 indexed proposalId, address indexed ngo, uint256 slashedAmount` | `executeProposal` |
| <a id="stakewithdrawn"></a>`StakeWithdrawn` | `address indexed ngo, uint256 amount` | `withdrawStake` |
| <a id="voted"></a>`Voted` | `address indexed voter, uint256 indexed proposalId, bool support` | `vote` |
