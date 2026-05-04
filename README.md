# 🌍 GlassBox: Decentralized Charity DAO

GlassBox is a full-stack, blockchain-powered platform designed to solve the fundamental problem of trust in philanthropy. By utilizing Ethereum smart contracts, DAO-based governance, and a staking/slashing mechanism, it ensures that funds are only released to NGOs when donors collectively agree that the funds will be used appropriately.

Video Link : https://drive.google.com/drive/folders/1qjV8kRrae4tEqNblGp6nY7PhD96WJtif?usp=sharing
## ✨ Key Features

*   **Transparent Crowdfunding**: Anyone can launch a campaign. Donors send ETH directly to an immutable smart contract.
*   **DAO Governance**: NGOs cannot simply withdraw funds. They must submit a formal Proposal containing IPFS documentation (receipts/quotes).
*   **Quadratic Voting**: Donors vote YES or NO on withdrawal proposals. Voting power is calculated using the square root of the donated amount, preventing wealthy "whales" from hijacking the charity.
*   **Staking & Slashing Game Theory**: NGOs must lock a 10% collateral stake when asking for money. If donors discover the IPFS receipts are fake and reject the proposal, the NGO's stake is "slashed" and rewarded to the user who challenged it.

## 🏗 Project Architecture

This project is divided into three main modules:
*   `contracts/`: Solidity smart contracts containing the DAO logic, tested with **Foundry** and deployed via **Hardhat**.
*   `backend/`: Node.js Express server utilizing TypeScript and Ethers.js to cache data and abstract complex blockchain queries.
*   `frontend/`: A modern React application using Vite, TypeScript, and MetaMask integration for Web3 wallet connectivity.

## 🛠 Prerequisites

*   Node.js (v18+ recommended)
*   MetaMask Browser Extension
*   [Foundry](https://getfoundry.sh/) (For running smart contract tests)

## 🚀 Setup Instructions

### 1. Smart Contracts & Testing
The contracts utilize Foundry for rigorous edge-case testing and coverage analysis.

1. Navigate to the `contracts` directory:
   ```bash
   cd contracts
   ```
2. Install Hardhat dependencies:
   ```bash
   npm install
   ```
3. Run the Foundry Testing Suite:
   ```bash
   forge test
   ```
4. View Code Coverage (Currently ~93% Line Coverage):
   ```bash
   forge coverage
   ```

### 2. Backend Server
The backend handles heavy read-operations from the blockchain API.

1. Navigate to the `backend` directory:
   ```bash
   cd backend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Configure environment variables (create a `.env` file):
   ```env
   RPC_URL=https://eth-sepolia.g.alchemy.com/v2/YOUR_API_KEY
   PRIVATE_KEY=your_wallet_private_key
   CONTRACT_ADDRESS=your_deployed_contract_address
   ```
4. Start the server:
   ```bash
   npm run dev
   ```

### 3. Frontend Web App
The user-facing portal for both Donors and NGOs.

1. Navigate to the `frontend` directory:
   ```bash
   cd frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Configure environment variables (create a `.env` file):
   ```env
   VITE_CONTRACT_ADDRESS=your_deployed_contract_address
   ```
4. Start the React App:
   ```bash
   npm run dev
   ```

## 💻 Technologies Used
*   **Frontend**: React, TypeScript, Vite, React Router, Ethers.js v6.
*   **Backend**: Node.js, Express, TypeScript.
*   **Blockchain**: Solidity (v0.8.28), Foundry (Testing), Hardhat (Deployment), Ethereum Sepolia Testnet.
