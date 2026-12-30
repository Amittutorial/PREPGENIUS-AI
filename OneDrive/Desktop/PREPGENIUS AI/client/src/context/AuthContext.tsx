import React, { createContext, useContext, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, getStoredAccessToken, setStoredSession } from '../lib/api';
import type { User } from '../types';
import { useTheme } from './ThemeContext';

export interface RegisterResult {
  user: User | null;
  requiresEmailConfirmation: boolean;
}

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string, targetExam?: string) => Promise<RegisterResult>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthApiPayload {
  user?: Record<string, unknown>;
  profile?: Record<string, unknown> | null;
  session?: { accessToken: string; refreshToken: string } | null;
  requiresEmailConfirmation?: boolean;
}

function buildFrontendUser(payload: AuthApiPayload): User {
  const p = payload.profile || {};
  const u = payload.user || {};
  return {
    _id: String(p.id || p._id || u.id || ''),
    name: String(p.name || (u.user_metadata as Record<string, unknown>)?.name || 'Student'),
    email: String(p.email || u.email || ''),
    avatarUrl: String(p.avatar_url || p.avatarUrl || ''),
    targetExam: String(p.target_exam || p.targetExam || 'General Academic Mastery'),
    bio: String(p.bio || ''),
    themePreference: (p.theme_preference || p.themePreference || 'dark') as 'dark' | 'light',
    createdAt: String(p.created_at || p.createdAt || new Date().toISOString()),
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = useQueryClient();
  const { setTheme } = useTheme();

  const { data: user = null, isLoading } = useQuery<User | null>({
    queryKey: ['auth', 'me'],
    queryFn: async () => {
      if (!getStoredAccessToken()) return null;
      try {
        const res = await api.get<AuthApiPayload>('/auth/me');
        return buildFrontendUser(res.data);
      } catch {
        setStoredSession(null);
        return null;
      }
    },
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (user?.themePreference) {
      setTheme(user.themePreference);
    }
  }, [user?.themePreference, setTheme]);

  const login = async (email: string, password: string): Promise<User> => {
    const res = await api.post<AuthApiPayload>('/auth/login', { email, password });
    if (res.data.session?.accessToken) {
      setStoredSession(res.data.session.accessToken, res.data.session.refreshToken);
    }
    const mapped = buildFrontendUser(res.data);
    queryClient.setQueryData(['auth', 'me'], mapped);
    return mapped;
  };

  const register = async (
    name: string,
    email: string,
    password: string,
    targetExam?: string
  ): Promise<RegisterResult> => {
    const res = await api.post<AuthApiPayload>('/auth/register', {
      name,
      email,
      password,
      targetExam,
    });
    if (res.data.session?.accessToken) {
      setStoredSession(res.data.session.accessToken, res.data.session.refreshToken);
      const mapped = buildFrontendUser(res.data);
      queryClient.setQueryData(['auth', 'me'], mapped);
      return { user: mapped, requiresEmailConfirmation: false };
    }
    if (res.data.requiresEmailConfirmation) {
      return { user: null, requiresEmailConfirmation: true };
    }
    const mapped = buildFrontendUser(res.data);
    queryClient.setQueryData(['auth', 'me'], mapped);
    return { user: mapped, requiresEmailConfirmation: false };
  };

  const logout = async (): Promise<void> => {
    try {
      await api.post('/auth/logout');
    } finally {
      setStoredSession(null);
      queryClient.setQueryData(['auth', 'me'], null);
      queryClient.clear();
    }
  };

  const refreshUser = async (): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
