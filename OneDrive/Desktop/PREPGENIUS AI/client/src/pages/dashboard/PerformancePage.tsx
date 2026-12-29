import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Trophy, Target, CheckCircle2, AlertTriangle, ArrowRight } from 'lucide-react';
import { api } from '../../lib/api';
import type { AnalyticsOverview } from '../../types';
import { GlassCard } from '../../components/ui/GlassCard';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';

export const PerformancePage: React.FC = () => {
  const navigate = useNavigate();

  const { data } = useQuery({
    queryKey: ['analytics', 'overview'],
    queryFn: async () => {
      const res = await api.get<AnalyticsOverview & { success: boolean }>('/analytics/overview');
      return res.data;
    },
  });

  const stats = data?.stats;

  if (!stats || stats.completedTests === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
            Performance Analytics
          </h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            Chapter-wise accuracy, weak topics, score trends, and data-driven revision recommendations.
          </p>
        </div>

        <EmptyState
          icon={<BarChart3 className="w-6 h-6" />}
          title="No examination performance data yet"
          description="Complete a practice quiz or mock examination to unlock real accuracy breakdowns, weak topic alerts, and improvement graphs."
          action={
            <div className="flex gap-2">
              <Button onClick={() => navigate('/dashboard/practice')}>Start Practice Test</Button>
              <Button variant="secondary" onClick={() => navigate('/dashboard/mock-exams')}>
                Create Mock Exam
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
          Performance Analytics
        </h1>
        <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          Live statistics computed across all {stats.completedTests} completed test(s).
        </p>
      </div>

      {/* Top Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Examinations', value: stats.completedTests, icon: <CheckCircle2 className="w-4 h-4 text-cyan-400" /> },
          { label: 'Average Score', value: `${stats.averageScore}%`, icon: <BarChart3 className="w-4 h-4 text-violet-400" /> },
          { label: 'Highest Score', value: `${stats.highestScore}%`, icon: <Trophy className="w-4 h-4 text-amber-400" /> },
          { label: 'Overall Accuracy', value: `${stats.accuracy}%`, icon: <Target className="w-4 h-4 text-emerald-400" /> },
        ].map((card) => (
          <GlassCard key={card.label}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                {card.label}
              </span>
              {card.icon}
            </div>
            <div className="text-3xl font-bold font-mono-num" style={{ color: 'var(--text-primary)' }}>
              {card.value}
            </div>
          </GlassCard>
        ))}
      </div>

      {/* Score Trend & Subject Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <GlassCard>
          <h2 className="text-base font-semibold mb-4" style={{ color: 'var(--text-primary)' }}>
            Improvement Over Time
          </h2>
          <div className="h-52 flex items-end gap-3 pt-4">
            {data.activityTimeline.map((pt) => (
              <div key={pt.date} className="flex-1 flex flex-col items-center gap-1.5">
                <span className="text-[11px] font-mono-num text-cyan-400">{pt.avgScore}%</span>
                <div className="w-full max-w-[40px] h-36 flex items-end">
                  <div
                    className="w-full rounded-t-xl bg-gradient-to-t from-violet-500 to-cyan-400"
                    style={{ height: `${Math.max(10, pt.avgScore)}%` }}
                  />
                </div>
                <span className="text-[10px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                  {pt.date.slice(5)}
                </span>
              </div>
            ))}
          </div>
        </GlassCard>

        <GlassCard>
          <h2 className="text-base font-semibold mb-4" style={{ color: 'var(--text-primary)' }}>
            Subject-wise Performance
          </h2>
          <div className="space-y-4">
            {data.subjectPerformance.map((s) => (
              <div key={s.subject} className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                    {s.subject} ({s.attempts} attempt{s.attempts > 1 ? 's' : ''})
                  </span>
                  <span className="font-mono-num text-cyan-400">
                    Avg {s.avgScore}% • Acc {s.accuracy}%
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-violet-500 to-blue-500"
                    style={{ width: `${Math.max(4, s.avgScore)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>

      {/* Chapter Accuracy & Weak Topics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <GlassCard>
          <h2 className="text-base font-semibold mb-4" style={{ color: 'var(--text-primary)' }}>
            Chapter-wise Accuracy
          </h2>
          <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {data.chapterPerformance.map((ch) => (
              <div key={ch.chapter} className="p-3 rounded-xl glass-subtle space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {ch.chapter}
                  </span>
                  <span className="font-mono-num" style={{ color: 'var(--text-secondary)' }}>
                    {ch.correct}/{ch.total} ({ch.accuracy}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      ch.accuracy >= 70
                        ? 'bg-emerald-400'
                        : ch.accuracy >= 45
                        ? 'bg-amber-400'
                        : 'bg-rose-400'
                    }`}
                    style={{ width: `${Math.max(5, ch.accuracy)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </GlassCard>

        <GlassCard>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
              Weak Topics &amp; Revision Suggestions
            </h2>
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          <div className="space-y-3">
            {data.weakTopics.length === 0 ? (
              <p className="text-xs py-4" style={{ color: 'var(--text-secondary)' }}>
                Zero weak topics detected so far — keep practicing!
              </p>
            ) : (
              data.weakTopics.map((wt) => (
                <div
                  key={`${wt.topic}-${wt.chapter}`}
                  className="p-3 rounded-xl glass-subtle flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {wt.topic}
                    </p>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Chapter: {wt.chapter} • {wt.incorrect} incorrect of {wt.total}
                    </p>
                  </div>
                  <Badge tone={wt.accuracy < 50 ? 'rose' : 'amber'}>{wt.accuracy}%</Badge>
                </div>
              ))
            )}

            {data.recommendations.map((rec) => (
              <div key={rec.title} className="p-3.5 rounded-xl bg-violet-500/10 border border-violet-400/25 space-y-2">
                <div className="text-xs font-semibold text-violet-300">{rec.title}</div>
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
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
        </GlassCard>
      </div>
    </div>
  );
};
