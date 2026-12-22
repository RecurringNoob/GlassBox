// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/**
 * @title CampaignManager
 * @notice Charity crowdfunding where NGOs cannot withdraw raised funds without donor approval.
 *
 * Funds flow:
 *   donate()  ->  campaign pool  ->  createProposal() reserves part of the pool
 *   -> donors vote (quadratic voting) -> executeProposal() pays out or refuses.
 *
 * Accounting invariant (checked in test/Invariants.t.sol), per campaign:
 *     withdrawn + reserved <= raised + slashed
 * so an NGO can never take out more than its own campaign received, and the
 * contract's ETH balance always covers every balance it owes to anyone.
 */
contract CampaignManager {
    // ------------------------------------------------------------------ types

    struct Campaign {
        address payable ngo;
        string title;
        uint256 goal;
        uint256 raised;
        bool active;
    }

    struct Proposal {
        uint256 campaignId;
        uint256 amount;
        string proofCID;
        uint256 yesVotes;
        uint256 noVotes;
        uint256 deadline;
        bool executed;
        uint256 stakeAmount;
        bool challenged;
        uint256 createdAt;
        mapping(address => bool) hasVoted;
    }

    // -------------------------------------------------------------- constants

    /// @dev sqrt(1 ether). One whole "vote" is VOTE_SCALE raw units, so a 1 ETH donor has 1 vote.
    uint256 public constant VOTE_SCALE = 1e9;

    /// @dev Anti-whale cap. Reached at a 100 ETH donation (sqrt(100 ether) = 10 * VOTE_SCALE).
    uint256 public constant MAX_VOTING_POWER = 10 * VOTE_SCALE;

    /// @dev Collateral an NGO must lock per proposal: amount / STAKE_DIVISOR (10%).
    uint256 public constant STAKE_DIVISOR = 10;

    // ------------------------------------------------------ deploy-time config

    /// @notice How long donors can vote on a proposal.
    uint256 public immutable votingPeriod;

    /// @notice How long after creation a proposal can be challenged. Always < votingPeriod.
    uint256 public immutable challengeWindow;

    /// @notice Minimum total voting power (raw units) for a result to count.
    uint256 public immutable quorum;

    // ---------------------------------------------------------------- storage

    mapping(uint256 => Campaign) public campaigns;
    uint256 public campaignCount;

    /// campaignId => donor => total donated (wei)
    mapping(uint256 => mapping(address => uint256)) public userDonations;

    /// campaignId => donor => timestamp of their latest donation (used to stop vote-buying)
    mapping(uint256 => mapping(address => uint256)) public lastDonationAt;

    Proposal[] public proposals;

    /// NGO collateral that is currently free (not locked in a live proposal)
    mapping(address => uint256) public stakes;

    mapping(uint256 => address) public challenger;
    mapping(uint256 => uint256) public challengerStakes;

    /// Per-campaign pool accounting
    mapping(uint256 => uint256) public campaignWithdrawn; // paid out to the NGO
    mapping(uint256 => uint256) public campaignReserved; // earmarked by live proposals
    mapping(uint256 => uint256) public campaignSlashed; // slashed collateral returned to the pool

    /// Payouts whose direct transfer failed (e.g. recipient contract reverts). Pull-pattern fallback.
    mapping(address => uint256) public pendingWithdrawals;

    // ----------------------------------------------------------------- events

    event CampaignCreated(uint256 indexed campaignId, address indexed ngo, string title, uint256 goal);
    event DonationReceived(uint256 indexed campaignId, address indexed donor, uint256 amount);
    event CampaignClosed(uint256 indexed campaignId);
    event ProposalCreated(uint256 indexed proposalId, uint256 indexed campaignId, uint256 amount);
    event Voted(address indexed voter, uint256 indexed proposalId, bool support);
    event ProposalExecuted(uint256 indexed proposalId, bool success);
    event ProposalExpired(uint256 indexed proposalId);
    event StakeDeposited(address indexed ngo, uint256 amount);
    event StakeWithdrawn(address indexed ngo, uint256 amount);
    event ProposalChallenged(uint256 indexed proposalId, address indexed challenger);
    event StakeSlashed(uint256 indexed proposalId, address indexed ngo, uint256 slashedAmount);
    event PayoutDeferred(address indexed to, uint256 amount);
    event PendingWithdrawn(address indexed to, uint256 amount);

    // ------------------------------------------------------------ constructor

    /**
     * @param _votingPeriod    seconds donors have to vote (e.g. 3 days; 5 minutes for a live demo)
     * @param _challengeWindow seconds after creation during which a proposal can be challenged
     * @param _quorumVotes     minimum total votes, in whole votes (1 vote = a 1 ETH donation)
     */
    constructor(uint256 _votingPeriod, uint256 _challengeWindow, uint256 _quorumVotes) {
        require(_votingPeriod > 0, "Voting period must be > 0");
        require(_challengeWindow > 0 && _challengeWindow < _votingPeriod, "Challenge window must be < voting period");
        require(_quorumVotes > 0, "Quorum must be > 0");
        votingPeriod = _votingPeriod;
        challengeWindow = _challengeWindow;
        quorum = _quorumVotes * VOTE_SCALE;
    }

    // -------------------------------------------------------------- campaigns

    /**
     * @dev Create a new charity campaign.
     * @param _title The title of the campaign.
     * @param _goal The fundraising goal in wei.
     */
    function createCampaign(string memory _title, uint256 _goal) external {
        require(bytes(_title).length > 0, "Title cannot be empty");
        require(_goal > 0, "Goal must be greater than 0");

        campaignCount++;
        campaigns[campaignCount] =
            Campaign({ngo: payable(msg.sender), title: _title, goal: _goal, raised: 0, active: true});

        emit CampaignCreated(campaignCount, msg.sender, _title, _goal);
    }

    /**
     * @dev Donate ETH to a campaign. Donations are what give a wallet voting power on that campaign.
     */
    function donate(uint256 _campaignId) external payable {
        require(_campaignId > 0 && _campaignId <= campaignCount, "Invalid campaign ID");
        require(msg.value > 0, "Donation amount must be greater than 0");

        Campaign storage campaign = campaigns[_campaignId];
        require(campaign.active, "Campaign is no longer active");

        campaign.raised += msg.value;
        userDonations[_campaignId][msg.sender] += msg.value;
        lastDonationAt[_campaignId][msg.sender] = block.timestamp;

        emit DonationReceived(_campaignId, msg.sender, msg.value);
    }

    /**
     * @dev Stop accepting donations. Raised funds stay in the pool and can still be requested via proposals.
     */
    function closeCampaign(uint256 _campaignId) external {
        require(_campaignId > 0 && _campaignId <= campaignCount, "Invalid campaign ID");
        Campaign storage campaign = campaigns[_campaignId];
        require(msg.sender == campaign.ngo, "Only the campaign creator can close it");
        require(campaign.active, "Campaign is already closed");

        campaign.active = false;
        emit CampaignClosed(_campaignId);
    }

    function getCampaign(uint256 _campaignId)
        external
        view
        returns (address ngo, string memory title, uint256 goal, uint256 raised, bool active)
    {
        require(_campaignId > 0 && _campaignId <= campaignCount, "Invalid campaign ID");
        Campaign storage campaign = campaigns[_campaignId];
        return (campaign.ngo, campaign.title, campaign.goal, campaign.raised, campaign.active);
    }

    function getDonation(uint256 _campaignId, address _user) external view returns (uint256) {
        require(_campaignId > 0 && _campaignId <= campaignCount, "Invalid campaign ID");
        require(_user != address(0), "Invalid user address");
        return userDonations[_campaignId][_user];
    }

    /**
     * @notice ETH in the campaign's pool that no proposal has claimed yet.
     */
    function availableFunds(uint256 _campaignId) public view returns (uint256) {
        return campaigns[_campaignId].raised + campaignSlashed[_campaignId] - campaignWithdrawn[_campaignId]
            - campaignReserved[_campaignId];
    }

    // ----------------------------------------------------------------- staking

    /// @dev Deposit collateral. Locked per proposal; withdrawable with withdrawStake() when free.
    function depositStake() external payable {
        require(msg.value > 0, "Stake must be greater than 0");
        stakes[msg.sender] += msg.value;
        emit StakeDeposited(msg.sender, msg.value);
    }

    /// @dev Withdraw collateral that is not locked in a live proposal.
    function withdrawStake(uint256 _amount) external {
        require(_amount > 0, "Amount must be greater than 0");
        require(stakes[msg.sender] >= _amount, "Insufficient free stake");

        stakes[msg.sender] -= _amount;
        emit StakeWithdrawn(msg.sender, _amount);

        (bool ok,) = payable(msg.sender).call{value: _amount}("");
        require(ok, "ETH transfer failed");
    }

    /// @dev Claim payouts that could not be pushed to you during executeProposal().
    function withdrawPending() external {
        uint256 amount = pendingWithdrawals[msg.sender];
        require(amount > 0, "Nothing to withdraw");

        pendingWithdrawals[msg.sender] = 0;
        emit PendingWithdrawn(msg.sender, amount);

        (bool ok,) = payable(msg.sender).call{value: amount}("");
        require(ok, "ETH transfer failed");
    }

    // --------------------------------------------------------------- proposals

    /**
     * @dev NGO asks donors for permission to withdraw `_amount` from its campaign pool.
     *      Locks 10% of `_amount` from the NGO's stake and reserves `_amount` in the pool,
     *      so concurrent or repeated proposals can never over-commit the campaign's funds.
     */
    function createProposal(uint256 _campaignId, uint256 _amount, string memory _proofCID) external {
        require(_campaignId > 0 && _campaignId <= campaignCount, "Invalid campaign ID");
        Campaign storage campaign = campaigns[_campaignId];

        require(msg.sender == campaign.ngo, "Only the campaign creator can create proposals");
        require(_amount > 0, "Proposal amount must be greater than 0");
        require(bytes(_proofCID).length > 0, "Proof CID required");
        require(_amount <= availableFunds(_campaignId), "Requested amount exceeds available funds");

        uint256 requiredStake = _amount / STAKE_DIVISOR;
        require(requiredStake > 0, "Amount too small to stake against");
        require(stakes[msg.sender] >= requiredStake, "Insufficient stake");

        stakes[msg.sender] -= requiredStake;
        campaignReserved[_campaignId] += _amount;

        uint256 proposalId = proposals.length;
        Proposal storage p = proposals.push();
        p.campaignId = _campaignId;
        p.amount = _amount;
        p.proofCID = _proofCID;
        p.deadline = block.timestamp + votingPeriod;
        p.stakeAmount = requiredStake;
        p.createdAt = block.timestamp;

        emit ProposalCreated(proposalId, _campaignId, _amount);
    }

    function proposalCount() external view returns (uint256) {
        return proposals.length;
    }

    function getProposal(uint256 _proposalId)
        external
        view
        returns (
            uint256 campaignId,
            uint256 amount,
            string memory proofCID,
            uint256 yesVotes,
            uint256 noVotes,
            uint256 deadline,
            bool executed
        )
    {
        require(_proposalId < proposals.length, "Invalid proposal ID");
        Proposal storage p = proposals[_proposalId];
        return (p.campaignId, p.amount, p.proofCID, p.yesVotes, p.noVotes, p.deadline, p.executed);
    }

    function getVotes(uint256 _proposalId) external view returns (uint256 yesVotes, uint256 noVotes) {
        require(_proposalId < proposals.length, "Invalid proposal ID");
        Proposal storage p = proposals[_proposalId];
        return (p.yesVotes, p.noVotes);
    }

    // ------------------------------------------------------------------ voting

    /**
     * @notice Voting power for a given total donation: sqrt(donation), capped.
     * @dev Computed on wei, so 1 ETH => 1e9 (= 1 whole vote), 4 ETH => 2 votes, >=100 ETH => 10 votes (cap).
     */
    function votingPowerOf(uint256 _donation) public pure returns (uint256 power) {
        power = _sqrt(_donation);
        if (power > MAX_VOTING_POWER) power = MAX_VOTING_POWER;
    }

    /**
     * @dev Donors vote once per proposal. Excluded:
     *      - the campaign's own NGO (it cannot judge its own proposal);
     *      - anyone whose latest donation is not strictly older than the proposal (no buying votes after the fact).
     */
    function vote(uint256 _proposalId, bool _support) external {
        require(_proposalId < proposals.length, "Invalid proposal ID");
        Proposal storage p = proposals[_proposalId];

        require(block.timestamp < p.deadline, "Voting period has ended");
        require(msg.sender != campaigns[p.campaignId].ngo, "NGO cannot vote on its own proposal");
        require(!p.hasVoted[msg.sender], "You have already voted");

        uint256 donation = userDonations[p.campaignId][msg.sender];
        require(donation > 0, "Only donors can vote");
        require(lastDonationAt[p.campaignId][msg.sender] < p.createdAt, "Donated after proposal was created");

        uint256 power = votingPowerOf(donation);
        p.hasVoted[msg.sender] = true;

        if (_support) {
            p.yesVotes += power;
        } else {
            p.noVotes += power;
        }

        emit Voted(msg.sender, _proposalId, _support);
    }

    // --------------------------------------------------------------- challenge

    /**
     * @dev Flag a proposal as suspicious by staking at least as much as the NGO has locked.
     *      If the proposal is rejected, the challenger wins the NGO's slashed collateral plus their own stake back.
     *      If it passes, the challenger's stake is forfeited to the NGO. If it expires without quorum, it is refunded.
     */
    function challengeProposal(uint256 _proposalId) external payable {
        require(_proposalId < proposals.length, "Invalid proposal ID");
        Proposal storage p = proposals[_proposalId];

        require(!p.executed, "Proposal has already been executed");
        require(!p.challenged, "Proposal already challenged");
        require(block.timestamp <= p.createdAt + challengeWindow, "Challenge window closed");
        require(msg.sender != campaigns[p.campaignId].ngo, "NGO cannot challenge its own proposal");
        require(msg.value >= p.stakeAmount, "Challenge stake too low");

        p.challenged = true;
        challenger[_proposalId] = msg.sender;
        challengerStakes[_proposalId] = msg.value;

        emit ProposalChallenged(_proposalId, msg.sender);
    }

    // --------------------------------------------------------------- execution

    /**
     * @dev Settle a proposal after its voting period. Callable by anyone. Exactly one outcome:
     *
     *  | outcome                | NGO receives            | NGO collateral              | challenger (if any)              |
     *  |------------------------|-------------------------|-----------------------------|----------------------------------|
     *  | quorum not met         | nothing                 | returned                    | stake refunded                   |
     *  | approved (yes > no)    | the requested amount    | returned                    | stake forfeited to the NGO       |
     *  | rejected (yes <= no)   | nothing                 | slashed -> challenger,      | collateral + own stake            |
     *  |                        |                         |   or back into the pool     |                                  |
     */
    function executeProposal(uint256 _proposalId) external {
        require(_proposalId < proposals.length, "Invalid proposal ID");
        Proposal storage p = proposals[_proposalId];

        require(block.timestamp >= p.deadline, "Voting period has not ended yet");
        require(!p.executed, "Proposal has already been executed");

        // Effects first (checks-effects-interactions)
        p.executed = true;
        uint256 campaignId = p.campaignId;
        address payable ngo = campaigns[campaignId].ngo;
        uint256 stake = p.stakeAmount;
        address challengerAddr = challenger[_proposalId];
        uint256 challengerStake = challengerStakes[_proposalId];
        campaignReserved[campaignId] -= p.amount;

        if (p.yesVotes + p.noVotes < quorum) {
            // No verdict on the NGO's honesty: unwind everything.
            stakes[ngo] += stake;
            emit ProposalExpired(_proposalId);
            emit ProposalExecuted(_proposalId, false);
            if (challengerStake > 0) _send(payable(challengerAddr), challengerStake);
        } else if (p.yesVotes > p.noVotes) {
            campaignWithdrawn[campaignId] += p.amount;
            stakes[ngo] += stake + challengerStake; // forfeited challenger stake compensates the NGO
            emit ProposalExecuted(_proposalId, true);
            _send(ngo, p.amount);
        } else {
            emit StakeSlashed(_proposalId, ngo, stake);
            emit ProposalExecuted(_proposalId, false);
            if (challengerStake > 0) {
                _send(payable(challengerAddr), stake + challengerStake);
            } else {
                campaignSlashed[campaignId] += stake; // stays with the cause, under donor control
            }
        }
    }

    // ---------------------------------------------------------------- internals

    /// @dev Push ETH; if the recipient rejects it, park it in pendingWithdrawals so one
    ///      hostile receiver can never make a proposal impossible to settle.
    function _send(address payable _to, uint256 _amount) internal {
        (bool ok,) = _to.call{value: _amount}("");
        if (!ok) {
            pendingWithdrawals[_to] += _amount;
            emit PayoutDeferred(_to, _amount);
        }
    }

    /// @dev Integer square root (Babylonian method), floor(sqrt(y)).
    function _sqrt(uint256 y) internal pure returns (uint256 z) {
        if (y > 3) {
            z = y;
            uint256 x = y / 2 + 1;
            while (x < z) {
                z = x;
                x = (y / x + x) / 2;
            }
        } else if (y != 0) {
            z = 1;
        }
    }
}
