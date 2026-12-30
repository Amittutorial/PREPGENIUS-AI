import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { setStoredSession } from '../lib/api';
import { AmbientBackground } from '../components/ui/AmbientBackground';

export const AuthCallbackPage: React.FC = () => {
  const { refreshUser } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    (async () => {
      // Supabase OAuth redirects back with #access_token=...&refresh_token=...
      const hash = window.location.hash.replace(/^#/, '');
      const params = new URLSearchParams(hash);
      const accessToken = params.get('access_token');
      const refreshToken = params.get('refresh_token');
      if (accessToken) {
        setStoredSession(accessToken, refreshToken);
      }
      await refreshUser();
      if (active) navigate('/dashboard', { replace: true });
    })();
    return () => {
      active = false;
    };
  }, [refreshUser, navigate]);

  return (
    <div className="relative min-h-screen flex items-center justify-center">
      <AmbientBackground />
      <div className="relative z-10 glass-elevated rounded-2xl p-8 flex flex-col items-center gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-cyan-400" />
        <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
          Completing sign-in...
        </p>
      </div>
    </div>
  );
};
