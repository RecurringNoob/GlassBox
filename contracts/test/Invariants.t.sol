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

    // ---- guided cycle: random calls rarely assemble a full settlement, so this does it on purpose ----

    uint256 public ghostApproved;
    uint256 public ghostRejected;
    uint256 public ghostExpired;
    uint256 public ghostChallengedApproved;
    uint256 public ghostChallengedRejected;
    uint256 public ghostChallengedExpired;

    /// @dev donations -> proposal -> optional challenge -> votes -> settlement, steered by bits of `mode`:
    ///      bit0 challenge, bit1 vote yes (else no), bit2 split vote, bit3 nobody votes (quorum miss).
    function guidedCycle(uint256 campaignSeed, uint256 amtSeed, uint256 mode) external {
        uint256 n = m.campaignCount();
        if (n == 0) return;
        uint256 id = 1 + (campaignSeed % n);
        (address ngo,,,,) = m.getCampaign(id);

        _everyoneDonates(id, ngo, amtSeed);
        uint256 pid = _propose(id, ngo, amtSeed);
        if (pid == type(uint256).max) return;

        bool challenged = mode & 1 != 0 && _challenge(pid, ngo, mode);
        if (mode & 8 == 0) _everyoneVotes(pid, ngo, mode);

        (,,,,, uint256 deadline,) = m.getProposal(pid);
        vm.warp(deadline);
        uint256 withdrawnBefore = m.campaignWithdrawn(id);
        try m.executeProposal(pid) {}
        catch {
            return;
        }
        _record(id, pid, withdrawnBefore, challenged);
    }

    function _everyoneDonates(uint256 id, address ngo, uint256 seed) internal {
        for (uint256 i; i < actors.length; i++) {
            if (actors[i] == ngo) continue;
            uint256 v = bound(uint256(keccak256(abi.encode(seed, i))), 1 ether, 30 ether);
            vm.prank(actors[i]);
            try m.donate{value: v}(id) {} catch {}
        }
        vm.warp(block.timestamp + 1); // donations must be strictly older than the proposal
    }

    /// @return pid the new proposal id, or uint256 max if it could not be created
    function _propose(uint256 id, address ngo, uint256 seed) internal returns (uint256 pid) {
        uint256 avail = m.availableFunds(id);
        if (avail < 10) return type(uint256).max;
        uint256 amt = bound(seed, 10, avail);
        uint256 need = amt / 10;
        uint256 have = m.stakes(ngo);
        if (have < need) {
            vm.prank(ngo);
            m.depositStake{value: need - have}();
        }
        pid = m.proposalCount();
        vm.prank(ngo);
        try m.createProposal(id, amt, "cid") {}
        catch {
            return type(uint256).max;
        }
    }

    function _challenge(uint256 pid, address ngo, uint256 mode) internal returns (bool ok) {
        (,,,,,,, uint256 stake,,) = m.proposals(pid);
        address c = actors[0] == ngo ? actors[1] : actors[0];
        vm.prank(c);
        try m.challengeProposal{value: stake + ((mode >> 4) % 1 ether)}(pid) {
            ok = true;
        } catch {}
    }

    function _everyoneVotes(uint256 pid, address ngo, uint256 mode) internal {
        for (uint256 i; i < actors.length; i++) {
            if (actors[i] == ngo) continue;
            bool support = mode & 4 != 0 ? i % 2 == 0 : mode & 2 != 0;
            vm.prank(actors[i]);
            try m.vote(pid, support) {} catch {}
        }
    }

    function _record(uint256 id, uint256 pid, uint256 withdrawnBefore, bool challenged) internal {
        (uint256 yes, uint256 no) = m.getVotes(pid);
        if (m.campaignWithdrawn(id) > withdrawnBefore) {
            ghostApproved++;
            if (challenged) ghostChallengedApproved++;
        } else if (yes + no < m.quorum()) {
            ghostExpired++;
            if (challenged) ghostChallengedExpired++;
        } else {
            ghostRejected++;
            if (challenged) ghostChallengedRejected++;
        }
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

    /// Reports which settlement outcomes the fuzzer actually reached (run with -vv to see it).
    function afterInvariant() public view {
        console.log("approved / rejected / expired:", h.ghostApproved(), h.ghostRejected(), h.ghostExpired());
        console.log(
            "  of which challenged:",
            h.ghostChallengedApproved(),
            h.ghostChallengedRejected(),
            h.ghostChallengedExpired()
        );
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
