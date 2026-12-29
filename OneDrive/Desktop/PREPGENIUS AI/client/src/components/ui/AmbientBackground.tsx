import React from 'react';

export const AmbientBackground: React.FC = () => {
  return (
    <div className="ambient-canvas" aria-hidden="true">
      <div className="ambient-orb ambient-orb-purple" />
      <div className="ambient-orb ambient-orb-blue" />
      <div className="ambient-orb ambient-orb-cyan" />
      <div className="ambient-grid" />
    </div>
  );
};
