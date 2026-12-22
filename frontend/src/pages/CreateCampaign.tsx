import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWeb3 } from '../context/web3';
import { ethers } from 'ethers';
import { getErrorMessage } from '../lib/errors';

const CreateCampaign: React.FC = () => {
  const { contract, account } = useWeb3();
  const navigate = useNavigate();
  
  const [title, setTitle] = useState('');
  const [goal, setGoal] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!account || !contract) {
      setErrorMsg("Please connect your MetaMask wallet first");
      setStatus('error');
      return;
    }

    try {
      setStatus('loading');
      setErrorMsg('');
      
      const goalInWei = ethers.parseEther(goal.toString());
      const tx = await contract.createCampaign(title, goalInWei);
      
      await tx.wait(); // Wait for confirmation
      
      setStatus('success');
      setTimeout(() => navigate('/campaigns'), 2000);
    } catch (err: unknown) {
      console.error(err);
      setErrorMsg(getErrorMessage(err));
      setStatus('error');
    }
  };

  return (
    <div className="fade-in" style={{ maxWidth: '600px', margin: '0 auto', padding: '2rem' }}>
      <h1 className="page-title">Start a New Campaign</h1>
      
      <div className="card">
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div className="input-group">
            <label style={{ marginBottom: '0.5rem', fontWeight: '500' }}>Campaign Title</label>
            <input 
              type="text" 
              style={{ padding: '0.8rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--background)', color: 'var(--text-main)', fontSize: '1rem' }} 
              value={title} 
              onChange={(e) => setTitle(e.target.value)} 
              required 
              placeholder="e.g., Clean Water Initiative"
            />
          </div>
          
          <div className="input-group">
            <label style={{ marginBottom: '0.5rem', fontWeight: '500' }}>Funding Goal (ETH)</label>
            <input 
              type="number" 
              step="0.001" 
              min="0.001" 
              style={{ padding: '0.8rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--background)', color: 'var(--text-main)', fontSize: '1rem' }} 
              value={goal} 
              onChange={(e) => setGoal(e.target.value)} 
              required 
              placeholder="e.g., 5.0"
            />
          </div>

          {status === 'error' && <div style={{ color: '#ef4444', padding: '1rem', background: 'rgba(239, 68, 68, 0.1)', borderRadius: '8px' }}>{errorMsg}</div>}
          {status === 'success' && <div style={{ color: '#10b981', padding: '1rem', background: 'rgba(16, 185, 129, 0.1)', borderRadius: '8px' }}>Campaign created successfully! Redirecting...</div>}

          <button 
            type="submit" 
            className="btn btn-primary" 
            disabled={status === 'loading'}
            style={{ marginTop: '1rem', padding: '1rem', fontSize: '1.1rem' }}
          >
            {status === 'loading' ? 'Processing Transaction...' : 'Create Campaign'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default CreateCampaign;
