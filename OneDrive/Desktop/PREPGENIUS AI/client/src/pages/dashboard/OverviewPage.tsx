import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  FileText,
  CheckSquare,
  GraduationCap,
  TrendingUp,
  Upload,
  Sparkles,
  Wand2,
  ArrowRight,
  AlertTriangle,
  Clock,
} from 'lucide-react';
import { api } from '../../lib/api';
import type { AnalyticsOverview } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { GlassCard } from '../../components/ui/GlassCard';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { Skeleton } from '../../components/ui/Skeleton';

export const OverviewPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const { data, isLoading } = useQuery({
    queryKey: ['analytics', 'overview'],
    queryFn: async () => {
      const res = await api.get<AnalyticsOverview & { success: boolean }>('/analytics/overview');
      return res.data;
    },
  });

  const stats = data?.stats;

  const statCards = [
    {
      label: 'Total Documents',
      value: stats?.totalDocuments ?? 0,
      sub: `${stats?.analyzedDocuments ?? 0} analyzed`,
      icon: <FileText className="w-5 h-5 text-violet-300" />,
      bg: 'bg-violet-500/15 border-violet-400/25',
    },
    {
      label: 'Generated Questions',
      value: stats?.generatedQuestions ?? 0,
      sub: 'Validated MCQs',
      icon: <CheckSquare className="w-5 h-5 text-blue-300" />,
      bg: 'bg-blue-500/15 border-blue-400/25',
    },
    {
      label: 'Completed Tests',
      value: stats?.completedTests ?? 0,
      sub: 'Practice & Mock Exams',
      icon: <GraduationCap className="w-5 h-5 text-cyan-300" />,
      bg: 'bg-cyan-500/15 border-cyan-400/25',
    },
    {
      label: 'Average Score',
      value: stats?.completedTests ? `${stats.averageScore}%` : '—',
      sub: stats?.completedTests ? `Best: ${stats.highestScore}%` : 'No attempts yet',
      icon: <TrendingUp className="w-5 h-5 text-emerald-300" />,
      bg: 'bg-emerald-500/15 border-emerald-400/25',
    },
  ];

  const timeline = data?.activityTimeline || [];
  const maxTimelineQuestions = Math.max(10, ...timeline.map((t) => t.questions));

  return (
    <div className="space-y-6">
      {/* Header Welcome Banner */}
      <GlassCard variant="elevated" gradientBorder className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400 mb-1">
            Student Command Center
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>
            Welcome back{user?.name ? `, ${user.name.split(' ')[0]}` : ''}! Ready to make today&apos;s study session count?
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
            All metrics below are computed directly from your uploaded PDFs, generated MCQs, and completed tests.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 shrink-0">
          <Button
            leftIcon={<Upload className="w-4 h-4" />}
            onClick={() => navigate('/dashboard/documents?upload=1')}
          >
            Upload PDFs
          </Button>
          <Button
            variant="secondary"
            leftIcon={<Sparkles className="w-4 h-4" />}
            onClick={() => navigate('/dashboard/mcq-generator')}
          >
            Generate MCQs
          </Button>
        </div>
      </GlassCard>

      {/* 4 KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {isLoading
          ? [0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)
          : statCards.map((c) => (
              <GlassCard key={c.label} interactive>
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                      {c.label}
                    </p>
                    <p className="text-3xl font-bold font-mono-num mt-1.5" style={{ color: 'var(--text-primary)' }}>
                      {c.value}
                    </p>
                    <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                      {c.sub}
                    </p>
                  </div>
                  <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${c.bg}`}>
                    {c.icon}
                  </div>
                </div>
              </GlassCard>
            ))}
      </div>

      {/* Main Grid: Learning Activity Chart + Quick Actions & AI Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <GlassCard className="lg:col-span-7">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                Learning Activity
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Questions practiced &amp; average scores across recent sessions
              </p>
            </div>
            <Link to="/dashboard/performance" className="text-xs text-cyan-400 hover:underline">
              Full Analytics
            </Link>
          </div>

          {timeline.length === 0 ? (
            <div className="py-10 text-center rounded-xl glass-subtle">
              <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                No test activity recorded yet
              </p>
              <p className="text-xs mt-1 mb-4" style={{ color: 'var(--text-secondary)' }}>
                Complete a practice test or mock examination to chart your study momentum.
              </p>
              <Button size="sm" variant="secondary" onClick={() => navigate('/dashboard/practice')}>
                Open Practice Tests
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="h-44 flex items-end gap-2 pt-4">
                {timeline.map((point) => {
                  const barHeightPct = Math.max(12, Math.round((point.questions / maxTimelineQuestions) * 100));
                  return (
                    <div key={point.date} className="flex-1 flex flex-col items-center gap-1.5 group">
                      <div className="text-[10px] font-mono-num opacity-0 group-hover:opacity-100 transition-opacity text-cyan-400">
                        {point.avgScore}%
                      </div>
                      <div className="w-full max-w-[36px] h-28 flex items-end">
                        <div
                          className="w-full rounded-t-lg bg-gradient-to-t from-violet-500/80 to-cyan-400/90 transition-all"
                          style={{ height: `${barHeightPct}%` }}
                          title={`${point.date}: ${point.questions} questions, ${point.avgScore}% avg`}
                        />
                      </div>
                      <span className="text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                        {point.date.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </GlassCard>

        {/* AI Recommendations & Quick Actions */}
        <GlassCard className="lg:col-span-5 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <Wand2 className="w-4 h-4 text-violet-400" />
              <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                AI Recommendations
              </h2>
            </div>

            <div className="space-y-2.5">
              {(data?.recommendations || []).map((rec) => (
                <div key={rec.title} className="p-3.5 rounded-xl glass-subtle space-y-2">
                  <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {rec.title}
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {rec.description}
                  </p>
                  <Button
                    size="sm"
                    variant="secondary"
                    rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                    onClick={() => navigate(rec.actionRoute)}
                  >
                    {rec.actionLabel}
                  </Button>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <p className="text-xs font-semibold uppercase tracking-wider mb-2.5" style={{ color: 'var(--text-muted)' }}>
              Quick Actions
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" size="sm" onClick={() => navigate('/dashboard/analysis')}>
                Analyze PDFs
              </Button>
              <Button variant="outline" size="sm" onClick={() => navigate('/dashboard/mock-exams')}>
                New Mock Exam
              </Button>
              <Button variant="outline" size="sm" onClick={() => navigate('/dashboard/ai-tools')}>
                AI Study Tools
              </Button>
              <Button variant="outline" size="sm" onClick={() => navigate('/dashboard/downloads')}>
                Export PDF/DOCX
              </Button>
            </div>
          </div>
        </GlassCard>
      </div>

      {/* Subject Progress & Weak Topics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <GlassCard>
          <h2 className="text-base font-semibold mb-4" style={{ color: 'var(--text-primary)' }}>
            Subject-wise Progress
          </h2>
          {!data?.subjectPerformance?.length ? (
            <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
              Subject accuracy bars appear automatically once you finish a practice test or mock exam.
            </p>
          ) : (
            <div className="space-y-3.5">
              {data.subjectPerformance.map((subj) => (
                <div key={subj.subject} className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                      {subj.subject} ({subj.attempts} test{subj.attempts > 1 ? 's' : ''})
                    </span>
                    <span className="font-mono-num text-cyan-400">{subj.accuracy}% accuracy</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-violet-500 to-cyan-400"
                      style={{ width: `${Math.min(100, Math.max(4, subj.accuracy))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

        <GlassCard>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
              Weak Topics Needing Attention
            </h2>
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          {!data?.weakTopics?.length ? (
            <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
              No weak topics flagged yet. Missed questions from tests will be tracked here automatically.
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.weakTopics.slice(0, 4).map((w) => (
                <div
                  key={`${w.topic}-${w.chapter}`}
                  className="p-3 rounded-xl glass-subtle flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                      {w.topic}
                    </p>
                    <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                      Chapter: {w.chapter} • {w.incorrect} missed
                    </p>
                  </div>
                  <Badge tone={w.accuracy < 50 ? 'rose' : 'amber'}>{w.accuracy}%</Badge>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      </div>

      {/* Recent Documents & Recent Examinations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <GlassCard>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
              Recent Documents
            </h2>
            <Link to="/dashboard/documents" className="text-xs text-cyan-400 hover:underline">
              View all
            </Link>
          </div>
          {!data?.recentDocuments?.length ? (
            <EmptyState
              icon={<FileText className="w-6 h-6" />}
              title="No PDFs uploaded yet"
              description="Upload your first study material PDF to begin AI extraction and MCQ generation."
              action={
                <Button size="sm" onClick={() => navigate('/dashboard/documents?upload=1')}>
                  Upload PDF
                </Button>
              }
            />
          ) : (
            <div className="space-y-2.5">
              {data.recentDocuments.map((doc) => (
                <div
                  key={doc._id}
                  className="p-3 rounded-xl glass-subtle flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                      {doc.title}
                    </p>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {doc.subject} • {doc.pageCount || '?'} pages
                    </p>
                  </div>
                  <Badge tone={doc.analysisStatus === 'completed' ? 'emerald' : 'blue'}>
                    {doc.analysisStatus}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

        <GlassCard>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
              Recent Tests &amp; Examinations
            </h2>
            <Link to="/dashboard/practice" className="text-xs text-cyan-400 hover:underline">
              View all
            </Link>
          </div>
          {!data?.recentAttempts?.length ? (
            <EmptyState
              icon={<Clock className="w-6 h-6" />}
              title="No completed tests yet"
              description="Generate an MCQ set or build a custom mock examination to see scored attempts here."
              action={
                <Button size="sm" variant="secondary" onClick={() => navigate('/dashboard/mcq-generator')}>
                  Create MCQ Set
                </Button>
              }
            />
          ) : (
            <div className="space-y-2.5">
              {data.recentAttempts.map((att) => (
                <button
                  key={att._id}
                  onClick={() => navigate(`/dashboard/practice?attemptId=${att._id}`)}
                  className="w-full text-left p-3 rounded-xl glass-subtle hover:bg-white/10 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                      {att.title}
                    </p>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {att.mode === 'mock_exam' ? 'Mock Exam' : 'Practice'} • {att.correctCount}/
                      {att.totalQuestions} correct
                    </p>
                  </div>
                  <Badge tone={att.percentage >= 70 ? 'emerald' : att.percentage >= 45 ? 'amber' : 'rose'}>
                    {att.percentage}%
                  </Badge>
                </button>
              ))}
            </div>
          )}
        </GlassCard>
      </div>
    </div>
  );
};
