import React from 'react';
import { GlassCard } from './GlassCard';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  className = '',
}) => {
  return (
    <GlassCard className={`text-center py-12 px-6 flex flex-col items-center ${className}`}>
      <div
        className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4 glass-gradient-border"
        style={{ background: 'var(--gradient-primary-soft)', color: 'var(--accent-cyan)' }}
      >
        {icon}
      </div>
      <h3 className="text-lg font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
        {title}
      </h3>
      <p className="text-sm max-w-md mb-6" style={{ color: 'var(--text-secondary)' }}>
        {description}
      </p>
      {action}
    </GlassCard>
  );
};
