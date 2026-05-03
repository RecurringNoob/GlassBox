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
          <div style={{marginTop: '2rem', padding: '1rem', background: 'rgba(30, 41, 59, 0.5)', border: '1px solid var(--border)', borderRadius: '8px'}}>
            <h4>Blockchain Verification</h4>
            <ul style={{listStylePosition: 'inside', marginTop: '1rem', color: 'var(--text-muted)'}}>
              <li><strong>Smart Contract:</strong> {activeContract?.target as string}</li>
              <li><strong>Campaign ID:</strong> {campaign.id}</li>
              <li><strong>Status:</strong> {campaign.active ? 'Accepting Donations' : 'Closed'}</li>
            </ul>
          </div>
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
