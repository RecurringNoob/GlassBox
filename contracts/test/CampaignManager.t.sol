// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "forge-std/Test.sol";
import "../contracts/CampaignManager.sol";

contract CampaignManagerTest is Test {
    CampaignManager public manager;

    address public ngo = address(0x1);
    address public donor1 = address(0x2);
    address public donor2 = address(0x3);
    address public challenger = address(0x4);

    function setUp() public {
        manager = new CampaignManager();
        vm.deal(ngo, 100 ether);
        vm.deal(donor1, 100 ether);
        vm.deal(donor2, 100 ether);
        vm.deal(challenger, 100 ether);
    }

    function testCreateCampaign() public {
        vm.prank(ngo);
        manager.createCampaign("Clean Water", 10 ether);

        (address returnedNgo, string memory title, uint256 goal, uint256 raised, bool active) = manager.getCampaign(1);
        
        assertEq(returnedNgo, ngo);
        assertEq(title, "Clean Water");
        assertEq(goal, 10 ether);
        assertEq(raised, 0);
        assertTrue(active);
    }

    function testDonate() public {
        testCreateCampaign();

        vm.prank(donor1);
        manager.donate{value: 1 ether}(1);

        uint256 donated = manager.getDonation(1, donor1);
        assertEq(donated, 1 ether);

        (,,, uint256 raised,) = manager.getCampaign(1);
        assertEq(raised, 1 ether);
    }

    function testCreateProposal() public {
        testDonate(); // Campaign 1 created, 1 ETH raised

        vm.startPrank(ngo);
        manager.depositStake{value: 1 ether}();
        
        manager.createProposal(1, 0.5 ether, "QmTestCID");
        vm.stopPrank();

        (uint256 campaignId, uint256 amount, string memory proofCID, , , uint256 deadline, bool executed) = manager.getProposal(0);
        
        assertEq(campaignId, 1);
        assertEq(amount, 0.5 ether);
        assertEq(proofCID, "QmTestCID");
        assertTrue(deadline > block.timestamp);
        assertFalse(executed);
    }

    function testVote() public {
        testCreateProposal(); // Donated 1 ETH, created proposal 0

        vm.prank(donor1);
        manager.vote(0, true);

        (,,, uint256 yesVotes, uint256 noVotes,,) = manager.getProposal(0);
        
        // Quadratic voting cap kicks in. sqrt(1 ether) = 1e9, capped at 10.
        assertEq(yesVotes, 10);
        assertEq(noVotes, 0);
    }

    function testChallengeAndExecuteRejection() public {
        testVote(); // Proposal 0 created, donor1 voted YES (10 votes)

        // Give donor2 some donation to vote NO
        vm.prank(donor2);
        manager.donate{value: 2 ether}(1);

        // Challenger challenges the proposal
        vm.prank(challenger);
        manager.challengeProposal{value: 0.1 ether}(0);

        // Donor2 votes NO (will also be capped at 10 votes)
        vm.prank(donor2);
        manager.vote(0, false);

        // Warp to after deadline
        (, , , , , uint256 deadline, ) = manager.getProposal(0);
        vm.warp(deadline + 1);

        uint256 challengerBalanceBefore = challenger.balance;
        
        // Execute the proposal. It's a tie (10 YES, 10 NO).
        // Since passed = yesVotes > noVotes, it fails.
        manager.executeProposal(0);
        
        uint256 challengerBalanceAfter = challenger.balance;

        // Challenger should receive their stake (0.1 ETH) + NGO's slashed stake (10% of 0.5 ETH = 0.05 ETH)
        assertEq(challengerBalanceAfter - challengerBalanceBefore, 0.15 ether);
    }
}
