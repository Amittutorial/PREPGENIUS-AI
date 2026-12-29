import React from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  leftIcon?: React.ReactNode;
  rightSlot?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, leftIcon, rightSlot, className = '', id, ...props }, ref) => {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

    return (
      <div className="space-y-1.5 w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs font-medium tracking-wide uppercase"
            style={{ color: 'var(--text-secondary)' }}
          >
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {leftIcon && (
            <span className="absolute left-3.5 pointer-events-none" style={{ color: 'var(--text-muted)' }}>
              {leftIcon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            className={`w-full h-11 rounded-xl text-sm transition-all duration-150 border bg-transparent ${
              leftIcon ? 'pl-10' : 'pl-3.5'
            } ${rightSlot ? 'pr-10' : 'pr-3.5'} ${className}`}
            style={{
              background: 'var(--glass-bg-subtle)',
              borderColor: error ? 'var(--accent-rose)' : 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
            {...props}
          />
          {rightSlot && <span className="absolute right-3">{rightSlot}</span>}
        </div>
        {error && <p className="text-xs text-rose-400">{error}</p>}
        {!error && hint && (
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {hint}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';
