// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {CampaignManager} from "../contracts/CampaignManager.sol";

/// Usage (Sepolia, with a keystore account created via `cast wallet import deployer --interactive`):
///
///   forge script script/Deploy.s.sol:Deploy \
///     --rpc-url $SEPOLIA_RPC_URL --account deployer --broadcast \
///     --verify --etherscan-api-key $ETHERSCAN_API_KEY
///
/// For a quick demo deployment, shorten the windows:
///   VOTING_PERIOD=300 CHALLENGE_WINDOW=180 QUORUM_VOTES=2 forge script ...
contract Deploy is Script {
    function run() external returns (CampaignManager manager) {
        uint256 votingPeriod = vm.envOr("VOTING_PERIOD", uint256(3 days));
        uint256 challengeWindow = vm.envOr("CHALLENGE_WINDOW", uint256(1 days));
        uint256 quorumVotes = vm.envOr("QUORUM_VOTES", uint256(5));

        vm.startBroadcast();
        manager = new CampaignManager(votingPeriod, challengeWindow, quorumVotes);
        vm.stopBroadcast();

        console2.log("CampaignManager deployed at:", address(manager));
        console2.log("votingPeriod (s):", votingPeriod);
        console2.log("challengeWindow (s):", challengeWindow);
        console2.log("quorum (raw votes):", manager.quorum());
    }
}
