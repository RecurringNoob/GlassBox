# GlassBox frontend

React 19 + Vite + TypeScript + ethers v6. Talks to the contract directly through MetaMask.

```bash
cp .env.example .env     # set VITE_CONTRACT_ADDRESS
npm ci
npm run dev              # http://localhost:5173
npm run lint && npm run build
npm run check:abi        # needs `forge build` in ../contracts; fails if the ABI drifts from the contract
```
