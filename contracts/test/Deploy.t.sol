// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "forge-std/Test.sol";
import {Deploy} from "../script/Deploy.s.sol";
import {CampaignManager} from "../contracts/CampaignManager.sol";

contract DeployTest is Test {
    /// One ordered test on purpose: environment variables are process-wide, so separate tests
    /// that call vm.setEnv would leak into each other.
    function test_deployScript_defaultsThenEnvOverrides() public {
        Deploy d = new Deploy();

        CampaignManager prod = d.run();
        assertEq(prod.votingPeriod(), 3 days, "production default");
        assertEq(prod.challengeWindow(), 1 days);
        assertEq(prod.quorum(), 5 * prod.VOTE_SCALE());

        vm.setEnv("VOTING_PERIOD", "300");
        vm.setEnv("CHALLENGE_WINDOW", "180");
        vm.setEnv("QUORUM_VOTES", "2");
        CampaignManager demo = d.run();
        assertEq(demo.votingPeriod(), 300, "demo override");
        assertEq(demo.challengeWindow(), 180);
        assertEq(demo.quorum(), 2 * demo.VOTE_SCALE());
    }
}
