import { createContext, useContext } from 'react';
import type { ethers } from 'ethers';

/** Minimal EIP-1193 provider surface we rely on (what MetaMask injects as window.ethereum). */
export interface EthereumProvider extends ethers.Eip1193Provider {
  on(event: 'accountsChanged', handler: (accounts: string[]) => void): void;
  on(event: 'chainChanged', handler: () => void): void;
  removeListener(event: 'accountsChanged', handler: (accounts: string[]) => void): void;
  removeListener(event: 'chainChanged', handler: () => void): void;
}

declare global {
  interface Window {
    ethereum?: EthereumProvider;
  }
}

export interface Web3ContextType {
  account: string | null;
  /** Signer-backed contract: can send transactions. Null until a wallet is connected. */
  contract: ethers.Contract | null;
  /** Provider-backed contract: reads only. Available as soon as a wallet extension exists. */
  readOnlyContract: ethers.Contract | null;
  connectWallet: () => Promise<void>;
  isLoading: boolean;
  error: string | null;
}

export const Web3Context = createContext<Web3ContextType>({
  account: null,
  contract: null,
  readOnlyContract: null,
  connectWallet: async () => {},
  isLoading: false,
  error: null,
});

export const useWeb3 = () => useContext(Web3Context);
