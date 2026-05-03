import React, { useState } from 'react';
import './Admin.css';

const API_BASE = 'http://localhost:3001';

const Admin: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  // Form states
  const [campaignTitle, setCampaignTitle] = useState('');
  const [campaignGoal, setCampaignGoal] = useState('');

  const [stakeAmount, setStakeAmount] = useState('');

  const [propCampaignId, setPropCampaignId] = useState('');
  const [propAmount, setPropAmount] = useState('');
  const [propCID, setPropCID] = useState('');

  const [votePropId, setVotePropId] = useState('');
  const [voteSupport, setVoteSupport] = useState(true);

  const [challengePropId, setChallengePropId] = useState('');
  const [challengeAmount, setChallengeAmount] = useState('');

  const [execPropId, setExecPropId] = useState('');

  const handleApiCall = async (endpoint: string, payload: any) => {
    setLoading(true);
    setMessage('');
    try {
      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.success) {
        setMessage(`Success! Tx Hash: ${data.transactionHash}`);
      } else {
        setMessage(`Error: ${data.error}`);
      }
    } catch (err: any) {
      setMessage(`Request failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fade-in admin-container">
      <div className="admin-header">
        <h1>Admin & DAO Dashboard</h1>
        <p className="text-muted">Interact with backend APIs for advanced smart contract features.</p>
        
        {message && (
          <div className={`admin-message ${message.startsWith('Error') ? 'error' : 'success'}`}>
            {message}
          </div>
        )}
      </div>

      <div className="admin-grid">
        {/* 1. Create Campaign */}
        <div className="card admin-card">
          <h3>1. Create Campaign</h3>
          <p className="text-muted">Create a new charity initiative.</p>
          <input type="text" placeholder="Campaign Title" value={campaignTitle} onChange={e => setCampaignTitle(e.target.value)} className="admin-input" />
          <input type="number" placeholder="Goal (ETH)" value={campaignGoal} onChange={e => setCampaignGoal(e.target.value)} className="admin-input" />
          <button className="btn btn-primary full-width-btn" disabled={loading} onClick={() => handleApiCall('/campaign', { title: campaignTitle, goal: campaignGoal })}>Create Campaign</button>
        </div>

        {/* 2. Deposit Stake */}
        <div className="card admin-card">
          <h3>2. Deposit Stake</h3>
          <p className="text-muted">Lock ETH to back future proposals.</p>
          <input type="number" placeholder="Amount (ETH)" value={stakeAmount} onChange={e => setStakeAmount(e.target.value)} className="admin-input" />
          <button className="btn btn-primary full-width-btn" disabled={loading} onClick={() => handleApiCall('/stake', { amount: stakeAmount })}>Deposit Stake</button>
        </div>

        {/* 3. Create Proposal */}
        <div className="card admin-card">
          <h3>3. Create Proposal</h3>
          <p className="text-muted">Request funds (Requires 10% stake).</p>
          <input type="number" placeholder="Campaign ID" value={propCampaignId} onChange={e => setPropCampaignId(e.target.value)} className="admin-input" />
          <input type="number" placeholder="Amount (ETH)" value={propAmount} onChange={e => setPropAmount(e.target.value)} className="admin-input" />
          <input type="text" placeholder="Proof CID (IPFS)" value={propCID} onChange={e => setPropCID(e.target.value)} className="admin-input" />
          <button className="btn btn-primary full-width-btn" disabled={loading} onClick={() => handleApiCall('/proposal', { campaignId: Number(propCampaignId), amount: propAmount, proofCID: propCID })}>Create Proposal</button>
        </div>

        {/* 4. Vote */}
        <div className="card admin-card">
          <h3>4. Vote on Proposal</h3>
          <p className="text-muted">Quadratic voting for donors.</p>
          <input type="number" placeholder="Proposal ID" value={votePropId} onChange={e => setVotePropId(e.target.value)} className="admin-input" />
          <select value={voteSupport ? 'yes' : 'no'} onChange={e => setVoteSupport(e.target.value === 'yes')} className="admin-input">
            <option value="yes">Vote YES</option>
            <option value="no">Vote NO</option>
          </select>
          <button className="btn btn-primary full-width-btn" disabled={loading} onClick={() => handleApiCall('/vote', { proposalId: Number(votePropId), support: voteSupport })}>Cast Vote</button>
        </div>

        {/* 5. Challenge */}
        <div className="card admin-card">
          <h3>5. Challenge Proposal</h3>
          <p className="text-muted">Stake ETH to challenge (first 24h).</p>
          <input type="number" placeholder="Proposal ID" value={challengePropId} onChange={e => setChallengePropId(e.target.value)} className="admin-input" />
          <input type="number" placeholder="Stake Amount (ETH)" value={challengeAmount} onChange={e => setChallengeAmount(e.target.value)} className="admin-input" />
          <button className="btn btn-primary full-width-btn" disabled={loading} onClick={() => handleApiCall('/challenge', { proposalId: Number(challengePropId), amount: challengeAmount })}>Challenge</button>
        </div>

        {/* 6. Execute */}
        <div className="card admin-card">
          <h3>6. Execute Proposal</h3>
          <p className="text-muted">Execute after 3-day deadline.</p>
          <input type="number" placeholder="Proposal ID" value={execPropId} onChange={e => setExecPropId(e.target.value)} className="admin-input" />
          <button className="btn btn-primary full-width-btn" disabled={loading} onClick={() => handleApiCall('/execute', { proposalId: Number(execPropId) })}>Execute</button>
        </div>
      </div>
    </div>
  );
};

export default Admin;
