import React, { createContext, useContext, useState, useEffect } from 'react';
import { ethers } from 'ethers';
import { CONTRACT_ADDRESS, campaignManagerABI } from '../config/contract';

declare global {
  interface Window {
    ethereum: any;
  }
}

interface Web3ContextType {
  account: string | null;
  contract: ethers.Contract | null;
  readOnlyContract: ethers.Contract | null;
  connectWallet: () => Promise<void>;
  isLoading: boolean;
  error: string | null;
}

const Web3Context = createContext<Web3ContextType>({} as Web3ContextType);

export const Web3Provider: React.FC<{children: React.ReactNode}> = ({ children }) => {
  const [account, setAccount] = useState<string | null>(null);
  const [contract, setContract] = useState<ethers.Contract | null>(null);
  const [readOnlyContract, setReadOnlyContract] = useState<ethers.Contract | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Initialize read-only contract on load
  useEffect(() => {
    if (window.ethereum) {
      const provider = new ethers.BrowserProvider(window.ethereum);
      setReadOnlyContract(new ethers.Contract(CONTRACT_ADDRESS, campaignManagerABI, provider));
      
      // Auto-connect if permission already granted
      provider.listAccounts().then(accounts => {
        if (accounts.length > 0) {
          connectWallet();
        }
      });
    }
  }, []);

  const connectWallet = async () => {
    if (typeof window.ethereum !== 'undefined') {
      try {
        setIsLoading(true);
        setError(null);
        
        const provider = new ethers.BrowserProvider(window.ethereum);
        await provider.send("eth_requestAccounts", []);
        const signer = await provider.getSigner();
        const address = await signer.getAddress();
        
        const contractInstance = new ethers.Contract(CONTRACT_ADDRESS, campaignManagerABI, signer);
        
        setAccount(address);
        setContract(contractInstance);
      } catch (err: any) {
        console.error(err);
        setError(err.message || "Failed to connect to MetaMask");
      } finally {
        setIsLoading(false);
      }
    } else {
      setError("Please install MetaMask to use this dApp");
      alert("Please install MetaMask!");
    }
  };

  // Listen for account changes
  useEffect(() => {
    if (window.ethereum) {
      window.ethereum.on('accountsChanged', (accounts: string[]) => {
        if (accounts.length > 0) {
           window.location.reload();
        } else {
          setAccount(null);
          setContract(null);
        }
      });
    }
  }, []);

  return (
    <Web3Context.Provider value={{ account, contract, readOnlyContract, connectWallet, isLoading, error }}>
      {children}
    </Web3Context.Provider>
  );
};

export const useWeb3 = () => useContext(Web3Context);
