// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract CharityPlatform {
    struct Campaign {
        uint256 id;
        address payable creator;
        string title;
        string description;
        uint256 goal;
        uint256 raised;
        bool isComplete;
    }

    mapping(uint256 => Campaign) public campaigns;
    uint256 public campaignCount;

    event CampaignCreated(uint256 indexed id, address creator, string title, uint256 goal);
    event DonationReceived(uint256 indexed id, address donor, uint256 amount);

    function createCampaign(string memory _title, string memory _description, uint256 _goal) public {
        require(_goal > 0, "Goal must be greater than 0");
        campaignCount++;
        campaigns[campaignCount] = Campaign(
            campaignCount,
            payable(msg.sender),
            _title,
            _description,
            _goal,
            0,
            false
        );
        emit CampaignCreated(campaignCount, msg.sender, _title, _goal);
    }

    function donate(uint256 _id) public payable {
        require(_id > 0 && _id <= campaignCount, "Invalid campaign ID");
        require(msg.value > 0, "Donation amount must be greater than 0");

        Campaign storage campaign = campaigns[_id];
        require(!campaign.isComplete, "Campaign is already complete");

        campaign.raised += msg.value;
        emit DonationReceived(_id, msg.sender, msg.value);

        if (campaign.raised >= campaign.goal) {
            campaign.isComplete = true;
        }
    }

    // Additional functions like withdrawal can be implemented here
}
