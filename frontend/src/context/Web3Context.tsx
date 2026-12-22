import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ethers } from 'ethers';
import { CONTRACT_ADDRESS, campaignManagerABI } from '../config/contract';
import { getErrorMessage } from '../lib/errors';
import { Web3Context } from './web3';

export const Web3Provider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [account, setAccount] = useState<string | null>(null);
  const [contract, setContract] = useState<ethers.Contract | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Derived, not state: a provider-backed contract for reads, available before connecting a wallet.
  const readOnlyContract = useMemo(() => {
    if (!window.ethereum || !CONTRACT_ADDRESS) return null;
    return new ethers.Contract(CONTRACT_ADDRESS, campaignManagerABI, new ethers.BrowserProvider(window.ethereum));
  }, []);

  const connectWallet = useCallback(async () => {
    if (!window.ethereum) {
      setError('MetaMask not found. Install it to use this dApp.');
      return;
    }
    try {
      setIsLoading(true);
      setError(null);
      const provider = new ethers.BrowserProvider(window.ethereum);
      await provider.send('eth_requestAccounts', []);
      const signer = await provider.getSigner();
      setAccount(await signer.getAddress());
      setContract(new ethers.Contract(CONTRACT_ADDRESS, campaignManagerABI, signer));
    } catch (err: unknown) {
      console.error(err);
      setError(getErrorMessage(err, 'Failed to connect to MetaMask'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Silently reconnect if the site was already authorised in a previous session.
  useEffect(() => {
    const eth = window.ethereum;
    if (!eth) return;
    let cancelled = false;
    new ethers.BrowserProvider(eth).listAccounts().then(accounts => {
      if (!cancelled && accounts.length > 0) void connectWallet();
    });
    return () => { cancelled = true; };
  }, [connectWallet]);

  // React to wallet changes, and clean the listeners up.
  useEffect(() => {
    const eth = window.ethereum;
    if (!eth) return;
    const onAccountsChanged = (accounts: string[]) => {
      if (accounts.length > 0) {
        window.location.reload();
      } else {
        setAccount(null);
        setContract(null);
      }
    };
    // Switching network invalidates every cached contract/provider object, so reload.
    const onChainChanged = () => window.location.reload();
    eth.on('accountsChanged', onAccountsChanged);
    eth.on('chainChanged', onChainChanged);
    return () => {
      eth.removeListener('accountsChanged', onAccountsChanged);
      eth.removeListener('chainChanged', onChainChanged);
    };
  }, []);

  return (
    <Web3Context.Provider value={{ account, contract, readOnlyContract, connectWallet, isLoading, error }}>
      {children}
    </Web3Context.Provider>
  );
};
