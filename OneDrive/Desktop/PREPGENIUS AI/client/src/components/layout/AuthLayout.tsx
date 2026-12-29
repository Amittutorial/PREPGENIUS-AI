import React from 'react';
import { Link } from 'react-router-dom';
import { AmbientBackground } from '../ui/AmbientBackground';
import { GlassCard } from '../ui/GlassCard';
import { PrepGeniusLogo } from '../brand/PrepGeniusLogo';
import { useTheme } from '../../context/ThemeContext';
import { Moon, Sun } from 'lucide-react';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({ title, subtitle, children }) => {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="relative min-h-screen flex flex-col justify-between p-4 sm:p-6">
      <AmbientBackground />

      <div className="relative z-10 max-w-6xl w-full mx-auto flex items-center justify-between">
        <Link to="/">
          <PrepGeniusLogo size="sm" />
        </Link>
        <button
          onClick={toggleTheme}
          aria-label="Toggle color theme"
          className="w-9 h-9 rounded-xl glass-panel flex items-center justify-center cursor-pointer"
          style={{ color: 'var(--text-secondary)' }}
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      <main className="relative z-10 my-auto py-8 flex items-center justify-center">
        <GlassCard variant="elevated" gradientBorder padding="lg" className="w-full max-w-md">
          <div className="mb-6">
            <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
              {title}
            </h1>
            <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
              {subtitle}
            </p>
          </div>
          {children}
        </GlassCard>
      </main>

      <footer className="relative z-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
        PrepGenius AI • Upload. Understand. Practice. Achieve.
      </footer>
    </div>
  );
};
