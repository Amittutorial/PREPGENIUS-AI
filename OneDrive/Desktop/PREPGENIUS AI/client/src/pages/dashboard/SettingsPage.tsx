import React, { useState } from 'react';
import { User as UserIcon, Lock, Sun, Moon, Save } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { api, getApiErrorMessage } from '../../lib/api';
import { GlassCard } from '../../components/ui/GlassCard';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';

export const SettingsPage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [targetExam, setTargetExam] = useState(user?.targetExam || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await api.patch('/auth/profile', {
        name,
        targetExam,
        bio,
        themePreference: theme,
      });
      await refreshUser();
      showToast({ kind: 'success', title: 'Profile saved' });
    } catch (err) {
      showToast({ kind: 'error', title: 'Update failed', message: getApiErrorMessage(err) });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleThemeSelect = async (next: 'dark' | 'light') => {
    setTheme(next);
    try {
      await api.patch('/auth/profile', { themePreference: next });
      await refreshUser();
    } catch {
      // Theme saved locally
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    try {
      await api.patch('/auth/password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      showToast({ kind: 'success', title: 'Password updated' });
    } catch (err) {
      showToast({ kind: 'error', title: 'Password change failed', message: getApiErrorMessage(err) });
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
          Profile &amp; Workspace Settings
        </h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          Manage your student profile, study goals, theme preference, and security settings.
        </p>
      </div>

      {/* Profile Card */}
      <GlassCard gradientBorder>
        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            <UserIcon className="w-4 h-4 text-violet-400" />
            <span>Account Profile</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input label="Full Name" required value={name} onChange={(e) => setName(e.target.value)} />
            <Input label="Email Address" disabled value={user?.email || ''} />
          </div>

          <Input
            label="Target Exam / Goal"
            value={targetExam}
            onChange={(e) => setTargetExam(e.target.value)}
            placeholder="e.g. Computer Science Finals, MCAT, GATE"
          />

          <div>
            <label className="block text-xs font-medium uppercase mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              Study Bio
            </label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Note your study focus areas or exam schedule..."
              className="w-full p-3 rounded-xl text-sm border bg-transparent"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            />
          </div>

          <div className="flex justify-end">
            <Button type="submit" isLoading={savingProfile} leftIcon={<Save className="w-4 h-4" />}>
              Save Profile
            </Button>
          </div>
        </form>
      </GlassCard>

      {/* Theme Selector */}
      <GlassCard className="space-y-3">
        <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
          Appearance Theme
        </h2>
        <div className="grid grid-cols-2 gap-3 max-w-md">
          <button
            type="button"
            onClick={() => handleThemeSelect('dark')}
            className={`p-3.5 rounded-xl border flex items-center gap-2.5 text-sm font-medium cursor-pointer ${
              theme === 'dark' ? 'btn-primary-gradient border-transparent' : 'glass-subtle'
            }`}
          >
            <Moon className="w-4 h-4" /> Dark Glassmorphism
          </button>
          <button
            type="button"
            onClick={() => handleThemeSelect('light')}
            className={`p-3.5 rounded-xl border flex items-center gap-2.5 text-sm font-medium cursor-pointer ${
              theme === 'light' ? 'btn-primary-gradient border-transparent' : 'glass-subtle'
            }`}
          >
            <Sun className="w-4 h-4" /> Light Glass
          </button>
        </div>
      </GlassCard>

      {/* Security / Change Password */}
      <GlassCard>
        <form onSubmit={handlePasswordChange} className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            <Lock className="w-4 h-4 text-cyan-400" />
            <span>Change Password</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Current Password"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
            <Input
              label="New Password (min 8 chars)"
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>

          <div className="flex justify-end">
            <Button type="submit" variant="secondary" isLoading={savingPassword}>
              Update Password
            </Button>
          </div>
        </form>
      </GlassCard>
    </div>
  );
};
