import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useWeb3 } from '../context/Web3Context';
import { ethers } from 'ethers';

const CampaignDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { contract, readOnlyContract, account } = useWeb3();
  const activeContract = contract || readOnlyContract;
  
  const [campaign, setCampaign] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  
  const [donationAmount, setDonationAmount] = useState('');
  const [txStatus, setTxStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [txMessage, setTxMessage] = useState('');

  // NGO Control Panel states
  const [propAmount, setPropAmount] = useState('');
  const [propCID, setPropCID] = useState('');
  const [stakeAmount, setStakeAmount] = useState('');
  const [ngoTxStatus, setNgoTxStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [ngoTxMessage, setNgoTxMessage] = useState('');

  const fetchCampaign = useCallback(async () => {
    if (!activeContract || !id) return;
    try {
      const c = await activeContract.getCampaign(id);
      setCampaign({
        id: Number(id),
        ngo: c.ngo,
        title: c.title,
        goal: ethers.formatEther(c.goal),
        raised: ethers.formatEther(c.raised),
        active: c.active
      });
    } catch (err) {
      console.error("Failed to fetch campaign details", err);
    } finally {
      setIsLoading(false);
    }
  }, [activeContract, id]);

  useEffect(() => {
    fetchCampaign();
  }, [fetchCampaign]);

  const handleDonate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!account || !contract) {
      setTxMessage("Please connect your wallet first.");
      setTxStatus('error');
      return;
    }

    try {
      setTxStatus('loading');
      setTxMessage('Waiting for approval in MetaMask...');
      
      const amountInWei = ethers.parseEther(donationAmount.toString());
      const tx = await contract.donate(id, { value: amountInWei });
      
      setTxMessage(`Transaction sent! Waiting for confirmation...\nHash: ${tx.hash.substring(0, 15)}...`);
      await tx.wait();
      
      setTxStatus('success');
      setTxMessage('Donation successful! Thank you for your contribution.');
      setDonationAmount('');
      
      // Refresh campaign data immediately
      fetchCampaign();
      
    } catch (err: any) {
      console.error(err);
      setTxStatus('error');
      setTxMessage(err.reason || err.message || "Donation failed");
    }
  };

  if (isLoading) return <div className="fade-in" style={{textAlign: 'center', padding: '4rem'}}><h2>Loading campaign data...</h2></div>;
  if (!campaign) return <div className="fade-in" style={{textAlign: 'center', padding: '4rem'}}><h2>Campaign not found</h2><Link to="/campaigns" className="btn btn-primary">Back to Campaigns</Link></div>;

  const progress = Math.min((Number(campaign.raised) / Number(campaign.goal)) * 100, 100) || 0;
  const isCreator = account && campaign.ngo && account.toLowerCase() === campaign.ngo.toLowerCase();

  const executeNgoTx = async (action: () => Promise<any>, successMsg: string) => {
    if (!contract || !account) return;
    setNgoTxStatus('loading');
    setNgoTxMessage('Waiting for MetaMask approval...');
    try {
      const tx = await action();
      setNgoTxMessage(`Transaction sent! Waiting for confirmation...\nHash: ${tx.hash.substring(0, 15)}...`);
      await tx.wait();
      setNgoTxStatus('success');
      setNgoTxMessage(`Success: ${successMsg}`);
    } catch (err: any) {
      console.error(err);
      setNgoTxStatus('error');
      setNgoTxMessage(err.reason || err.shortMessage || err.message || "Transaction failed");
    }
  };

  return (
    <div className="fade-in campaign-details">
      <div className="details-header">
        <h1>{campaign.title}</h1>
        <p style={{fontFamily: 'monospace', color: 'var(--text-muted)', marginTop: '0.5rem'}}>Creator: {campaign.ngo}</p>
      </div>
      
      <div className="details-content card">
        <div className="details-main">
          <h3>About this campaign</h3>
          <p>This campaign is recorded transparently on the Ethereum blockchain. Every donation is completely traceable and immutable.</p>
          <div style={{marginTop: '2rem', padding: '1rem', background: 'var(--surface-light)', border: '1px solid var(--border)', borderRadius: '8px'}}>
            <h4>Blockchain Verification</h4>
            <ul style={{listStylePosition: 'inside', marginTop: '1rem', color: 'var(--text-main)'}}>
              <li><strong>Smart Contract:</strong> {activeContract?.target as string}</li>
              <li><strong>Campaign ID:</strong> {campaign.id}</li>
              <li><strong>Status:</strong> {campaign.active ? 'Accepting Donations' : 'Closed'}</li>
            </ul>
          </div>

          {isCreator && (
            <div style={{marginTop: '2rem', padding: '1.5rem', background: 'rgba(37, 99, 235, 0.05)', border: '1px solid var(--primary)', borderRadius: '8px'}}>
              <h3 style={{color: 'var(--primary)', marginBottom: '1rem'}}>NGO Control Panel</h3>
              
              <div style={{marginBottom: '1.5rem'}}>
                <h4>Deposit Stake</h4>
                <p className="text-muted" style={{fontSize: '0.9rem', marginBottom: '0.5rem'}}>Lock ETH collateral to back your withdrawal proposals.</p>
                <div style={{display: 'flex', gap: '1rem'}}>
                  <input type="number" placeholder="Amount (ETH)" className="donation-input" style={{flex: 1}} value={stakeAmount} onChange={e => setStakeAmount(e.target.value)} />
                  <button className="btn btn-primary" onClick={() => executeNgoTx(() => contract.depositStake({ value: ethers.parseEther(stakeAmount.toString()) }), "Stake Deposited!")}>Deposit</button>
                </div>
              </div>

              <div>
                <h4>Request Withdrawal</h4>
                <p className="text-muted" style={{fontSize: '0.9rem', marginBottom: '0.5rem'}}>Create a DAO proposal to withdraw funds (Requires 10% locked stake).</p>
                <div style={{display: 'flex', flexDirection: 'column', gap: '0.5rem'}}>
                  <input type="number" placeholder="Amount (ETH)" className="donation-input" value={propAmount} onChange={e => setPropAmount(e.target.value)} />
                  <input type="text" placeholder="Proof CID (IPFS Link)" className="donation-input" value={propCID} onChange={e => setPropCID(e.target.value)} />
                  <button className="btn btn-primary" onClick={() => executeNgoTx(() => contract.createProposal(Number(id), ethers.parseEther(propAmount.toString()), propCID), "Proposal Created!")}>Create Proposal</button>
                </div>
              </div>

              {ngoTxStatus === 'error' && <div style={{ color: '#ef4444', fontSize: '0.9rem', marginTop: '1rem' }}>{ngoTxMessage}</div>}
              {ngoTxStatus === 'success' && <div style={{ color: '#10b981', fontSize: '0.9rem', marginTop: '1rem' }}>{ngoTxMessage}</div>}
              {ngoTxStatus === 'loading' && <div style={{ color: '#6366f1', fontSize: '0.9rem', marginTop: '1rem' }}>{ngoTxMessage}</div>}
            </div>
          )}
        </div>
        
        <div className="details-sidebar">
          <div className="funding-status">
            <h2>{Number(campaign.raised).toFixed(4)} ETH</h2>
            <p className="text-muted">raised of {campaign.goal} ETH goal</p>
            
            <div className="progress-container">
              <div className="progress-bar" style={{ width: `${progress}%` }}></div>
            </div>
          </div>

          {campaign.active ? (
            <form className="donation-form" onSubmit={handleDonate}>
              <div className="input-group">
                <input 
                  type="number" 
                  step="0.0001" 
                  min="0.0001" 
                  placeholder="Amount in ETH" 
                  value={donationAmount}
                  onChange={(e) => setDonationAmount(e.target.value)}
                  required
                  className="donation-input"
                  disabled={txStatus === 'loading'}
                />
              </div>
              
              {txStatus === 'error' && <div style={{ color: '#ef4444', fontSize: '0.9rem', marginTop: '0.5rem' }}>{txMessage}</div>}
              {txStatus === 'success' && <div style={{ color: '#10b981', fontSize: '0.9rem', marginTop: '0.5rem' }}>{txMessage}</div>}
              {txStatus === 'loading' && <div style={{ color: '#6366f1', fontSize: '0.9rem', marginTop: '0.5rem' }}>{txMessage}</div>}

              <button type="submit" className="btn btn-primary full-width-btn" disabled={txStatus === 'loading'}>
                {txStatus === 'loading' ? 'Processing...' : 'Donate ETH'}
              </button>
            </form>
          ) : (
            <div style={{padding: '1rem', textAlign: 'center', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', borderRadius: '8px'}}>
              This campaign is no longer active.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default CampaignDetails;
