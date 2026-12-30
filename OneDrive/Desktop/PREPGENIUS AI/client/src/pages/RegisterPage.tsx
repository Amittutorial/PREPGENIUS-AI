import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Mail, Lock, User as UserIcon, GraduationCap, Eye, EyeOff, ArrowRight } from 'lucide-react';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api, getApiErrorMessage } from '../lib/api';

export const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [targetExam, setTargetExam] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmationSentEmail, setConfirmationSentEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  const { data: providers } = useQuery({
    queryKey: ['auth', 'providers'],
    queryFn: async () => {
      const res = await api.get<{ providers: { google: boolean } }>('/auth/providers');
      return res.data.providers;
    },
    staleTime: 60_000,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await register(name, email, password, targetExam || undefined);
      if (result.requiresEmailConfirmation) {
        const cleanEmail = email.trim();
        setConfirmationSentEmail(cleanEmail);
        showToast({
          kind: 'info',
          title: 'Confirm your email',
          message: `Verification link sent to ${cleanEmail}. Check your inbox before signing in.`,
        });
        return;
      }
      showToast({ kind: 'success', title: 'Workspace created!', message: 'Upload your first PDF to get started.' });
      navigate('/dashboard');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not create account'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendConfirmation = async () => {
    const targetEmail = (confirmationSentEmail || email).trim();
    if (!targetEmail) return;
    setResending(true);
    try {
      await api.post('/auth/resend-confirmation', { email: targetEmail });
      showToast({
        kind: 'success',
        title: 'Confirmation email resent',
        message: `Please check ${targetEmail} (including spam) for your verification link.`,
      });
    } catch (err) {
      showToast({
        kind: 'error',
        title: 'Could not resend email',
        message: getApiErrorMessage(err),
      });
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthLayout
      title="Create your study workspace"
      subtitle="Upload PDFs, analyze chapters with Gemini AI, and generate exam-ready MCQs."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300">
            {error}
          </div>
        )}

        {confirmationSentEmail && (
          <div className="p-3.5 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-xs text-cyan-100 space-y-2.5">
            <div className="flex items-start gap-2">
              <Mail className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-cyan-200">Check your inbox to verify your email</p>
                <p className="mt-0.5 text-cyan-100/85">
                  We sent a confirmation link to <strong>{confirmationSentEmail}</strong>. Confirm your address, then sign in.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                isLoading={resending}
                onClick={handleResendConfirmation}
              >
                Resend Confirmation Email
              </Button>
              <Link to="/login" className="text-xs font-semibold text-cyan-300 hover:underline px-2 py-1">
                Go to Sign In
              </Link>
            </div>
          </div>
        )}

        <Input
          label="Full Name"
          required
          placeholder="Aarav Sharma"
          value={name}
          onChange={(e) => setName(e.target.value)}
          leftIcon={<UserIcon className="w-4 h-4" />}
        />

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
          label="Target Exam / Subject (Optional)"
          placeholder="e.g. Semester Finals, NEET, GATE, Bar Exam"
          value={targetExam}
          onChange={(e) => setTargetExam(e.target.value)}
          leftIcon={<GraduationCap className="w-4 h-4" />}
        />

        <Input
          label="Password"
          type={showPass ? 'text' : 'password'}
          required
          minLength={8}
          autoComplete="new-password"
          placeholder="Minimum 8 characters"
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

        <Button
          type="submit"
          className="w-full"
          size="lg"
          isLoading={submitting}
          rightIcon={<ArrowRight className="w-4 h-4" />}
        >
          Create Free Account
        </Button>

        {(providers?.google || (providers as { googleOAuth?: boolean } | undefined)?.googleOAuth) && (
          <Button
            type="button"
            variant="secondary"
            className="w-full"
            onClick={() => {
              window.location.href = `${import.meta.env.VITE_API_URL || '/api/v1'}/auth/google?mode=redirect`;
            }}
          >
            Sign up with Google
          </Button>
        )}

        <p className="text-xs text-center pt-2" style={{ color: 'var(--text-secondary)' }}>
          Already have an account?{' '}
          <Link to="/login" className="text-violet-400 font-semibold hover:underline">
            Sign in
          </Link>
        </p>
      </form>
    </AuthLayout>
  );
};
