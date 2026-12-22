// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "forge-std/Test.sol";
import "../contracts/CampaignManager.sol";

/// The walkthrough in the README ("A worked example"), executed.
/// If these numbers change, the README must change with them.
contract WorkedExampleTest is Test {
    CampaignManager m;

    address aqua = makeAddr("aqua"); // the NGO
    address alice = makeAddr("alice"); // donates 9 ETH -> 3 votes
    address bob = makeAddr("bob"); // donates 4 ETH -> 2 votes
    address carol = makeAddr("carol"); // donates 1 ETH -> 1 vote
    address erin = makeAddr("erin"); // challenger

    uint256 id;

    function setUp() public {
        m = new CampaignManager(3 days, 1 days, 5); // production defaults
        vm.deal(aqua, 10 ether);
        vm.deal(alice, 10 ether);
        vm.deal(bob, 10 ether);
        vm.deal(carol, 10 ether);
        vm.deal(erin, 10 ether);

        vm.prank(aqua);
        m.createCampaign("Clean Water", 100 ether);
        id = m.campaignCount();
        vm.prank(alice);
        m.donate{value: 9 ether}(id);
        vm.prank(bob);
        m.donate{value: 4 ether}(id);
        vm.prank(carol);
        m.donate{value: 1 ether}(id);
        vm.prank(aqua);
        m.depositStake{value: 1 ether}();
        vm.warp(block.timestamp + 1);
    }

    function _propose5() internal returns (uint256 pid) {
        pid = m.proposalCount();
        vm.prank(aqua);
        m.createProposal(id, 5 ether, "ipfs://receipts");
    }

    function _vote(address who, uint256 pid, bool yes) internal {
        vm.prank(who);
        m.vote(pid, yes);
    }

    function test_example_donorsHaveQuadraticPower() public view {
        assertEq(m.votingPowerOf(9 ether), 3e9, "Alice: 9 ETH -> 3 votes");
        assertEq(m.votingPowerOf(4 ether), 2e9, "Bob: 4 ETH -> 2 votes");
        assertEq(m.votingPowerOf(1 ether), 1e9, "Carol: 1 ETH -> 1 vote");
    }

    function test_example_approved() public {
        (,,, uint256 raised,) = m.getCampaign(id);
        assertEq(raised, 14 ether);

        uint256 pid = _propose5();
        assertEq(m.stakes(aqua), 0.5 ether, "0.5 ETH (10%) locked as collateral");
        assertEq(m.availableFunds(id), 9 ether, "5 ETH reserved, 9 ETH still free");

        _vote(alice, pid, true); // +3
        _vote(bob, pid, true); // +2
        _vote(carol, pid, false); // -1
        (uint256 yes, uint256 no) = m.getVotes(pid);
        assertEq(yes, 5e9);
        assertEq(no, 1e9);

        vm.warp(block.timestamp + 3 days);
        uint256 before = aqua.balance;
        m.executeProposal(pid);

        assertEq(aqua.balance - before, 5 ether, "NGO is paid 5 ETH");
        assertEq(m.stakes(aqua), 1 ether, "collateral returned");
        assertEq(m.availableFunds(id), 9 ether);
    }

    function test_example_rejectedAndChallenged() public {
        uint256 pid = _propose5();

        vm.prank(erin);
        m.challengeProposal{value: 0.5 ether}(pid); // must match the NGO's 0.5 ETH collateral

        _vote(alice, pid, false); // -3
        _vote(bob, pid, false); // -2
        _vote(carol, pid, true); // +1

        vm.warp(block.timestamp + 3 days);
        uint256 aquaBefore = aqua.balance;
        uint256 erinBefore = erin.balance;
        m.executeProposal(pid);

        assertEq(aqua.balance, aquaBefore, "NGO receives nothing");
        assertEq(m.stakes(aqua), 0.5 ether, "NGO lost its 0.5 ETH collateral");
        assertEq(erin.balance - erinBefore, 1 ether, "challenger: own 0.5 back + 0.5 slashed");
        assertEq(m.availableFunds(id), 14 ether, "campaign funds fully available again");
    }
}
