import React from 'react';

type BadgeTone = 'neutral' | 'purple' | 'blue' | 'cyan' | 'emerald' | 'amber' | 'rose';

interface BadgeProps {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}

const toneMap: Record<BadgeTone, string> = {
  neutral: 'bg-slate-500/15 text-slate-300 border-slate-400/20',
  purple: 'bg-violet-500/15 text-violet-300 border-violet-400/25',
  blue: 'bg-blue-500/15 text-blue-300 border-blue-400/25',
  cyan: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/25',
  emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/25',
  amber: 'bg-amber-500/15 text-amber-300 border-amber-400/25',
  rose: 'bg-rose-500/15 text-rose-300 border-rose-400/25',
};

export const Badge: React.FC<BadgeProps> = ({ children, tone = 'neutral', className = '' }) => {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${toneMap[tone]} ${className}`}
    >
      {children}
    </span>
  );
};
