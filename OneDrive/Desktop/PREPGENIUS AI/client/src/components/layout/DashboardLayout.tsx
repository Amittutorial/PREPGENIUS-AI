import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  FileText,
  Sparkles,
  CheckSquare,
  ClipboardList,
  GraduationCap,
  Bookmark,
  Download,
  BarChart3,
  Wand2,
  Settings,
  Search,
  Bell,
  Sun,
  Moon,
  Upload,
  Menu,
  X,
  LogOut,
  ChevronDown,
  Check,
} from 'lucide-react';
import { PrepGeniusLogo } from '../brand/PrepGeniusLogo';
import { AmbientBackground } from '../ui/AmbientBackground';
import { Button } from '../ui/Button';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { api } from '../../lib/api';
import type { NotificationItem } from '../../types';

const sidebarLinks = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/dashboard/documents', label: 'My Documents', icon: FileText },
  { to: '/dashboard/analysis', label: 'AI Analysis', icon: Sparkles },
  { to: '/dashboard/mcq-generator', label: 'MCQ Generator', icon: CheckSquare },
  { to: '/dashboard/practice', label: 'Practice Tests', icon: ClipboardList },
  { to: '/dashboard/mock-exams', label: 'Mock Examinations', icon: GraduationCap },
  { to: '/dashboard/saved', label: 'Saved Questions', icon: Bookmark },
  { to: '/dashboard/downloads', label: 'Downloads', icon: Download },
  { to: '/dashboard/performance', label: 'Performance', icon: BarChart3 },
  { to: '/dashboard/ai-tools', label: 'AI Study Tools', icon: Wand2 },
  { to: '/dashboard/settings', label: 'Settings', icon: Settings },
];

export const DashboardLayout: React.FC = () => {
  const { user, logout, refreshUser } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery.trim()), 260);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const res = await api.get<{
        notifications: NotificationItem[];
        unreadCount: number;
      }>('/notifications');
      return res.data;
    },
    refetchInterval: 20_000,
  });

  const { data: searchResults } = useQuery({
    queryKey: ['global-search', debouncedQuery],
    queryFn: async () => {
      const res = await api.get<{
        documents: Array<{ _id: string; title: string; subject: string }>;
        topics: Array<{ _id: string; name: string; chapterTitle: string }>;
        mcqSets: Array<{ _id: string; title: string; generatedCount: number }>;
        examinations: Array<{ _id: string; title: string; questionCount: number }>;
      }>(`/analytics/search?q=${encodeURIComponent(debouncedQuery)}`);
      return res.data;
    },
    enabled: debouncedQuery.length >= 2,
  });

  const handleThemeSwitch = async () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    toggleTheme();
    try {
      await api.patch('/auth/profile', { themePreference: next });
      await refreshUser();
    } catch {
      // Theme still persisted in localStorage
    }
  };

  const handleMarkAllRead = async () => {
    await api.patch('/notifications/read-all');
    await queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const initials =
    user?.name
      ?.split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'PG';

  const hasSearchHits =
    searchResults &&
    (searchResults.documents.length > 0 ||
      searchResults.topics.length > 0 ||
      searchResults.mcqSets.length > 0 ||
      searchResults.examinations.length > 0);

  return (
    <div className="relative min-h-screen flex">
      <AmbientBackground />

      {/* Desktop Sidebar */}
      <aside
        className="hidden lg:flex flex-col w-64 shrink-0 relative z-20 p-4 border-r glass-panel rounded-none"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="px-2 pt-1 pb-6">
          <Link to="/dashboard">
            <PrepGeniusLogo size="sm" />
          </Link>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto pr-1" aria-label="Dashboard sidebar">
          {sidebarLinks.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    isActive ? 'btn-primary-gradient' : 'hover:bg-white/5'
                  }`
                }
                style={({ isActive }) =>
                  isActive ? undefined : { color: 'var(--text-secondary)' }
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="pt-4 mt-4 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="p-3 rounded-xl glass-subtle text-xs space-y-1">
            <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
              Target Goal
            </div>
            <div className="truncate" style={{ color: 'var(--text-secondary)' }}>
              {user?.targetExam || 'Academic Mastery'}
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] glass-elevated h-full p-4 flex flex-col">
            <div className="flex items-center justify-between pb-5">
              <PrepGeniusLogo size="sm" />
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto">
              {sidebarLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                        isActive ? 'btn-primary-gradient' : 'hover:bg-white/5'
                      }`
                    }
                    style={({ isActive }) =>
                      isActive ? undefined : { color: 'var(--text-secondary)' }
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        {/* Top Bar */}
        <header
          className="sticky top-0 z-30 h-16 px-4 sm:px-6 border-b glass-panel rounded-none flex items-center justify-between gap-3"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl glass-subtle cursor-pointer"
              style={{ color: 'var(--text-primary)' }}
              aria-label="Open sidebar"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Live Global Search */}
            <div ref={searchRef} className="relative w-full max-w-md">
              <Search
                className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="search"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Search PDFs, topics, MCQ sets, exams..."
                className="w-full h-10 pl-10 pr-4 rounded-xl text-sm border bg-transparent"
                style={{
                  background: 'var(--glass-bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />

              {searchOpen && debouncedQuery.length >= 2 && (
                <div className="absolute left-0 right-0 mt-2 glass-elevated rounded-2xl p-3 space-y-3 max-h-80 overflow-y-auto z-50">
                  {!hasSearchHits ? (
                    <p className="text-xs px-2 py-2" style={{ color: 'var(--text-muted)' }}>
                      No matching items found for "{debouncedQuery}".
                    </p>
                  ) : (
                    <>
                      {searchResults.documents.length > 0 && (
                        <div>
                          <div className="text-[11px] font-semibold uppercase px-2 mb-1 text-violet-400">
                            Documents
                          </div>
                          {searchResults.documents.map((d) => (
                            <button
                              key={d._id}
                              onClick={() => {
                                setSearchOpen(false);
                                navigate('/dashboard/documents');
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-white/10 cursor-pointer flex justify-between"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              <span className="truncate">{d.title}</span>
                              <span style={{ color: 'var(--text-muted)' }}>{d.subject}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.topics.length > 0 && (
                        <div>
                          <div className="text-[11px] font-semibold uppercase px-2 mb-1 text-cyan-400">
                            Analyzed Topics
                          </div>
                          {searchResults.topics.map((t) => (
                            <button
                              key={t._id}
                              onClick={() => {
                                setSearchOpen(false);
                                navigate('/dashboard/analysis');
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-white/10 cursor-pointer"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {t.name} <span style={{ color: 'var(--text-muted)' }}>• {t.chapterTitle}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.mcqSets.length > 0 && (
                        <div>
                          <div className="text-[11px] font-semibold uppercase px-2 mb-1 text-blue-400">
                            MCQ Sets
                          </div>
                          {searchResults.mcqSets.map((s) => (
                            <button
                              key={s._id}
                              onClick={() => {
                                setSearchOpen(false);
                                navigate(`/dashboard/mcq-generator?setId=${s._id}`);
                              }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-white/10 cursor-pointer flex justify-between"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              <span className="truncate">{s.title}</span>
                              <span className="font-mono-num" style={{ color: 'var(--text-muted)' }}>
                                {s.generatedCount} MCQs
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Button
              size="sm"
              leftIcon={<Upload className="w-3.5 h-3.5" />}
              onClick={() => navigate('/dashboard/documents?upload=1')}
              className="hidden sm:inline-flex"
            >
              Quick Upload
            </Button>

            <button
              onClick={handleThemeSwitch}
              aria-label="Toggle theme"
              className="w-9 h-9 rounded-xl glass-subtle flex items-center justify-center hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setProfileOpen(false);
                }}
                aria-label="Notifications"
                className="relative w-9 h-9 rounded-xl glass-subtle flex items-center justify-center hover:bg-white/10 cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Bell className="w-4 h-4" />
                {(notifData?.unreadCount || 0) > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-violet-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {notifData?.unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] glass-elevated rounded-2xl p-3 z-50">
                  <div className="flex items-center justify-between px-2 pb-2 mb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                    <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                      Notifications
                    </span>
                    {(notifData?.unreadCount || 0) > 0 && (
                      <button
                        onClick={handleMarkAllRead}
                        className="text-[11px] text-cyan-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3 h-3" /> Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto space-y-1.5">
                    {!notifData?.notifications?.length ? (
                      <p className="text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>
                        No notifications yet.
                      </p>
                    ) : (
                      notifData.notifications.map((n) => (
                        <button
                          key={n._id}
                          onClick={async () => {
                            if (!n.isRead) {
                              await api.patch(`/notifications/${n._id}/read`);
                              await queryClient.invalidateQueries({ queryKey: ['notifications'] });
                            }
                            setNotifOpen(false);
                            if (n.link) navigate(n.link);
                          }}
                          className={`w-full text-left p-2.5 rounded-xl text-xs transition-colors cursor-pointer ${
                            n.isRead ? 'opacity-70 hover:bg-white/5' : 'glass-subtle'
                          }`}
                        >
                          <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {n.title}
                          </div>
                          <div className="mt-0.5 line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
                            {n.message}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl glass-subtle hover:bg-white/10 cursor-pointer"
              >
                <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-violet-500 to-blue-500 text-white text-xs font-bold flex items-center justify-center">
                  {initials}
                </div>
                <span className="hidden md:block text-xs font-medium max-w-[110px] truncate" style={{ color: 'var(--text-primary)' }}>
                  {user?.name}
                </span>
                <ChevronDown className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 glass-elevated rounded-2xl p-2 z-50 space-y-1">
                  <div className="px-3 py-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                      {user?.name}
                    </div>
                    <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                      {user?.email}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setProfileOpen(false);
                      navigate('/dashboard/settings');
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    <Settings className="w-3.5 h-3.5" /> Profile &amp; Settings
                  </button>
                  <button
                    onClick={handleLogout}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs hover:bg-rose-500/15 text-rose-400 flex items-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
