import React from 'react';

interface PrepGeniusLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  className?: string;
}

export const PrepGeniusLogo: React.FC<PrepGeniusLogoProps> = ({
  size = 'md',
  showTagline = false,
  className = '',
}) => {
  const iconDims = size === 'sm' ? 30 : size === 'lg' ? 44 : 36;
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <div
        className="relative flex items-center justify-center rounded-xl glass-gradient-border"
        style={{
          width: iconDims,
          height: iconDims,
          background:
            'linear-gradient(135deg, rgba(139, 92, 246, 0.22), rgba(59, 130, 246, 0.22))',
          boxShadow: '0 6px 20px rgba(139, 92, 246, 0.22)',
        }}
      >
        <svg
          width={Math.round(iconDims * 0.64)}
          height={Math.round(iconDims * 0.64)}
          viewBox="0 0 28 28"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="pgDocGrad" x1="4" y1="3" x2="24" y2="25" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#A78BFA" />
              <stop offset="55%" stopColor="#60A5FA" />
              <stop offset="100%" stopColor="#22D3EE" />
            </linearGradient>
          </defs>
          {/* Minimal folded document silhouette */}
          <path
            d="M7 4.5C7 3.67157 7.67157 3 8.5 3H16.25L21 7.75V22.5C21 23.3284 20.3284 24 19.5 24H8.5C7.67157 24 7 23.3284 7 22.5V4.5Z"
            stroke="url(#pgDocGrad)"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M16 3V7.5C16 7.77614 16.2239 8 16.5 8H21"
            stroke="url(#pgDocGrad)"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          {/* Subtle text lines */}
          <path d="M10 12.5H14.5" stroke="#94A3B8" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M10 16H13" stroke="#94A3B8" strokeWidth="1.6" strokeLinecap="round" />
          {/* Intelligent AI 4-point sparkle integrated into document */}
          <path
            d="M17.5 13.2L18.35 15.65L20.8 16.5L18.35 17.35L17.5 19.8L16.65 17.35L14.2 16.5L16.65 15.65L17.5 13.2Z"
            fill="url(#pgDocGrad)"
          />
        </svg>
      </div>

      <div className="flex flex-col leading-tight">
        <span className={`font-display font-bold tracking-tight ${textSize}`}>
          <span style={{ color: 'var(--text-primary)' }}>PrepGenius </span>
          <span className="gradient-text">AI</span>
        </span>
        {showTagline && (
          <span className="text-[11px] font-medium tracking-wide" style={{ color: 'var(--text-secondary)' }}>
            Upload. Understand. Practice. Achieve.
          </span>
        )}
      </div>
    </div>
  );
};
