import React from 'react';
import { Loader2 } from 'lucide-react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  leftIcon,
  rightIcon,
  children,
  className = '',
  disabled,
  ...props
}) => {
  const sizeClasses =
    size === 'sm'
      ? 'h-9 px-3.5 text-xs rounded-xl gap-1.5'
      : size === 'lg'
      ? 'h-12 px-6 text-base rounded-xl gap-2.5'
      : 'h-10 px-4 text-sm rounded-xl gap-2';

  let variantClasses = '';
  let style: React.CSSProperties = {};

  if (variant === 'primary') {
    variantClasses = 'btn-primary-gradient font-semibold';
  } else if (variant === 'secondary') {
    variantClasses = 'glass-panel glass-panel-interactive font-medium';
    style = { color: 'var(--text-primary)' };
  } else if (variant === 'outline') {
    variantClasses = 'border font-medium hover:bg-white/5';
    style = { borderColor: 'var(--border-strong)', color: 'var(--text-primary)' };
  } else if (variant === 'ghost') {
    variantClasses = 'font-medium hover:bg-white/5';
    style = { color: 'var(--text-secondary)' };
  } else if (variant === 'danger') {
    variantClasses =
      'bg-rose-500/15 text-rose-400 border border-rose-500/30 hover:bg-rose-500/25 font-medium';
  }

  return (
    <button
      className={`inline-flex items-center justify-center whitespace-nowrap transition-all duration-150 disabled:opacity-50 disabled:pointer-events-none cursor-pointer ${sizeClasses} ${variantClasses} ${className}`}
      style={style}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : leftIcon}
      <span>{children}</span>
      {!isLoading && rightIcon}
    </button>
  );
};
