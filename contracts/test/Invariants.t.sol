// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "forge-std/Test.sol";
import "../contracts/CampaignManager.sol";

/// @dev Drives the contract with random-but-valid-ish actions. Every call is wrapped in try/catch
///      because most random calls are *expected* to revert; the invariants must hold regardless.
contract Handler is Test {
    CampaignManager public immutable m;
    address[] public actors;

    uint256 public ghostExecuted;
    uint256 public ghostApproved;

    constructor(CampaignManager _m) {
        m = _m;
        for (uint256 i; i < 5; i++) {
            address a = makeAddr(string.concat("actor", vm.toString(i)));
            actors.push(a);
            vm.deal(a, 1_000_000 ether);
        }
    }

    function actorCount() external view returns (uint256) {
        return actors.length;
    }

    function _actor(uint256 seed) internal view returns (address) {
        return actors[seed % actors.length];
    }

    function createCampaign(uint256 s) external {
        address a = _actor(s);
        vm.prank(a);
        m.createCampaign("c", 1_000 ether);
    }

    function donate(uint256 s, uint256 cs, uint256 amt) external {
        uint256 n = m.campaignCount();
        if (n == 0) return;
        address a = _actor(s);
        uint256 id = 1 + (cs % n);
        uint256 v = bound(amt, 1, 50 ether);
        vm.prank(a);
        try m.donate{value: v}(id) {} catch {}
    }

    function closeCampaign(uint256 cs) external {
        uint256 n = m.campaignCount();
        if (n == 0) return;
        uint256 id = 1 + (cs % n);
        (address ngo,,,,) = m.getCampaign(id);
        vm.prank(ngo);
        try m.closeCampaign(id) {} catch {}
    }

    function depositStake(uint256 s, uint256 amt) external {
        address a = _actor(s);
        uint256 v = bound(amt, 1, 20 ether);
        vm.prank(a);
        m.depositStake{value: v}();
    }

    function withdrawStake(uint256 s, uint256 amt) external {
        address a = _actor(s);
        uint256 v = bound(amt, 0, m.stakes(a));
        vm.prank(a);
        try m.withdrawStake(v) {} catch {}
    }

    function propose(uint256 cs, uint256 amt) external {
        uint256 n = m.campaignCount();
        if (n == 0) return;
        uint256 id = 1 + (cs % n);
        uint256 avail = m.availableFunds(id);
        if (avail < 10) return;
        uint256 v = bound(amt, 10, avail);
        (address ngo,,,,) = m.getCampaign(id);
        vm.warp(block.timestamp + 1);
        vm.prank(ngo);
        try m.createProposal(id, v, "cid") {} catch {}
    }

    function vote(uint256 s, uint256 ps, bool support) external {
        uint256 n = m.proposalCount();
        if (n == 0) return;
        address a = _actor(s);
        vm.prank(a);
        try m.vote(ps % n, support) {} catch {}
    }

    function challenge(uint256 s, uint256 ps, uint256 extra) external {
        uint256 n = m.proposalCount();
        if (n == 0) return;
        uint256 pid = ps % n;
        (,,,,,,, uint256 stake,,) = m.proposals(pid);
        uint256 v = stake + bound(extra, 0, 5 ether);
        address a = _actor(s);
        vm.prank(a);
        try m.challengeProposal{value: v}(pid) {} catch {}
    }

    function execute(uint256 ps) external {
        uint256 n = m.proposalCount();
        if (n == 0) return;
        uint256 pid = ps % n;
        (,,,,, uint256 deadline,) = m.getProposal(pid);
        if (block.timestamp < deadline) vm.warp(deadline);
        try m.executeProposal(pid) {
            ghostExecuted++;
        } catch {}
    }

    function claimPending(uint256 s) external {
        address a = _actor(s);
        vm.prank(a);
        try m.withdrawPending() {} catch {}
    }

    function passTime(uint256 secs) external {
        vm.warp(block.timestamp + bound(secs, 0, 4 minutes));
    }
}

contract InvariantTests is Test {
    CampaignManager m;
    Handler h;

    function setUp() public {
        m = new CampaignManager(5 minutes, 3 minutes, 2);
        h = new Handler(m);
        targetContract(address(h));
    }

    /**
     * ETH conservation, exactly: the contract holds precisely what it owes, no more, no less.
     *   balance = sum(campaign pools) + sum(free stakes) + sum(pending payouts)
     *           + sum(collateral & challenge stakes locked in unexecuted proposals)
     * `<` would mean insolvency (someone can't be paid); `>` would mean ETH stranded forever.
     */
    function invariant_balanceEqualsLiabilities() public view {
        uint256 owed;

        uint256 campaigns = m.campaignCount();
        for (uint256 c = 1; c <= campaigns; c++) {
            (,,, uint256 raised,) = m.getCampaign(c);
            owed += raised + m.campaignSlashed(c) - m.campaignWithdrawn(c);
        }

        uint256 actors = h.actorCount();
        for (uint256 i; i < actors; i++) {
            address a = h.actors(i);
            owed += m.stakes(a) + m.pendingWithdrawals(a);
        }

        uint256 proposals = m.proposalCount();
        for (uint256 p; p < proposals; p++) {
            (,,,,,, bool executed, uint256 stake,,) = m.proposals(p);
            if (!executed) owed += stake + m.challengerStakes(p);
        }

        assertEq(address(m).balance, owed, "ETH balance != liabilities");
    }

    /// An NGO can never take out more than its campaign received (the original rug-pull).
    function invariant_withdrawnAndReservedNeverExceedPool() public view {
        uint256 campaigns = m.campaignCount();
        for (uint256 c = 1; c <= campaigns; c++) {
            (,,, uint256 raised,) = m.getCampaign(c);
            assertLe(m.campaignWithdrawn(c) + m.campaignReserved(c), raised + m.campaignSlashed(c));
        }
    }

    /// The reservation counter always equals the sum of live proposals' amounts.
    function invariant_reservedMatchesLiveProposals() public view {
        uint256 campaigns = m.campaignCount();
        uint256 proposals = m.proposalCount();
        for (uint256 c = 1; c <= campaigns; c++) {
            uint256 live;
            for (uint256 p; p < proposals; p++) {
                (uint256 cid, uint256 amount,,,,, bool executed) = m.getProposal(p);
                if (cid == c && !executed) live += amount;
            }
            assertEq(m.campaignReserved(c), live);
        }
    }
}
