# 🌍 GiveChain: Transparent Charity DAO System - Context & Architecture

GiveChain is a decentralized, blockchain-powered charity platform designed to solve the fundamental problem of trust in philanthropy. By utilizing Ethereum smart contracts, DAO-based governance, and a staking/slashing mechanism, it ensures that funds are only released to NGOs when the donors collectively agree that the funds will be used appropriately.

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
This is the core monolithic smart contract currently driving the GiveChain application. It introduces advanced decentralized governance and economic game theory.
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
