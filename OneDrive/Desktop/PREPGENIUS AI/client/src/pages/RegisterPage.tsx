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
      await register(name, email, password, targetExam || undefined);
      showToast({ kind: 'success', title: 'Workspace created!', message: 'Upload your first PDF to get started.' });
      navigate('/dashboard');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not create account'));
    } finally {
      setSubmitting(false);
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

        {providers?.google && (
          <Button
            type="button"
            variant="secondary"
            className="w-full"
            onClick={() => {
              window.location.href = `${import.meta.env.VITE_API_URL || '/api'}/auth/google`;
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
