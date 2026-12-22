import React, { useState } from 'react';
import { useWeb3 } from '../context/web3';
import { ethers } from 'ethers';
import { VOTE_DECIMALS } from '../config/contract';
import { getErrorMessage } from '../lib/errors';
import './Admin.css';

interface ProposalInfo {
  campaignId: string;
  amount: string;
  yesVotes: string;
  noVotes: string;
  deadline: string;
  executed: boolean;
  proofCID: string;
  challenged: boolean;
}

const Admin: React.FC = () => {
  const { contract, account } = useWeb3();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  // Form states
  const [campaignTitle, setCampaignTitle] = useState('');
  const [campaignGoal, setCampaignGoal] = useState('');

  const [withdrawAmount, setWithdrawAmount] = useState('');

  const [votePropId, setVotePropId] = useState('');
  const [voteSupport, setVoteSupport] = useState(true);

  const [challengePropId, setChallengePropId] = useState('');
  const [challengeAmount, setChallengeAmount] = useState('');

  const [execPropId, setExecPropId] = useState('');

  // View Proposal states
  const [viewPropId, setViewPropId] = useState('');
  const [propInfo, setPropInfo] = useState<ProposalInfo | null>(null);

  const executeTx = async (action: () => Promise<ethers.ContractTransactionResponse>, successMsg: string) => {
    if (!contract || !account) {
      setMessage("Error: Please connect your MetaMask wallet first.");
      return;
    }
    setLoading(true);
    setMessage('');
    try {
      const tx = await action();
      setMessage(`Waiting for confirmation... Tx Hash: ${tx.hash.substring(0, 15)}...`);
      await tx.wait();
      setMessage(`Success: ${successMsg}`);
    } catch (err: unknown) {
      console.error(err);
      setMessage(`Error: ${getErrorMessage(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const handleViewProposal = async () => {
    if (!contract) return setMessage("Error: Please connect wallet.");
    setLoading(true);
    setMessage('');
    try {
      // Use the auto-generated proposals getter to access the challenged boolean
      const data = await contract.proposals(Number(viewPropId));
      setPropInfo({
        campaignId: data.campaignId.toString(),
        amount: ethers.formatEther(data.amount),
        yesVotes: ethers.formatUnits(data.yesVotes, VOTE_DECIMALS),
        noVotes: ethers.formatUnits(data.noVotes, VOTE_DECIMALS),
        deadline: new Date(Number(data.deadline) * 1000).toLocaleString(),
        executed: data.executed,
        proofCID: data.proofCID,
        challenged: data.challenged
      });
      setMessage("Proposal info fetched successfully!");
    } catch (err: unknown) {
      setPropInfo(null);
      setMessage(`Error: ${getErrorMessage(err)}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fade-in admin-container">
      <div className="admin-header">
        <h1>DAO Governance Dashboard</h1>
        <p className="text-muted">Interact directly with the smart contract using your MetaMask wallet.</p>
        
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
          <p className="text-muted">Register a new charity (Your wallet becomes the NGO).</p>
          <input type="text" placeholder="Campaign Title" value={campaignTitle} onChange={e => setCampaignTitle(e.target.value)} className="admin-input" />
          <input type="number" placeholder="Goal (ETH)" value={campaignGoal} onChange={e => setCampaignGoal(e.target.value)} className="admin-input" />
          <button className="btn btn-primary full-width-btn" disabled={loading} 
            onClick={() => executeTx(() => contract!.createCampaign(campaignTitle, ethers.parseEther(campaignGoal.toString())), "Campaign Created!")}>
            Create Campaign
          </button>
        </div>

        {/* 2. Check Proposal Status */}
        <div className="card admin-card">
          <h3>2. Check Proposal Status</h3>
          <p className="text-muted">Anyone: See vote counts and deadline.</p>
          <div style={{display: 'flex', gap: '0.5rem'}}>
            <input type="number" placeholder="Proposal ID" value={viewPropId} onChange={e => setViewPropId(e.target.value)} className="admin-input" style={{flex: 1}} />
            <button className="btn btn-primary" disabled={loading} onClick={handleViewProposal}>View</button>
          </div>
          {propInfo && (
            <div style={{marginTop: '1rem', padding: '0.8rem', background: 'var(--surface-light)', borderRadius: '6px', fontSize: '0.9rem', color: 'var(--text-main)'}}>
              <div><strong>Amount:</strong> {propInfo.amount} ETH</div>
              <div style={{display: 'flex', gap: '1rem', marginTop: '0.5rem'}}>
                <span style={{color: '#10b981'}}><strong>YES:</strong> {propInfo.yesVotes}</span>
                <span style={{color: '#ef4444'}}><strong>NO:</strong> {propInfo.noVotes}</span>
              </div>
              <div style={{marginTop: '0.5rem'}}><strong>Deadline:</strong> {propInfo.deadline}</div>
              <div style={{marginTop: '0.5rem'}}>
                <strong>Proof:</strong>{' '}
                <a href={`https://ipfs.io/ipfs/${propInfo.proofCID}`} target="_blank" rel="noopener noreferrer" style={{color: 'var(--primary)', textDecoration: 'underline'}}>
                  {propInfo.proofCID.length > 20 ? `${propInfo.proofCID.substring(0, 20)}...` : propInfo.proofCID}
                </a>
              </div>
              <div style={{marginTop: '0.5rem'}}><strong>Status:</strong> {propInfo.executed ? "Executed" : "Pending"}</div>
              
              {propInfo.challenged && (
                <div style={{marginTop: '0.8rem', padding: '0.5rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: '1px solid #ef4444', borderRadius: '4px', fontWeight: 'bold', textAlign: 'center'}}>
                  ⚠️ THIS PROPOSAL HAS BEEN CHALLENGED!
                </div>
              )}
            </div>
          )}
        </div>

        {/* 3. Vote */}
        <div className="card admin-card">
          <h3>3. Vote on Proposal</h3>
          <p className="text-muted">Donors: Use your Quadratic Voting power.</p>
          <input type="number" placeholder="Proposal ID" value={votePropId} onChange={e => setVotePropId(e.target.value)} className="admin-input" />
          <select value={voteSupport ? 'yes' : 'no'} onChange={e => setVoteSupport(e.target.value === 'yes')} className="admin-input">
            <option value="yes">Vote YES</option>
            <option value="no">Vote NO</option>
          </select>
          <button className="btn btn-primary full-width-btn" disabled={loading} 
            onClick={() => executeTx(() => contract!.vote(Number(votePropId), voteSupport), "Vote Cast Successfully!")}>
            Cast Vote
          </button>
        </div>

        {/* 4. Challenge */}
        <div className="card admin-card">
          <h3>4. Challenge Proposal</h3>
          <p className="text-muted">Anyone: Stake ETH to flag a suspicious proposal.</p>
          <input type="number" placeholder="Proposal ID" value={challengePropId} onChange={e => setChallengePropId(e.target.value)} className="admin-input" />
          <input type="number" placeholder="Stake Amount (ETH)" value={challengeAmount} onChange={e => setChallengeAmount(e.target.value)} className="admin-input" />
          <button className="btn btn-primary full-width-btn" disabled={loading} 
            onClick={() => executeTx(() => contract!.challengeProposal(Number(challengePropId), { value: ethers.parseEther(challengeAmount.toString()) }), "Proposal Challenged!")}>
            Challenge Proposal
          </button>
        </div>

        {/* 5. Execute */}
        <div className="card admin-card">
          <h3>5. Execute Proposal</h3>
          <p className="text-muted">Anyone: Finalize the vote after the deadline.</p>
          <input type="number" placeholder="Proposal ID" value={execPropId} onChange={e => setExecPropId(e.target.value)} className="admin-input" />
          <button className="btn btn-primary full-width-btn" disabled={loading} 
            onClick={() => executeTx(() => contract!.executeProposal(Number(execPropId)), "Proposal Executed!")}>
            Execute Proposal
          </button>
        </div>
        {/* 6. Withdraw */}
        <div className="card admin-card">
          <h3>6. Withdraw Collateral</h3>
          <p className="text-muted">NGOs: take back stake that is not locked in a live proposal, or claim payouts that could not be sent directly.</p>
          <input type="number" step="0.0001" placeholder="Amount (ETH)" value={withdrawAmount} onChange={e => setWithdrawAmount(e.target.value)} className="admin-input" />
          <button className="btn btn-primary full-width-btn" disabled={loading}
            onClick={() => executeTx(() => contract!.withdrawStake(ethers.parseEther(withdrawAmount || '0')), "Stake withdrawn!")}>
            Withdraw Stake
          </button>
          <button className="btn btn-primary full-width-btn" style={{marginTop: '0.5rem'}} disabled={loading}
            onClick={() => executeTx(() => contract!.withdrawPending(), "Pending payout claimed!")}>
            Claim Pending Payout
          </button>
        </div>
      </div>
    </div>
  );
};

export default Admin;
