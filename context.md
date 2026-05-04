# 🌍 GlassBox: Transparent Charity DAO System - Context & Architecture

GlassBox is a decentralized, blockchain-powered charity platform designed to solve the fundamental problem of trust in philanthropy. By utilizing Ethereum smart contracts, DAO-based governance, and a staking/slashing mechanism, it ensures that funds are only released to NGOs when the donors collectively agree that the funds will be used appropriately.

---

## 🛠 Technology Stack

* **Smart Contracts**: Solidity (v0.8.28), Hardhat (Testing & Deployment framework)
* **Backend**: Node.js, Express, TypeScript, Ethers.js v6 (Blockchain Interaction)
* **Frontend**: React, Vite, TypeScript, React Router, Ethers.js (Web3 provider)
* **Blockchain Network**: Ethereum Sepolia Testnet

---

## 📂 Module Breakdown (File-by-File)

### 1. Smart Contracts Module (`/contracts`)
This module is the decentralized brain of the application. It guarantees immutability, security, and mathematical fairness. The platform currently contains two major contract implementations:

#### A. `contracts/CharityPlatform.sol` (The Foundational Contract)
This is the baseline, lightweight version of the charity platform. It handles the core mechanics of crowdfunding without the complex DAO overhead.
*   **Campaign Management**: NGOs can call `createCampaign` to set a title, description, and financial goal.
*   **Donations**: Users call `donate` to send ETH directly to the campaign.
*   **Auto-Completion**: It automatically tracks `campaign.raised`. If the raised amount hits the goal, the campaign's `isComplete` flag is automatically toggled to `true`.

#### B. `contracts/CampaignManager.sol` (The Advanced DAO Contract)
This is the core monolithic smart contract currently driving the GlassBox application. It introduces advanced decentralized governance and economic game theory.
*   **Campaign Management**: Allows NGOs to create fundraising campaigns (`createCampaign`) and tracks real-time donations (`donate`). Crucially, it maps `userDonations` to track exactly who donated to what.
*   **DAO Proposals**: NGOs cannot freely withdraw funds. They must lock a financial stake (`depositStake`) and submit a formal proposal (`createProposal`).
*   **Quadratic Voting**: Prevents "whales" (wealthy donors) from hijacking votes by taking the square root of their donation amount to calculate voting power (`vote` and `sqrt` helper).
*   **Slashing & Challenging**: Donors can challenge suspicious proposals (`challengeProposal`). If a proposal is rejected, the NGO's staked funds are "slashed" (penalized) and rewarded to the challenger (`executeProposal`).
*   **Quorum Enforcement**: A proposal can only be executed if the total participation (votes) passes a minimum `quorum` threshold, preventing silent takeovers.

### 2. Backend Module (`/backend`)
A centralized bridging layer that allows administrators (NGOs) to interact with the blockchain securely without needing a browser-based wallet for automated tasks.

*   `src/config/ethers.ts`: Initializes the `ethers.js` provider and Wallet using the securely stored `PRIVATE_KEY` and `.env` variables. It defines the human-readable ABI used to parse the advanced `CampaignManager` smart contract.
*   `src/services/campaignService.ts`: The business logic layer. It wraps complex blockchain transactions (like sending ETH or formatting Wei) into clean, reusable asynchronous JavaScript functions.
*   `src/routes/campaignRoutes.ts`: The Express REST API. It exposes standard HTTP POST/GET endpoints (`/campaign`, `/proposal`, `/vote`, `/challenge`, `/stake`, `/execute`) that the frontend or external clients can hit.
*   `src/index.ts`: The main entry point that boots up the Express server and mounts the API routes.

### 3. Frontend Web App (`/frontend`)
The user-facing portal featuring a modern, professional light-theme UI.

*   `src/context/Web3Context.tsx`: Manages the user's MetaMask connection globally. It exposes the current wallet `account` and instantiated `contract` to any component that needs it.
*   `src/config/contract.ts`: Dynamically imports the smart contract address from `import.meta.env` and stores the ABI.
*   `src/pages/Home.tsx`: The landing page outlining platform statistics and the "Transparent Charity" mission statement.
*   `src/pages/CampaignList.tsx`: Fetches and displays all active campaigns from the blockchain in a grid layout.
*   `src/pages/CampaignDetails.tsx`: The primary interaction page for Donors. Shows campaign progress, verifiable contract details, and allows users to donate ETH via MetaMask directly to the blockchain.
*   `src/pages/Admin.tsx`: The DAO Admin Dashboard. This acts as a Control Panel that sends API requests to the Backend, allowing the NGO/Admin to deposit stakes, create proposals, cast votes, challenge proposals, and execute fund releases.
*   `src/index.css` & `App.css`: Defines the premium light-mode styling, frosted glass navbars, and professional drop-shadows.

---

## ⚙️ Core System Workflows

### 1. The Funding Workflow
1.  **Creation**: The NGO creates a campaign defining a goal.
2.  **Donation**: Users browse campaigns and send ETH directly to the contract. The contract records exactly how much each specific wallet address contributed.

### 2. The DAO Withdrawal Workflow
1.  **Staking**: The NGO must put their own money on the line (`depositStake`).
2.  **Proposal**: NGO requests funds. The contract calculates 10% of the requested amount and *locks* it from the NGO's stake. A 3-day voting deadline is initiated.
3.  **Quadratic Voting**: Donors evaluate the proposal's IPFS Proof (receipts, plans). They vote Yes or No. A donor who gave 100 ETH gets 10 votes (√100), ensuring fair representation.

### 3. The Security & Slashing Workflow
1.  **Challenge**: Within the first 24 hours, any user can stake their own ETH to flag a proposal as fraudulent.
2.  **Execution**: After 3 days, `executeProposal` is called.
    *   **Pass**: NGO gets requested funds + their locked stake back.
    *   **Fail**: NGO loses their locked stake (Slashing).
    *   **Failed + Challenged**: The NGO's slashed stake is given directly to the user who bravely challenged it.

---

## 🙋 User Point of View: How to Use the Platform

### As a Donor (Public User)
1.  **Connect**: Open the website and click "Connect Wallet" (MetaMask) in the top right.
2.  **Explore**: Browse the Home page and click "Explore Campaigns" to view active initiatives.
3.  **Donate**: Select a cause you care about, type in an ETH amount (e.g., 0.1 ETH), and click "Donate". MetaMask will pop up asking you to sign the transaction.
4.  **Vote (Admin Panel)**: Because you donated, you have governance power! Go to the DAO Admin tab, enter the Proposal ID, and select "Vote YES" or "Vote NO" to mathematically influence where your money goes based on quadratic voting.

### As an NGO / Platform Admin
1.  **Setup**: Go to the **DAO Admin** tab.
2.  **Fund your Operations**: Use "Deposit Stake" to lock in collateral (e.g., 0.5 ETH). You cannot withdraw funds later without this stake.
3.  **Start a Campaign**: Use "Create Campaign" to launch your charity drive.
4.  **Withdraw Funds**: Once you raise money, you cannot touch it. You must use "Create Proposal" to ask your donors for permission, providing an IPFS CID link to your expense receipts.
5.  **Finalize**: Once the voting period ends (and Quorum is met), click "Execute Proposal". If your donors trusted you and voted Yes, the requested ETH + your original locked stake arrives in your wallet immediately! If they voted No, your stake is slashed.

---

## 5. Implementation

### 5.1 Smart Contract Implementation
The core decentralized logic of GlassBox resides in `CampaignManager.sol`. This monolithic contract is responsible for handling funds, calculating quadratic voting power, and enforcing the economic game theory that secures the DAO.

**Key Security Choices:**
*   **Checks-Effects-Interactions:** State variables (like `proposal.executed = true`) are updated *before* any ETH is transferred, effectively preventing Re-entrancy attacks.
*   **Time-Locking:** Proposals are time-locked, ensuring donors have a guaranteed window to audit IPFS proofs and cast votes before funds can move.

#### `createProposal`
This function enforces that NGOs have "skin in the game" by requiring a 10% collateral stake before they can request a withdrawal.
```solidity
function createProposal(uint256 _campaignId, uint256 _amount, string memory _proofCID) external {
    // Security: Enforce 10% collateral stake to prevent spam
    uint256 requiredStake = _amount / 10;
    require(stakes[msg.sender] >= requiredStake, "Insufficient stake");
    stakes[msg.sender] -= requiredStake;

    uint256 deadline = block.timestamp + 3 days; // Time-lock
    
    // ... Initialization of Proposal struct
}
```

#### `vote` & `sqrt` (Quadratic Voting)
To prevent "whales" (wealthy donors) from hijacking the governance system, GlassBox utilizes Quadratic Voting. Voting power is calculated as the square root of the donated amount, mathematically diluting the power of massive single donations.
```solidity
function vote(uint256 _proposalId, bool _support) external {
    require(block.timestamp < proposal.deadline, "Voting period has ended");
    uint256 donationAmount = userDonations[proposal.campaignId][msg.sender];
    require(donationAmount > 0, "Only donors can vote");

    // Calculate quadratic voting power and apply absolute cap
    uint256 votingPower = sqrt(donationAmount);
    if (votingPower > 10) votingPower = 10;

    if (_support) proposal.yesVotes += votingPower;
    else proposal.noVotes += votingPower;
}

// Internal Babylonian method for integer square roots
function sqrt(uint256 y) internal pure returns (uint256 z) {
    if (y > 3) {
        z = y;
        uint256 x = y / 2 + 1;
        while (x < z) {
            z = x;
            x = (y / x + x) / 2;
        }
    } else if (y != 0) {
        z = 1;
    }
}
```

#### `executeProposal`
Acts as the final judge. If the quorum is met and the deadline has passed, it executes the transfer or triggers the slashing mechanism.
```solidity
function executeProposal(uint256 _proposalId) external {
    require(block.timestamp >= proposal.deadline, "Voting period active");
    require(!proposal.executed, "Already executed");
    
    proposal.executed = true; // State change before transfer (Security)
    
    if (proposal.yesVotes > proposal.noVotes) {
        // Approve: Transfer funds to NGO and return their stake
    } else if (proposal.challenged) {
        // Slashing: Reward challenger with the NGO's locked stake
    }
}
```

### 5.2 Backend Implementation
While the frontend interacts directly with the blockchain for write-operations (to maintain pure decentralization), an Express.js Node backend is utilized to provide high-speed, read-heavy abstractions and data caching.

*   **REST API Architecture:** Express routes handle incoming HTTP requests from the frontend, ensuring the client isn't bogged down by heavy RPC blockchain queries.
*   **`campaignService.ts`:** This abstraction layer wraps `ethers.js` logic. Instead of the frontend looping through massive blockchain arrays, this service efficiently queries the blockchain, formats the raw BigInt data into human-readable JSON, and serves it to the frontend.
*   **Private Key Signer:** The backend relies on a `.env` injected `PRIVATE_KEY` to instantiate a server-side `ethers.Wallet`. While user transactions are signed securely in the browser via MetaMask, this backend wallet acts as an administrative signer capable of running automated background indexing or scheduled cron-jobs without user intervention.

### 5.3 Frontend Implementation
The user interface is built with React and TypeScript, focusing heavily on a seamless Web3 user experience.

*   **Web3Context & MetaMask Integration:** A global React Context (`Web3Context.tsx`) manages the `ethers.BrowserProvider`. It handles the lifecycle of the user's connection, automatically prompts MetaMask for signatures, listens for network/account changes, and exposes an instantiated `contract` object to all child components.
*   **Donor-Facing Campaign Pages (`CampaignDetails.tsx`):** Designed for transparency. This page displays real-time donation progress, verifiable smart contract addresses, and allows donors to instantly transfer ETH. Crucially, it features a dynamic "NGO Control Panel" that mathematically hides itself from normal users, rendering only if the connected MetaMask wallet perfectly matches the wallet of the campaign's creator.
*   **DAO Admin Dashboard (`Admin.tsx`):** The decentralized governance portal. Here, users can query active proposals, review IPFS proof links (flagged dynamically if challenged), cast their quadratic votes, and trigger the final execution of proposals.

### 5.4 Deployment
The deployment pipeline guarantees environment parity between local testing and the live blockchain.

*   **Smart Contract Deployment:** The Solidity contracts were compiled using `solc ^0.8.28` and deployed to the **Ethereum Sepolia Testnet** using Remix/Hardhat. 
*   **Contract Verification:** Following deployment, the contract bytecode was verified on Etherscan, allowing anyone to publicly audit the exact source code running on the blockchain.
*   **Environment Configuration:** The system relies on strict environment variable management. The Sepolia contract address is injected dynamically via a `VITE_CONTRACT_ADDRESS` variable in the frontend `.env` file. This architecture ensures the codebase can instantly swap between a local Hardhat node and the live Mainnet simply by swapping the environment string, requiring zero hardcoded changes.
