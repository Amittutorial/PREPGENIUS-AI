import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Mail, Lock, Eye, EyeOff, ArrowRight } from 'lucide-react';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, getApiErrorMessage } from '../lib/api';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const oauthError = searchParams.get('error');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(oauthError ? 'Google sign-in could not be completed. Please try again.' : '');

  const { data: providers } = useQuery({
    queryKey: ['auth', 'providers'],
    queryFn: async () => {
      const res = await api.get<{ providers: { google: boolean } }>('/auth/providers');
      return res.data.providers;
    },
    staleTime: 60_000,
  });

  const showGoogleButton = providers?.google || (providers as { googleOAuth?: boolean } | undefined)?.googleOAuth;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
      showToast({ kind: 'success', title: 'Welcome back!' });
      navigate('/dashboard');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to sign in'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = () => {
    window.location.href = `${import.meta.env.VITE_API_URL || '/api/v1'}/auth/google?mode=redirect`;
  };

  return (
    <AuthLayout
      title="Sign in to PrepGenius AI"
      subtitle="Continue analyzing PDFs, practicing MCQs, and tracking your exam readiness."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300">
            {error}
          </div>
        )}

        <Input
          label="Email Address"
          type="email"
          required
          autoComplete="email"
          placeholder="student@university.edu"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          leftIcon={<Mail className="w-4 h-4" />}
        />

        <Input
          label="Password"
          type={showPass ? 'text' : 'password'}
          required
          autoComplete="current-password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          leftIcon={<Lock className="w-4 h-4" />}
          rightSlot={
            <button
              type="button"
              onClick={() => setShowPass((v) => !v)}
              className="p-1 cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
              aria-label="Toggle password visibility"
            >
              {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          }
        />

        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-xs text-cyan-400 hover:underline">
            Forgot password?
          </Link>
        </div>

        <Button
          type="submit"
          className="w-full"
          size="lg"
          isLoading={submitting}
          rightIcon={<ArrowRight className="w-4 h-4" />}
        >
          Sign In
        </Button>

        {showGoogleButton && (
          <>
            <div className="relative py-2 flex items-center">
              <div className="flex-grow border-t" style={{ borderColor: 'var(--border-subtle)' }} />
              <span className="px-3 text-xs" style={{ color: 'var(--text-muted)' }}>
                or
              </span>
              <div className="flex-grow border-t" style={{ borderColor: 'var(--border-subtle)' }} />
            </div>
            <Button type="button" variant="secondary" className="w-full" onClick={handleGoogleLogin}>
              Continue with Google
            </Button>
          </>
        )}

        <p className="text-xs text-center pt-2" style={{ color: 'var(--text-secondary)' }}>
          New to PrepGenius AI?{' '}
          <Link to="/register" className="text-violet-400 font-semibold hover:underline">
            Create a free account
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
};
