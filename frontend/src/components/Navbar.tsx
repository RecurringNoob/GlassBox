import React from 'react';
import { Link } from 'react-router-dom';
import { useWeb3 } from '../context/Web3Context';

const Navbar: React.FC = () => {
  const { account, connectWallet, isLoading } = useWeb3();

  const formatAddress = (addr: string) => `${addr.substring(0, 6)}...${addr.substring(addr.length - 4)}`;

  return (
    <nav className="navbar">
      <Link to="/" className="navbar-brand">
        GiveChain
      </Link>
      <div className="nav-links">
        <Link to="/" className="nav-link">Home</Link>
        <Link to="/campaigns" className="nav-link">Campaigns</Link>
        <Link to="/create" className="nav-link">Start Campaign</Link>
        <Link to="/admin" className="nav-link">DAO Admin</Link>
        
        {account ? (
          <span className="btn btn-outline" style={{ cursor: 'default' }}>
            {formatAddress(account)}
          </span>
        ) : (
          <button className="btn btn-primary" onClick={connectWallet} disabled={isLoading}>
            {isLoading ? 'Connecting...' : 'Connect Wallet'}
          </button>
        )}
      </div>
    </nav>
  );
};

export default Navbar;
