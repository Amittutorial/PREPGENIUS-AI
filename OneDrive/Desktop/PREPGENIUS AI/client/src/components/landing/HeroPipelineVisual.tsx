import React from 'react';
import { motion } from 'framer-motion';
import { FileText, Sparkles, CheckSquare, BarChart3, CheckCircle2, ArrowRight } from 'lucide-react';

export const HeroPipelineVisual: React.FC = () => {
  return (
    <div className="relative w-full max-w-5xl mx-auto mt-14">
      {/* Subtle purple-blue radial glow behind pipeline */}
      <div
        className="absolute -inset-6 rounded-[36px] blur-3xl opacity-35 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 22% 35%, rgba(139, 92, 246, 0.45), transparent 55%), radial-gradient(circle at 78% 65%, rgba(59, 130, 246, 0.45), transparent 55%)',
        }}
        aria-hidden="true"
      />

      <div className="relative glass-elevated glass-gradient-border rounded-3xl p-5 sm:p-8 overflow-hidden">
        {/* Top bar indicator */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 pb-5 mb-6 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-violet-400" />
            <span className="w-2.5 h-2.5 rounded-full bg-blue-400" />
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
            <span className="ml-2 text-xs font-medium tracking-wide uppercase" style={{ color: 'var(--text-secondary)' }}>
              Intelligent Study Pipeline
            </span>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono-num px-3 py-1 rounded-full glass-subtle" style={{ color: 'var(--accent-cyan)' }}>
            <Sparkles className="w-3.5 h-3.5" />
            <span>Gemini Structured Processing</span>
          </div>
        </div>

        {/* 4-Stage Pipeline Cards with Animated Connections */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 relative">
          {/* Stage 1: PDF Document */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.05 }}
            className="glass-panel rounded-2xl p-4 flex flex-col justify-between relative"
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="w-9 h-9 rounded-xl bg-violet-500/15 border border-violet-400/30 flex items-center justify-center text-violet-300">
                  <FileText className="w-4 h-4" />
                </span>
                <span className="text-[11px] font-mono-num px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-300">
                  01 • INPUT
                </span>
              </div>
              <h3 className="text-sm font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                PDF Documents
              </h3>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Multi-PDF upload with page-level text extraction &amp; scanned OCR.
              </p>
            </div>
            <div className="mt-4 space-y-1.5">
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-r from-violet-500 to-blue-500"
                  initial={{ width: '0%' }}
                  animate={{ width: '100%' }}
                  transition={{ duration: 1.4, delay: 0.3 }}
                />
              </div>
              <div className="flex justify-between text-[11px] font-mono-num" style={{ color: 'var(--text-muted)' }}>
                <span>Text + OCR</span>
                <span>Page Indexed</span>
              </div>
            </div>
          </motion.div>

          {/* Stage 2: AI Analysis */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.16 }}
            className="glass-panel rounded-2xl p-4 flex flex-col justify-between relative"
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-400/30 flex items-center justify-center text-blue-300">
                  <Sparkles className="w-4 h-4" />
                </span>
                <span className="text-[11px] font-mono-num px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-300">
                  02 • ANALYZE
                </span>
              </div>
              <h3 className="text-sm font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                AI Analysis
              </h3>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Extracts chapters, definitions, formulas, and overlapping concepts.
              </p>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {['Chapters', 'Formulas', 'Topics', 'Definitions'].map((tag) => (
                <span
                  key={tag}
                  className="text-[10px] px-2 py-0.5 rounded-md border"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    background: 'var(--glass-bg-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {tag}
                </span>
              ))}
            </div>
          </motion.div>

          {/* Stage 3: MCQ Generation */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.27 }}
            className="glass-panel rounded-2xl p-4 flex flex-col justify-between relative"
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-300">
                  <CheckSquare className="w-4 h-4" />
                </span>
                <span className="text-[11px] font-mono-num px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300">
                  03 • GENERATE
                </span>
              </div>
              <h3 className="text-sm font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                MCQ Questions
              </h3>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Validated 4-option MCQs with explanations &amp; source page refs.
              </p>
            </div>
            <div className="mt-4 space-y-1.5 text-[11px]">
              <div className="flex items-center gap-1.5 text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Duplicate-checked &amp; grounded</span>
              </div>
              <div className="flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                <span>Exportable to PDF &amp; DOCX</span>
              </div>
            </div>
          </motion.div>

          {/* Stage 4: Exam Results */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.38 }}
            className="glass-panel rounded-2xl p-4 flex flex-col justify-between relative"
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
                  <BarChart3 className="w-4 h-4" />
                </span>
                <span className="text-[11px] font-mono-num px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300">
                  04 • ACHIEVE
                </span>
              </div>
              <h3 className="text-sm font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Exam Results
              </h3>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Timed practice, negative marking, weak topic tracking &amp; revision.
              </p>
            </div>
            <div className="mt-4 grid grid-cols-3 gap-1.5 text-center">
              {[
                { k: 'Timer', v: 'Live' },
                { k: 'Review', v: 'Deep' },
                { k: 'Gaps', v: 'Mapped' },
              ].map((m) => (
                <div key={m.k} className="rounded-lg py-1.5 px-1 glass-subtle">
                  <div className="text-xs font-semibold font-mono-num" style={{ color: 'var(--text-primary)' }}>
                    {m.v}
                  </div>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {m.k}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>

        {/* Animated flow beam bar */}
        <div className="mt-5 hidden md:flex items-center justify-between px-10">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="flex-1 flex items-center">
              <div className="h-[2px] w-full bg-gradient-to-r from-violet-500/30 via-blue-400/60 to-cyan-400/30 relative overflow-hidden rounded-full">
                <motion.div
                  className="absolute inset-y-0 w-16 bg-gradient-to-r from-transparent via-cyan-300 to-transparent"
                  animate={{ x: ['-100%', '400%'] }}
                  transition={{
                    duration: 2.2,
                    repeat: Infinity,
                    ease: 'linear',
                    delay: idx * 0.45,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
