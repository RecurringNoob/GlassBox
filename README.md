# Transparent Charity System (Ethereum)

A full-stack, blockchain-based platform for transparent charitable donations.

## Project Structure

This project is divided into three main parts:
- `contracts/`: Solidity smart contracts using Hardhat.
- `backend/`: Node.js Express server with TypeScript and ethers.js.
- `frontend/`: React application using Vite and TypeScript.

## Prerequisites

- Node.js (v18+ recommended)
- npm or yarn

## Setup Instructions

### 1. Smart Contracts
1. Navigate to the `contracts` directory:
   ```bash
   cd contracts
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Compile the contracts:
   ```bash
   npx hardhat compile
   ```
4. (Optional) Run a local Hardhat node:
   ```bash
   npx hardhat node
   ```

### 2. Backend Server
1. Navigate to the `backend` directory:
   ```bash
   cd backend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Configure environment variables:
   - Make sure `.env` is properly set (e.g., `PORT`, `RPC_URL`).
4. Start the development server:
   ```bash
   npm run dev
   ```
   *(Ensure you have a dev script in `package.json`, e.g., `"dev": "ts-node src/index.ts"`)*

### 3. Frontend Client
1. Navigate to the `frontend` directory:
   ```bash
   cd frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the Vite development server:
   ```bash
   npm run dev
   ```

## Technologies Used
- **Frontend**: React, TypeScript, Vite, React Router, vanilla CSS (modern dark theme).
- **Backend**: Node.js, Express, TypeScript, dotenv.
- **Blockchain**: Solidity, Ethers.js, Hardhat.