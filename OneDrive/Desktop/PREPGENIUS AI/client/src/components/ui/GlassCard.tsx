import React from 'react';

interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'elevated' | 'subtle';
  interactive?: boolean;
  gradientBorder?: boolean;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

export const GlassCard: React.FC<GlassCardProps> = ({
  variant = 'default',
  interactive = false,
  gradientBorder = false,
  padding = 'md',
  className = '',
  children,
  ...props
}) => {
  const variantClass =
    variant === 'elevated'
      ? 'glass-elevated'
      : variant === 'subtle'
      ? 'glass-subtle'
      : 'glass-panel';

  const paddingClass =
    padding === 'none'
      ? ''
      : padding === 'sm'
      ? 'p-4'
      : padding === 'lg'
      ? 'p-7 sm:p-8'
      : 'p-5 sm:p-6';

  return (
    <div
      className={`rounded-2xl ${variantClass} ${interactive ? 'glass-panel-interactive' : ''} ${
        gradientBorder ? 'glass-gradient-border' : ''
      } ${paddingClass} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
