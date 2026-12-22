// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "forge-std/Test.sol";
import "../contracts/CharityPlatform.sol";

contract CharityPlatformTest is Test {
    CharityPlatform public platform;
    address public ngo = address(0x1);
    address public donor = address(0x2);

    function setUp() public {
        platform = new CharityPlatform();
        vm.deal(ngo, 10 ether);
        vm.deal(donor, 10 ether);
    }

    function testCreateCampaign() public {
        vm.prank(ngo);
        platform.createCampaign("Test Charity", "Helping people", 5 ether);

        (
            uint256 id,
            address rNgo,
            string memory title,
            string memory desc,
            uint256 goal,
            uint256 raised,
            bool isComplete
        ) = platform.campaigns(1);

        assertEq(id, 1);
        assertEq(rNgo, ngo);
        assertEq(title, "Test Charity");
        assertEq(desc, "Helping people");
        assertEq(goal, 5 ether);
        assertEq(raised, 0);
        assertFalse(isComplete);
    }

    function testDonatePlatform() public {
        testCreateCampaign();

        vm.prank(donor);
        platform.donate{value: 2 ether}(1);

        (,,,,, uint256 raised, bool isComplete) = platform.campaigns(1);

        assertEq(raised, 2 ether);
        assertFalse(isComplete);
    }

    function testDonateCompleteGoal() public {
        testCreateCampaign();

        vm.prank(donor);
        platform.donate{value: 5 ether}(1);

        (,,,,, uint256 raised, bool isComplete) = platform.campaigns(1);

        assertEq(raised, 5 ether);
        assertTrue(isComplete); // Goal met, should auto-complete!
    }

    function test_RevertDonateToCompletedCampaign() public {
        testDonateCompleteGoal();

        // This should fail because the campaign is already marked complete
        vm.expectRevert("Campaign is already complete");
        vm.prank(donor);
        platform.donate{value: 1 ether}(1);
    }

    function test_RevertDonateZeroAmount() public {
        testCreateCampaign();

        vm.expectRevert("Donation amount must be greater than 0");
        vm.prank(donor);
        platform.donate{value: 0}(1);
    }

    function test_RevertDonateInvalidId() public {
        vm.expectRevert("Invalid campaign ID");
        vm.prank(donor);
        platform.donate{value: 1 ether}(99);
    }

    function test_RevertCreateCampaignZeroGoal() public {
        vm.expectRevert("Goal must be greater than 0");
        vm.prank(ngo);
        platform.createCampaign("Test", "Test", 0);
    }
}
