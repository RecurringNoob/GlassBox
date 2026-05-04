// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract CampaignManager {
    struct Campaign {
        address payable ngo;
        string title;
        uint256 goal;
        uint256 raised;
        bool active;
    }

    struct Proposal {
        uint256 campaignId;
        uint256 amount;
        string proofCID;
        uint256 yesVotes;
        uint256 noVotes;
        uint256 deadline;
        bool executed;
        uint256 stakeAmount;
        bool challenged;
        mapping(address => bool) hasVoted;
    }

    // Mapping from campaign ID to Campaign details
    mapping(uint256 => Campaign) public campaigns;
    
    // Mapping to track donations per user per campaign: campaignId => (user address => total donated)
    mapping(uint256 => mapping(address => uint256)) public userDonations;

    // Counter for the total number of campaigns created
    uint256 public campaignCount;

    // Array to store all DAO withdrawal proposals
    Proposal[] public proposals;

    // Minimum total votes required for a proposal to be valid
    uint256 public quorum = 5;

    // Mapping to track stakes of NGOs
    mapping(address => uint256) public stakes;

    // Mapping to track the challenger of a proposal
    mapping(uint256 => address) public challenger;

    // Mapping to track the stake amount of the challenger
    mapping(uint256 => uint256) public challengerStakes;

    // Events
    event CampaignCreated(uint256 indexed campaignId, address indexed ngo, string title, uint256 goal);
    event DonationReceived(uint256 indexed campaignId, address indexed donor, uint256 amount);
    event ProposalCreated(uint256 indexed proposalId, uint256 indexed campaignId, uint256 amount);
    event Voted(address indexed voter, uint256 indexed proposalId, bool support);
    event ProposalExecuted(uint256 indexed proposalId, bool success);
    event StakeDeposited(address indexed ngo, uint256 amount);
    event ProposalChallenged(uint256 indexed proposalId, address indexed challenger);
    event StakeSlashed(uint256 indexed proposalId, address indexed ngo, uint256 slashedAmount);

    /**
     * @dev Create a new charity campaign.
     * @param _title The title of the campaign.
     * @param _goal The fundraising goal in wei.
     */
    function createCampaign(string memory _title, uint256 _goal) external {
        require(bytes(_title).length > 0, "Title cannot be empty");
        require(_goal > 0, "Goal must be greater than 0");

        campaignCount++;
        
        campaigns[campaignCount] = Campaign({
            ngo: payable(msg.sender),
            title: _title,
            goal: _goal,
            raised: 0,
            active: true
        });

        emit CampaignCreated(campaignCount, msg.sender, _title, _goal);
    }

    /**
     * @dev Donate ETH to a specific campaign.
     * @param _campaignId The ID of the campaign to donate to.
     */
    function donate(uint256 _campaignId) external payable {
        require(_campaignId > 0 && _campaignId <= campaignCount, "Invalid campaign ID");
        require(msg.value > 0, "Donation amount must be greater than 0");

        Campaign storage campaign = campaigns[_campaignId];
        require(campaign.active, "Campaign is no longer active");

        // Update state
        campaign.raised += msg.value;
        userDonations[_campaignId][msg.sender] += msg.value;

        emit DonationReceived(_campaignId, msg.sender, msg.value);
    }

    /**
     * @dev Retrieve details of a specific campaign.
     * @param _campaignId The ID of the campaign.
     * @return ngo The address of the NGO.
     * @return title The title of the campaign.
     * @return goal The fundraising goal in wei.
     * @return raised The amount raised so far in wei.
     * @return active The active status of the campaign.
     */
    function getCampaign(uint256 _campaignId) external view returns (
        address ngo,
        string memory title,
        uint256 goal,
        uint256 raised,
        bool active
    ) {
        require(_campaignId > 0 && _campaignId <= campaignCount, "Invalid campaign ID");
        Campaign storage campaign = campaigns[_campaignId];
        
        return (
            campaign.ngo,
            campaign.title,
            campaign.goal,
            campaign.raised,
            campaign.active
        );
    }

    /**
     * @dev Get the total amount donated by a specific user to a specific campaign.
     * @param _campaignId The ID of the campaign.
     * @param _user The address of the donor.
     * @return The total amount donated in wei.
     */
    function getDonation(uint256 _campaignId, address _user) external view returns (uint256) {
        require(_campaignId > 0 && _campaignId <= campaignCount, "Invalid campaign ID");
        require(_user != address(0), "Invalid user address");
        
        return userDonations[_campaignId][_user];
    }

    /**
     * @dev Allow NGOs to deposit ETH as a stake for proposals.
     */
    function depositStake() external payable {
        require(msg.value > 0, "Stake must be greater than 0");
        stakes[msg.sender] += msg.value;
        emit StakeDeposited(msg.sender, msg.value);
    }

    /**
     * @dev Create a new DAO withdrawal proposal for a campaign.
     * @param _campaignId The ID of the campaign.
     * @param _amount The amount of funds requested.
     * @param _proofCID The IPFS CID containing proof/details for the withdrawal.
     */
    function createProposal(uint256 _campaignId, uint256 _amount, string memory _proofCID) external {
        require(_campaignId > 0 && _campaignId <= campaignCount, "Invalid campaign ID");
        Campaign storage campaign = campaigns[_campaignId];
        
        require(campaign.active, "Campaign is no longer active");
        require(msg.sender == campaign.ngo, "Only the campaign creator can create proposals");
        require(_amount > 0, "Proposal amount must be greater than 0");
        require(_amount <= campaign.raised, "Requested amount exceeds total funds raised");

        uint256 requiredStake = _amount / 10;
        require(stakes[msg.sender] >= requiredStake, "Insufficient stake");

        // Lock the stake
        stakes[msg.sender] -= requiredStake;

        uint256 proposalId = proposals.length;
        uint256 deadline = block.timestamp + 5 minutes;

        Proposal storage newProposal = proposals.push();
        newProposal.campaignId = _campaignId;
        newProposal.amount = _amount;
        newProposal.proofCID = _proofCID;
        newProposal.yesVotes = 0;
        newProposal.noVotes = 0;
        newProposal.deadline = deadline;
        newProposal.executed = false;
        newProposal.stakeAmount = requiredStake;
        newProposal.challenged = false;

        emit ProposalCreated(proposalId, _campaignId, _amount);
    }

    /**
     * @dev Retrieve details of a specific proposal.
     * @param _proposalId The ID of the proposal.
     */
    function getProposal(uint256 _proposalId) external view returns (
        uint256 campaignId,
        uint256 amount,
        string memory proofCID,
        uint256 yesVotes,
        uint256 noVotes,
        uint256 deadline,
        bool executed
    ) {
        require(_proposalId < proposals.length, "Invalid proposal ID");
        Proposal storage proposal = proposals[_proposalId];

        return (
            proposal.campaignId,
            proposal.amount,
            proposal.proofCID,
            proposal.yesVotes,
            proposal.noVotes,
            proposal.deadline,
            proposal.executed
        );
    }

    /**
     * @dev Vote on a specific proposal.
     * @param _proposalId The ID of the proposal.
     * @param _support True for yes, false for no.
     */
    function vote(uint256 _proposalId, bool _support) external {
        require(_proposalId < proposals.length, "Invalid proposal ID");
        Proposal storage proposal = proposals[_proposalId];

        require(block.timestamp < proposal.deadline, "Voting period has ended");
        require(!proposal.hasVoted[msg.sender], "You have already voted");
        uint256 donationAmount = userDonations[proposal.campaignId][msg.sender];
        require(donationAmount > 0, "Only donors can vote");

        // Calculate quadratic voting power
        uint256 votingPower = sqrt(donationAmount);
        
        // Apply maximum voting cap
        uint256 maxVotes = 10;
        if (votingPower > maxVotes) {
            votingPower = maxVotes;
        }

        if (_support) {
            proposal.yesVotes += votingPower;
        } else {
            proposal.noVotes += votingPower;
        }

        proposal.hasVoted[msg.sender] = true;

        emit Voted(msg.sender, _proposalId, _support);
    }

    /**
     * @dev Get the total votes for a specific proposal.
     * @param _proposalId The ID of the proposal.
     */
    function getVotes(uint256 _proposalId) external view returns (uint256 yesVotes, uint256 noVotes) {
        require(_proposalId < proposals.length, "Invalid proposal ID");
        Proposal storage proposal = proposals[_proposalId];

        return (proposal.yesVotes, proposal.noVotes);
    }

    /**
     * @dev Challenge a proposal.
     * @param _proposalId The ID of the proposal.
     */
    function challengeProposal(uint256 _proposalId) external payable {
        require(_proposalId < proposals.length, "Invalid proposal ID");
        Proposal storage proposal = proposals[_proposalId];
        
        require(!proposal.executed, "Proposal has already been executed");
        require(!proposal.challenged, "Proposal already challenged");
        
        // For our 5-minute testing environment, the challenge window is the first 3 minutes.
        // (If deadline is 5 mins away, deadline - 2 mins gives us a 3 min window)
        require(block.timestamp <= proposal.deadline - 2 minutes, "Challenge window closed");
        
        require(msg.value > 0, "Challenger must stake ETH");

        proposal.challenged = true;
        challenger[_proposalId] = msg.sender;
        challengerStakes[_proposalId] = msg.value;

        emit ProposalChallenged(_proposalId, msg.sender);
    }

    /**
     * @dev Execute a proposal after its voting period has ended.
     * @param _proposalId The ID of the proposal.
     */
    function executeProposal(uint256 _proposalId) external {
        require(_proposalId < proposals.length, "Invalid proposal ID");
        Proposal storage proposal = proposals[_proposalId];

        require(block.timestamp >= proposal.deadline, "Voting period has not ended yet");
        require(!proposal.executed, "Proposal has already been executed");

        Campaign storage campaign = campaigns[proposal.campaignId];

        // Mark as executed immediately to prevent re-entrancy attacks
        proposal.executed = true;

        uint256 totalVotes = proposal.yesVotes + proposal.noVotes;
        require(totalVotes >= quorum, "Quorum not met");

        bool passed = proposal.yesVotes > proposal.noVotes;
        
        if (passed) {
            // Approved: Return stake to NGO
            stakes[campaign.ngo] += proposal.stakeAmount;
            
            require(address(this).balance >= proposal.amount, "Insufficient contract balance");
            // Transfer funds to the NGO using the recommended call pattern
            (bool success, ) = campaign.ngo.call{value: proposal.amount}("");
            require(success, "ETH transfer failed");
        } else {
            // Failed: Slash NGO stake
            emit StakeSlashed(_proposalId, campaign.ngo, proposal.stakeAmount);

            if (proposal.challenged) {
                // Reward challenger: Slashed NGO stake + their own stake
                address challengerAddress = challenger[_proposalId];
                uint256 reward = proposal.stakeAmount + challengerStakes[_proposalId];
                
                (bool success, ) = payable(challengerAddress).call{value: reward}("");
                require(success, "Reward transfer failed");
            }
        }

        emit ProposalExecuted(_proposalId, passed);
    }

    /**
     * @dev Helper function to calculate the square root of a given number.
     * @param x The number to calculate the square root of.
     * @return y The square root of the number.
     */
    function sqrt(uint256 x) internal pure returns (uint256 y) {
        uint256 z = (x + 1) / 2;
        y = x;
        while (z < y) {
            y = z;
            z = (x / z + z) / 2;
        }
    }
}
