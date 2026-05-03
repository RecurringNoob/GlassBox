import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useWeb3 } from '../context/Web3Context';
import { ethers } from 'ethers';
import './CampaignList.css';

interface CampaignData {
  id: number;
  title: string;
  goal: string;
  raised: string;
  active: boolean;
}

const CampaignList: React.FC = () => {
  const { readOnlyContract, contract } = useWeb3();
  const [campaigns, setCampaigns] = useState<CampaignData[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Prioritize active wallet contract, fallback to read-only provider
  const activeContract = contract || readOnlyContract;

  useEffect(() => {
    const fetchCampaigns = async () => {
      if (!activeContract) return;
      
      try {
        setIsLoading(true);
        const count = await activeContract.campaignCount();
        const countNum = Number(count);
        
        const fetchedCampaigns: CampaignData[] = [];
        for (let i = 1; i <= countNum; i++) {
          const c = await activeContract.getCampaign(i);
          fetchedCampaigns.push({
            id: i,
            title: c.title,
            goal: ethers.formatEther(c.goal),
            raised: ethers.formatEther(c.raised),
            active: c.active
          });
        }
        
        // Show newest campaigns first
        setCampaigns(fetchedCampaigns.reverse());
      } catch (err) {
        console.error("Failed to fetch campaigns", err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchCampaigns();
  }, [activeContract]);

  if (isLoading) {
    return (
      <div className="fade-in" style={{ textAlign: 'center', padding: '4rem' }}>
        <h2 style={{ color: 'var(--text-muted)' }}>Fetching campaigns from the blockchain...</h2>
      </div>
    );
  }

  return (
    <div className="fade-in">
      <h1 className="page-title">Active Campaigns</h1>
      
      {campaigns.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '2rem' }}>
          <p style={{ color: 'var(--text-muted)', marginBottom: '2rem' }}>No campaigns found on the network.</p>
          <Link to="/create" className="btn btn-primary">Create the First Campaign!</Link>
        </div>
      ) : (
        <div className="campaign-grid">
          {campaigns.map((campaign) => {
            const progress = Math.min((Number(campaign.raised) / Number(campaign.goal)) * 100, 100) || 0;
            return (
              <div key={campaign.id} className="card campaign-card" style={{ opacity: campaign.active ? 1 : 0.6 }}>
                <h2>{campaign.title}</h2>
                <div style={{ marginBottom: '1.5rem', display: 'inline-block', padding: '0.25rem 0.75rem', borderRadius: '1rem', fontSize: '0.8rem', background: campaign.active ? 'rgba(16, 185, 129, 0.2)' : 'rgba(239, 68, 68, 0.2)', color: campaign.active ? '#10b981' : '#ef4444', fontWeight: 'bold' }}>
                  {campaign.active ? 'Active' : 'Inactive'}
                </div>
                
                <div className="progress-info">
                  <span>{Number(campaign.raised).toFixed(4)} ETH raised</span>
                  <span>Goal: {campaign.goal} ETH</span>
                </div>
                <div className="progress-container">
                  <div className="progress-bar" style={{ width: `${progress}%` }}></div>
                </div>
                
                <Link to={`/campaigns/${campaign.id}`} className="btn btn-primary full-width-btn">
                  View Details
                </Link>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default CampaignList;
