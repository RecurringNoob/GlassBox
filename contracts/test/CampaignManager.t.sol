// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "forge-std/Test.sol";
import "../contracts/CampaignManager.sol";
import {CampaignManagerHarness, RejectingReceiver, ReentrantNGO} from "./helpers/Actors.sol";

contract CampaignManagerBase is Test {
    CampaignManager m;

    address ngo = makeAddr("ngo");
    address donor1 = makeAddr("donor1");
    address donor2 = makeAddr("donor2");
    address donor3 = makeAddr("donor3");
    address challenger = makeAddr("challenger");
    address stranger = makeAddr("stranger");

    uint256 constant VOTING = 5 minutes;
    uint256 constant CHALLENGE = 3 minutes;
    uint256 constant QUORUM_VOTES = 5;

    function setUp() public virtual {
        m = new CampaignManager(VOTING, CHALLENGE, QUORUM_VOTES);
        address[6] memory all = [ngo, donor1, donor2, donor3, challenger, stranger];
        for (uint256 i; i < all.length; i++) vm.deal(all[i], 10_000 ether);
    }

    // ---- helpers -----------------------------------------------------------

    function _campaign() internal returns (uint256 id) {
        vm.prank(ngo);
        m.createCampaign("Clean Water", 1_000 ether);
        id = m.campaignCount();
    }

    function _donate(address who, uint256 id, uint256 amt) internal {
        vm.prank(who);
        m.donate{value: amt}(id);
    }

    function _stake(address who, uint256 amt) internal {
        vm.prank(who);
        m.depositStake{value: amt}();
    }

    /// Donations must be strictly older than the proposal, so step time forward before proposing.
    function _propose(uint256 id, uint256 amt) internal returns (uint256 pid) {
        vm.warp(block.timestamp + 1);
        pid = m.proposalCount();
        vm.prank(ngo);
        m.createProposal(id, amt, "ipfs://proof");
    }

    function _vote(address who, uint256 pid, bool yes) internal {
        vm.prank(who);
        m.vote(pid, yes);
    }

    function _endVoting(uint256 pid) internal {
        (,,,,, uint256 deadline,) = m.getProposal(pid);
        vm.warp(deadline);
    }

    /// 3 donors x 4 ETH each -> 2 votes each; 6 total >= quorum of 5.
    function _fundedCampaign() internal returns (uint256 id) {
        id = _campaign();
        _donate(donor1, id, 4 ether);
        _donate(donor2, id, 4 ether);
        _donate(donor3, id, 4 ether);
        _stake(ngo, 10 ether);
    }
}

// =============================================================================
//  Campaigns, donations, views
// =============================================================================
contract CampaignTests is CampaignManagerBase {
    function test_createCampaign() public {
        uint256 id = _campaign();
        (address n, string memory title, uint256 goal, uint256 raised, bool active) = m.getCampaign(id);
        assertEq(n, ngo);
        assertEq(title, "Clean Water");
        assertEq(goal, 1_000 ether);
        assertEq(raised, 0);
        assertTrue(active);
    }

    function test_createCampaign_revertsOnEmptyTitleOrZeroGoal() public {
        vm.expectRevert("Title cannot be empty");
        m.createCampaign("", 1 ether);
        vm.expectRevert("Goal must be greater than 0");
        m.createCampaign("x", 0);
    }

    function test_donate_tracksTotalsAndPerDonor() public {
        uint256 id = _campaign();
        _donate(donor1, id, 1 ether);
        _donate(donor1, id, 2 ether);
        _donate(donor2, id, 3 ether);
        (,,, uint256 raised,) = m.getCampaign(id);
        assertEq(raised, 6 ether);
        assertEq(m.getDonation(id, donor1), 3 ether);
        assertEq(m.getDonation(id, donor2), 3 ether);
        assertEq(address(m).balance, 6 ether);
    }

    function test_donate_reverts() public {
        uint256 id = _campaign();
        vm.expectRevert("Invalid campaign ID");
        m.donate{value: 1}(0);
        vm.expectRevert("Invalid campaign ID");
        m.donate{value: 1}(id + 1);
        vm.expectRevert("Donation amount must be greater than 0");
        m.donate(id);
    }

    function test_viewsRevertOnBadInput() public {
        vm.expectRevert("Invalid campaign ID");
        m.getCampaign(1);
        uint256 id = _campaign();
        vm.expectRevert("Invalid campaign ID");
        m.getDonation(id + 1, donor1);
        vm.expectRevert("Invalid user address");
        m.getDonation(id, address(0));
    }

    function test_closeCampaign_stopsDonationsButNotWithdrawals() public {
        uint256 id = _fundedCampaign();
        vm.prank(ngo);
        m.closeCampaign(id);
        (,,,, bool active) = m.getCampaign(id);
        assertFalse(active);

        vm.expectRevert("Campaign is no longer active");
        vm.prank(donor1);
        m.donate{value: 1}(id);

        // Raised funds can still be requested after closing.
        _propose(id, 1 ether);
    }

    function test_closeCampaign_reverts() public {
        uint256 id = _campaign();
        vm.expectRevert("Invalid campaign ID");
        m.closeCampaign(99);
        vm.expectRevert("Only the campaign creator can close it");
        vm.prank(stranger);
        m.closeCampaign(id);
        vm.prank(ngo);
        m.closeCampaign(id);
        vm.expectRevert("Campaign is already closed");
        vm.prank(ngo);
        m.closeCampaign(id);
    }

    function test_constructor_validation() public {
        vm.expectRevert("Voting period must be > 0");
        new CampaignManager(0, 0, 1);
        vm.expectRevert("Challenge window must be < voting period");
        new CampaignManager(10, 10, 1);
        vm.expectRevert("Challenge window must be < voting period");
        new CampaignManager(10, 0, 1);
        vm.expectRevert("Quorum must be > 0");
        new CampaignManager(10, 5, 0);
    }

    function test_timingMatchesConfiguration() public {
        uint256 id = _fundedCampaign();
        uint256 pid = _propose(id, 1 ether);
        (,,,,, uint256 deadline,) = m.getProposal(pid);
        assertEq(deadline, block.timestamp + VOTING);
        // Regression: a production deployment really can use days, not a hardcoded 5 minutes.
        CampaignManager prod = new CampaignManager(3 days, 1 days, 5);
        assertEq(prod.votingPeriod(), 3 days);
        assertEq(prod.challengeWindow(), 1 days);
    }
}

// =============================================================================
//  Staking and pull payments
// =============================================================================
contract StakingTests is CampaignManagerBase {
    function test_depositAndWithdrawStake() public {
        _stake(ngo, 2 ether);
        assertEq(m.stakes(ngo), 2 ether);
        uint256 before = ngo.balance;
        vm.prank(ngo);
        m.withdrawStake(1.5 ether);
        assertEq(ngo.balance - before, 1.5 ether);
        assertEq(m.stakes(ngo), 0.5 ether);
    }

    function test_stake_reverts() public {
        vm.expectRevert("Stake must be greater than 0");
        m.depositStake();
        vm.expectRevert("Amount must be greater than 0");
        m.withdrawStake(0);
        _stake(ngo, 1 ether);
        vm.expectRevert("Insufficient free stake");
        vm.prank(ngo);
        m.withdrawStake(2 ether);
    }

    function test_lockedStakeCannotBeWithdrawn() public {
        uint256 id = _fundedCampaign(); // ngo staked 10 ETH
        _propose(id, 100 ether - 88 ether); // 12 ETH proposal -> locks 1.2 ETH
        assertEq(m.stakes(ngo), 10 ether - 1.2 ether);
        vm.expectRevert("Insufficient free stake");
        vm.prank(ngo);
        m.withdrawStake(10 ether);
    }

    function test_withdrawStake_revertsIfRecipientRejectsEth() public {
        RejectingReceiver r = new RejectingReceiver(m);
        r.depositStake{value: 1 ether}();
        vm.expectRevert("ETH transfer failed");
        r.withdrawStake(1 ether);
        // stake is untouched after the failed attempt (the revert rolled back the state change)
        assertEq(m.stakes(address(r)), 1 ether);
    }

    function test_withdrawPending_revertsWhenNothingOwed() public {
        vm.expectRevert("Nothing to withdraw");
        m.withdrawPending();
    }
}

// =============================================================================
//  Proposals
// =============================================================================
contract ProposalTests is CampaignManagerBase {
    function test_createProposal_locksStakeAndReservesFunds() public {
        uint256 id = _fundedCampaign(); // 12 ETH raised, 10 ETH stake
        uint256 pid = _propose(id, 5 ether);

        (uint256 cid, uint256 amount, string memory cidStr,,,, bool executed) = m.getProposal(pid);
        assertEq(cid, id);
        assertEq(amount, 5 ether);
        assertEq(cidStr, "ipfs://proof");
        assertFalse(executed);

        assertEq(m.stakes(ngo), 9.5 ether, "10% locked");
        assertEq(m.campaignReserved(id), 5 ether);
        assertEq(m.availableFunds(id), 7 ether);
        assertEq(m.proposalCount(), 1);
    }

    function test_createProposal_reverts() public {
        uint256 id = _fundedCampaign();

        vm.expectRevert("Invalid campaign ID");
        vm.prank(ngo);
        m.createProposal(0, 1 ether, "cid");

        vm.expectRevert("Only the campaign creator can create proposals");
        vm.prank(stranger);
        m.createProposal(id, 1 ether, "cid");

        vm.expectRevert("Proposal amount must be greater than 0");
        vm.prank(ngo);
        m.createProposal(id, 0, "cid");

        vm.expectRevert("Proof CID required");
        vm.prank(ngo);
        m.createProposal(id, 1 ether, "");

        vm.expectRevert("Requested amount exceeds available funds");
        vm.prank(ngo);
        m.createProposal(id, 12 ether + 1, "cid");

        vm.expectRevert("Amount too small to stake against");
        vm.prank(ngo);
        m.createProposal(id, 9, "cid");
    }

    function test_createProposal_revertsWithoutEnoughStake() public {
        uint256 id = _campaign();
        _donate(donor1, id, 10 ether);
        _stake(ngo, 0.5 ether); // needs 1 ETH for a 10 ETH proposal
        vm.expectRevert("Insufficient stake");
        vm.prank(ngo);
        m.createProposal(id, 10 ether, "cid");
    }

    function test_getters_revertOnInvalidProposal() public {
        vm.expectRevert("Invalid proposal ID");
        m.getProposal(0);
        vm.expectRevert("Invalid proposal ID");
        m.getVotes(0);
        vm.expectRevert("Invalid proposal ID");
        m.vote(0, true);
        vm.expectRevert("Invalid proposal ID");
        m.challengeProposal(0);
        vm.expectRevert("Invalid proposal ID");
        m.executeProposal(0);
    }

    // REGRESSION (was: drain other campaigns). The same funds can't be requested twice.
    function test_cannotRequestMoreThanRaisedAcrossProposals() public {
        uint256 id = _fundedCampaign(); // 12 ETH
        _propose(id, 8 ether);
        vm.expectRevert("Requested amount exceeds available funds");
        vm.prank(ngo);
        m.createProposal(id, 8 ether, "cid"); // only 4 left unreserved
        _propose(id, 4 ether); // exactly the remainder is fine
        assertEq(m.availableFunds(id), 0);
    }

    // REGRESSION (was: drain other campaigns). Paid-out funds are not available again.
    function test_cannotWithdrawSameFundsTwice() public {
        uint256 id = _fundedCampaign();
        uint256 pid = _propose(id, 12 ether);
        _vote(donor1, pid, true);
        _vote(donor2, pid, true);
        _vote(donor3, pid, true);
        _endVoting(pid);
        m.executeProposal(pid);

        assertEq(m.availableFunds(id), 0);
        vm.expectRevert("Requested amount exceeds available funds");
        vm.prank(ngo);
        m.createProposal(id, 1 ether, "cid");
    }
}

// =============================================================================
//  Voting
// =============================================================================
contract VotingTests is CampaignManagerBase {
    uint256 id;
    uint256 pid;

    function setUp() public override {
        super.setUp();
        id = _fundedCampaign();
        pid = _propose(id, 1 ether);
    }

    function test_votingPowerIsQuadraticInDonationSize() public view {
        assertEq(m.votingPowerOf(1 ether), 1e9, "1 ETH -> 1 vote");
        assertEq(m.votingPowerOf(4 ether), 2e9, "4 ETH -> 2 votes");
        assertEq(m.votingPowerOf(9 ether), 3e9, "9 ETH -> 3 votes");
        assertEq(m.votingPowerOf(100 ether), 10e9, "100 ETH -> 10 votes");
        assertEq(m.votingPowerOf(0), 0);
    }

    // REGRESSION (was: sqrt in wei hit the cap at 101 wei, so every donor had exactly 10 votes).
    function test_bigDonorsGetMoreVotesThanSmallOnes_untilTheCap() public view {
        assertLt(m.votingPowerOf(101), m.votingPowerOf(1 ether));
        assertLt(m.votingPowerOf(1 ether), m.votingPowerOf(50 ether));
        assertLt(m.votingPowerOf(50 ether), m.votingPowerOf(100 ether));
        assertEq(m.votingPowerOf(100 ether), m.votingPowerOf(10_000 ether), "whale cap");
    }

    function test_vote_countsAndEmits() public {
        vm.expectEmit(true, true, false, true);
        emit CampaignManager.Voted(donor1, pid, true);
        _vote(donor1, pid, true);
        _vote(donor2, pid, false);
        (uint256 yes, uint256 no) = m.getVotes(pid);
        assertEq(yes, 2e9);
        assertEq(no, 2e9);
    }

    function test_vote_reverts() public {
        vm.expectRevert("Only donors can vote");
        _vote(stranger, pid, true);

        vm.expectRevert("NGO cannot vote on its own proposal");
        _vote(ngo, pid, true);

        _vote(donor1, pid, true);
        vm.expectRevert("You have already voted");
        _vote(donor1, pid, true);

        _endVoting(pid);
        vm.expectRevert("Voting period has ended");
        _vote(donor2, pid, true);
    }

    // REGRESSION (was: NGO could donate to itself and vote on its own proposals).
    function test_ngoCannotVoteEvenAfterSelfDonating() public {
        _donate(ngo, id, 1 ether);
        uint256 p2 = _propose(id, 1 ether);
        vm.expectRevert("NGO cannot vote on its own proposal");
        _vote(ngo, p2, true);
    }

    // REGRESSION (was: votes could be bought after a proposal was created).
    function test_cannotBuyVoteAfterProposalCreated() public {
        _donate(stranger, id, 100 ether); // donates AFTER the proposal exists
        vm.expectRevert("Donated after proposal was created");
        _vote(stranger, pid, true);
    }

    function test_topUpAfterProposalForfeitsThatVote_butNotFutureOnes() public {
        _donate(donor1, id, 1 ether); // top-up after pid was created
        vm.expectRevert("Donated after proposal was created");
        _vote(donor1, pid, true);

        _endVoting(pid);
        m.executeProposal(pid);
        uint256 later = _propose(id, 1 ether);
        _vote(donor1, later, true); // allowed on proposals created after the top-up
        (uint256 yes,) = m.getVotes(later);
        assertEq(yes, m.votingPowerOf(5 ether));
    }

    // Known limitation, pinned by a test so it stays visible: quadratic voting without
    // identity can be gamed by splitting one donation across many wallets.
    function test_knownLimitation_sybilSplittingMultipliesPower() public pure {
        CampaignManager local = CampaignManager(address(0)); // not used; math only
        local; // silence unused warning
        // 100 ETH from one wallet -> 10 votes; 100 wallets x 1 ETH -> 100 votes.
        uint256 single = _p(100 ether);
        uint256 split = 100 * _p(1 ether);
        assertEq(single, 10e9);
        assertEq(split, 100e9);
    }

    function _p(uint256 d) private pure returns (uint256) {
        // mirrors votingPowerOf without needing an instance
        uint256 r = _isqrt(d);
        return r > 10e9 ? 10e9 : r;
    }

    function _isqrt(uint256 y) private pure returns (uint256 z) {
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

// =============================================================================
//  Challenges
// =============================================================================
contract ChallengeTests is CampaignManagerBase {
    uint256 id;
    uint256 pid; // 5 ETH proposal -> NGO stake locked: 0.5 ETH

    function setUp() public override {
        super.setUp();
        id = _fundedCampaign();
        pid = _propose(id, 5 ether);
    }

    function test_challenge_recordsChallengerAndStake() public {
        vm.prank(challenger);
        m.challengeProposal{value: 0.5 ether}(pid);
        assertEq(m.challenger(pid), challenger);
        assertEq(m.challengerStakes(pid), 0.5 ether);
    }

    function test_challenge_reverts() public {
        vm.expectRevert("Challenge stake too low");
        vm.prank(challenger);
        m.challengeProposal{value: 0.5 ether - 1}(pid); // must at least match the NGO's collateral

        vm.expectRevert("NGO cannot challenge its own proposal");
        vm.prank(ngo);
        m.challengeProposal{value: 0.5 ether}(pid);

        vm.prank(challenger);
        m.challengeProposal{value: 0.5 ether}(pid);
        vm.expectRevert("Proposal already challenged");
        vm.prank(stranger);
        m.challengeProposal{value: 0.5 ether}(pid);
    }

    function test_challenge_windowCloses() public {
        (,,,,, uint256 deadline,) = m.getProposal(pid);
        uint256 created = deadline - VOTING;
        vm.warp(created + CHALLENGE); // last allowed second
        vm.prank(challenger);
        m.challengeProposal{value: 0.5 ether}(pid);

        uint256 pid2 = _propose(id, 1 ether);
        (,,,,, uint256 d2,) = m.getProposal(pid2);
        vm.warp(d2 - VOTING + CHALLENGE + 1);
        vm.expectRevert("Challenge window closed");
        vm.prank(stranger);
        m.challengeProposal{value: 0.1 ether}(pid2);
    }

    function test_challenge_revertsAfterExecution() public {
        _vote(donor1, pid, true);
        _vote(donor2, pid, true);
        _vote(donor3, pid, true);
        _endVoting(pid);
        m.executeProposal(pid);
        vm.expectRevert("Proposal has already been executed");
        vm.prank(challenger);
        m.challengeProposal{value: 0.5 ether}(pid);
    }
}

// =============================================================================
//  Execution outcomes
// =============================================================================
contract ExecutionTests is CampaignManagerBase {
    uint256 id;
    uint256 pid; // 5 ETH, NGO collateral 0.5 ETH, challenger needs >= 0.5 ETH

    function setUp() public override {
        super.setUp();
        id = _fundedCampaign(); // 12 ETH raised
        pid = _propose(id, 5 ether);
    }

    function _allVote(bool yes) internal {
        _vote(donor1, pid, yes);
        _vote(donor2, pid, yes);
        _vote(donor3, pid, yes);
    }

    function test_execute_reverts() public {
        vm.expectRevert("Voting period has not ended yet");
        m.executeProposal(pid);
        _allVote(true);
        _endVoting(pid);
        m.executeProposal(pid);
        vm.expectRevert("Proposal has already been executed");
        m.executeProposal(pid);
    }

    function test_approved_paysNgoAndReturnsCollateral() public {
        _allVote(true);
        _endVoting(pid);
        uint256 before = ngo.balance;
        m.executeProposal(pid);

        assertEq(ngo.balance - before, 5 ether);
        assertEq(m.stakes(ngo), 10 ether, "collateral returned");
        assertEq(m.campaignWithdrawn(id), 5 ether);
        assertEq(m.campaignReserved(id), 0);
        assertEq(m.availableFunds(id), 7 ether);
        (,,,,,, bool executed) = m.getProposal(pid);
        assertTrue(executed);
    }

    function test_approved_challengerForfeitsStakeToNgo() public {
        vm.prank(challenger);
        m.challengeProposal{value: 1 ether}(pid);
        _allVote(true);
        _endVoting(pid);
        uint256 cBefore = challenger.balance;
        m.executeProposal(pid);

        assertEq(challenger.balance, cBefore, "challenger gets nothing back");
        assertEq(m.stakes(ngo), 10 ether + 1 ether, "stake returned + forfeited challenge stake");
        assertEq(m.pendingWithdrawals(challenger), 0);
    }

    // REGRESSION (was: reverted forever, locking the NGO's collateral).
    function test_quorumNotMet_unwindsInsteadOfLockingFunds() public {
        _vote(donor1, pid, true); // 2 votes < quorum of 5
        _endVoting(pid);
        m.executeProposal(pid); // used to revert "Quorum not met"

        assertEq(m.stakes(ngo), 10 ether, "collateral returned");
        assertEq(m.campaignReserved(id), 0, "reservation released");
        assertEq(m.availableFunds(id), 12 ether, "funds free again");
        (,,,,,, bool executed) = m.getProposal(pid);
        assertTrue(executed);

        // and the NGO can try again
        _propose(id, 5 ether);
    }

    function test_quorumNotMet_refundsChallenger() public {
        vm.prank(challenger);
        m.challengeProposal{value: 1 ether}(pid);
        _endVoting(pid);
        uint256 before = challenger.balance;
        m.executeProposal(pid);
        assertEq(challenger.balance - before, 1 ether);
    }

    function test_rejectedAndChallenged_rewardsChallenger() public {
        vm.prank(challenger);
        m.challengeProposal{value: 1 ether}(pid);
        _allVote(false);
        _endVoting(pid);
        uint256 before = challenger.balance;
        m.executeProposal(pid);

        assertEq(challenger.balance - before, 1 ether + 0.5 ether, "own stake + slashed collateral");
        assertEq(m.stakes(ngo), 9.5 ether, "collateral not returned");
        assertEq(m.campaignWithdrawn(id), 0);
        assertEq(m.availableFunds(id), 12 ether);
    }

    // REGRESSION (was: slashed collateral stranded in the contract forever).
    function test_rejectedUnchallenged_slashGoesBackToCampaignPool() public {
        _allVote(false);
        _endVoting(pid);
        m.executeProposal(pid);

        assertEq(m.campaignSlashed(id), 0.5 ether);
        assertEq(m.availableFunds(id), 12 ether + 0.5 ether, "slash stays with the cause");
        assertEq(m.stakes(ngo), 9.5 ether);
    }

    function test_tieIsRejected_exact() public {
        // 2 yes (donor1, donor2 = 4 votes) vs 2 no (donor3 = 2 + extra donor = 2) -> make an exact tie
        uint256 id2 = _campaign();
        _donate(donor1, id2, 9 ether); // 3 votes
        _donate(donor2, id2, 4 ether); // 2 votes
        _donate(donor3, id2, 1 ether); // 1 vote
        _donate(challenger, id2, 1 ether); // 1 vote
        _donate(stranger, id2, 1 ether); // 1 vote
        _stake(ngo, 5 ether);
        uint256 p2 = _propose(id2, 1 ether);
        _vote(donor1, p2, true); // 3
        _vote(donor3, p2, true); // +1 = 4 yes
        _vote(donor2, p2, false); // 2
        _vote(challenger, p2, false); // +1
        _vote(stranger, p2, false); // +1 = 4 no
        (uint256 y, uint256 n) = m.getVotes(p2);
        assertEq(y, n);
        _endVoting(p2);
        m.executeProposal(p2);
        assertEq(m.campaignWithdrawn(id2), 0, "tie => rejected");
    }

    // A recipient that rejects ETH must not be able to make a proposal unsettleable.
    function test_hostileNgo_cannotBlockExecution_andClaimsViaPull() public {
        RejectingReceiver evil = new RejectingReceiver(m);
        evil.createCampaign("evil", 100 ether);
        uint256 eid = m.campaignCount();
        evil.depositStake{value: 1 ether}();
        _donate(donor1, eid, 9 ether);
        _donate(donor2, eid, 9 ether);
        vm.warp(block.timestamp + 1);
        uint256 p = m.proposalCount();
        evil.propose(eid, 10 ether, "cid");
        _vote(donor1, p, true);
        _vote(donor2, p, true);
        _endVoting(p);

        m.executeProposal(p); // does NOT revert although the payout push fails
        assertEq(m.pendingWithdrawals(address(evil)), 10 ether);

        // While it still refuses ETH, claiming fails cleanly and the balance is preserved.
        vm.expectRevert("ETH transfer failed");
        evil.claim();
        assertEq(m.pendingWithdrawals(address(evil)), 10 ether);

        evil.acceptEth();
        uint256 before = address(evil).balance;
        evil.claim();
        assertEq(address(evil).balance - before, 10 ether);
        assertEq(m.pendingWithdrawals(address(evil)), 0);
    }

    function test_reentrancyDuringPayoutCannotDoublePay() public {
        ReentrantNGO evil = new ReentrantNGO(m);
        evil.setup{value: 5 ether}(100 ether);
        uint256 eid = m.campaignCount();
        _donate(donor1, eid, 9 ether);
        _donate(donor2, eid, 9 ether);
        vm.warp(block.timestamp + 1);
        evil.propose(eid, 10 ether);
        uint256 p = m.proposalCount() - 1;
        _vote(donor1, p, true);
        _vote(donor2, p, true);
        _endVoting(p);

        uint256 contractBefore = address(m).balance;
        m.executeProposal(p);

        assertEq(evil.hits(), 1, "payout reached the NGO exactly once");
        assertFalse(evil.reExecuted(), "re-entering executeProposal must fail");
        assertFalse(evil.reClaimed(), "re-entering withdrawPending must fail");
        assertEq(contractBefore - address(m).balance, 10 ether, "exactly 10 ETH left the contract");
        assertEq(m.campaignWithdrawn(eid), 10 ether);
        assertEq(m.stakes(address(evil)), 5 ether, "collateral returned once");
    }
}

// =============================================================================
//  The original exploit, replayed against the fixed contract
// =============================================================================
contract DrainRegressionTest is CampaignManagerBase {
    function test_attackerCannotDrainAnotherCampaign() public {
        // honest campaign holds 10 ETH of other people's money
        uint256 honest = _campaign();
        _donate(donor1, honest, 10 ether);

        address attacker = makeAddr("attacker");
        vm.deal(attacker, 100 ether);
        vm.startPrank(attacker);
        m.createCampaign("Scam", 100 ether);
        uint256 scam = m.campaignCount();
        m.donate{value: 1 ether}(scam);
        m.depositStake{value: 1 ether}();
        vm.stopPrank();

        // Attacker can reserve at most what its OWN campaign raised, however many proposals it files.
        vm.warp(block.timestamp + 1);
        vm.prank(attacker);
        m.createProposal(scam, 1 ether, "fake");
        for (uint256 i; i < 3; i++) {
            vm.expectRevert("Requested amount exceeds available funds");
            vm.prank(attacker);
            m.createProposal(scam, 1 ether, "fake");
        }
        // ... and cannot vote for itself either:
        vm.expectRevert("NGO cannot vote on its own proposal");
        vm.prank(attacker);
        m.vote(0, true);

        // Honest campaign's 10 ETH remains fully covered.
        assertGe(address(m).balance - m.stakes(attacker), 10 ether);
    }
}

// =============================================================================
//  Fuzz / property tests
// =============================================================================
contract FuzzTests is Test {
    CampaignManagerHarness h;

    function setUp() public {
        h = new CampaignManagerHarness(5 minutes, 3 minutes, 5);
    }

    function testFuzz_sqrtIsExactFloor(uint256 x) public view {
        x = bound(x, 0, type(uint200).max);
        uint256 r = h.sqrt(x);
        assertLe(r * r, x, "r^2 <= x");
        assertGt((r + 1) * (r + 1), x, "(r+1)^2 > x");
    }

    function testFuzz_votingPowerIsMonotonicAndCapped(uint256 a, uint256 b) public view {
        a = bound(a, 0, 1_000_000 ether);
        b = bound(b, a, 1_000_000 ether);
        assertLe(h.votingPowerOf(a), h.votingPowerOf(b));
        assertLe(h.votingPowerOf(b), h.MAX_VOTING_POWER());
    }

    function testFuzz_halvingDonationDoesNotHalveVotes(uint256 d) public view {
        // sub-linear growth: doubling a (sub-cap) donation less than doubles voting power
        d = bound(d, 1 ether, 20 ether);
        assertLt(h.votingPowerOf(2 * d), 2 * h.votingPowerOf(d));
    }
}

// =============================================================================
//  Quorum boundary: exactly at quorum counts, one raw unit below does not
// =============================================================================
contract QuorumBoundaryTests is CampaignManagerBase {
    function _run(uint256 donation) internal returns (uint256 id, uint256 pid) {
        id = _campaign();
        _donate(donor1, id, donation);
        _stake(ngo, 1 ether);
        pid = _propose(id, 1 ether);
        _vote(donor1, pid, true);
        _endVoting(pid);
    }

    function test_exactlyAtQuorumCounts() public {
        // 25 ETH -> sqrt = 5e9 raw votes == quorum (5 whole votes)
        (uint256 id, uint256 pid) = _run(25 ether);
        (uint256 yes,) = m.getVotes(pid);
        assertEq(yes, m.quorum(), "tally is exactly the quorum");

        uint256 before = ngo.balance;
        m.executeProposal(pid);
        assertEq(ngo.balance - before, 1 ether, "approved: quorum is inclusive");
        assertEq(m.campaignWithdrawn(id), 1 ether);
    }

    function test_oneRawUnitBelowQuorumExpires() public {
        // 25 ETH - 1 wei -> floor(sqrt) = 5e9 - 1 raw votes, one below quorum
        (uint256 id, uint256 pid) = _run(25 ether - 1);
        (uint256 yes,) = m.getVotes(pid);
        assertEq(yes, m.quorum() - 1);

        uint256 before = ngo.balance;
        m.executeProposal(pid);
        assertEq(ngo.balance, before, "expired: nothing paid");
        assertEq(m.campaignWithdrawn(id), 0);
        assertEq(m.availableFunds(id), 25 ether - 1, "funds released back to the pool");
    }
}
