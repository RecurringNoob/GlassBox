// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "../../contracts/CampaignManager.sol";

/// @dev Exposes the internal sqrt for property testing.
contract CampaignManagerHarness is CampaignManager {
    constructor(uint256 a, uint256 b, uint256 c) CampaignManager(a, b, c) {}

    function sqrt(uint256 x) external pure returns (uint256) {
        return _sqrt(x);
    }
}

/// @dev A recipient that refuses ETH (no receive/fallback), to exercise the pull-payment fallback.
contract RejectingReceiver {
    CampaignManager public immutable m;

    constructor(CampaignManager _m) {
        m = _m;
    }

    function createCampaign(string calldata t, uint256 g) external {
        m.createCampaign(t, g);
    }

    function depositStake() external payable {
        m.depositStake{value: msg.value}();
    }

    function propose(uint256 id, uint256 amt, string calldata cid) external {
        m.createProposal(id, amt, cid);
    }

    function claim() external {
        m.withdrawPending();
    }

    function withdrawStake(uint256 a) external {
        m.withdrawStake(a);
    }

    function acceptEth() external {
        accept = true;
    }

    bool public accept;

    receive() external payable {
        require(accept, "no thanks");
    }
}

/// @dev An NGO that tries to re-enter the manager the moment it is paid.
contract ReentrantNGO {
    CampaignManager public immutable m;
    uint256 public pid;
    uint256 public hits;
    bool public reExecuted;
    bool public reClaimed;

    constructor(CampaignManager _m) {
        m = _m;
    }

    function setup(uint256 goal) external payable {
        m.createCampaign("evil", goal);
        m.depositStake{value: msg.value}();
    }

    function propose(uint256 id, uint256 amt) external {
        pid = m.proposalCount();
        m.createProposal(id, amt, "cid");
    }

    receive() external payable {
        hits++;
        // Try to get paid twice. Neither may succeed.
        try m.executeProposal(pid) {
            reExecuted = true;
        } catch {}
        try m.withdrawPending() {
            reClaimed = true;
        } catch {}
    }
}
