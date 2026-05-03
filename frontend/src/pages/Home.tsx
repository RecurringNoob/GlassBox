import React from 'react';
import { Link } from 'react-router-dom';
import './Home.css'; // Let's add specific styles here or just rely on index.css

const Home: React.FC = () => {
  return (
    <div className="fade-in home-container">
      <header className="hero-section">
        <h1 className="hero-title">Transparent Charity on the Blockchain</h1>
        <p className="hero-subtitle">
          Empower change with completely transparent, immutable, and direct donations to the causes that matter.
        </p>
        <div className="hero-actions">
          <Link to="/campaigns" className="btn btn-primary hero-btn">Explore Campaigns</Link>
          <button className="btn btn-outline hero-btn">Start a Campaign</button>
        </div>
      </header>

      <section className="stats-section">
        <div className="stat-card card">
          <h3>$1.2M+</h3>
          <p>Total Raised</p>
        </div>
        <div className="stat-card card">
          <h3>500+</h3>
          <p>Campaigns Funded</p>
        </div>
        <div className="stat-card card">
          <h3>100%</h3>
          <p>Transparency</p>
        </div>
      </section>
    </div>
  );
};

export default Home;
