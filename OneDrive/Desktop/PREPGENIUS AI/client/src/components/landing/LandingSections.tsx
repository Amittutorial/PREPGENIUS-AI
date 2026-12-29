import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  FileUp,
  ScanText,
  Sparkles,
  CheckSquare,
  Timer,
  Download,
  BarChart3,
  BookOpen,
  ShieldCheck,
  Layers,
  ChevronDown,
  ArrowRight,
  Check,
  CheckCircle2,
  Bookmark,
  FileSpreadsheet,
  Brain,
  Target,
} from 'lucide-react';
import { GlassCard } from '../ui/GlassCard';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { PrepGeniusLogo } from '../brand/PrepGeniusLogo';

/* Section 2: Trusted Study Workflow Explanation */
export const WorkflowPillarsSection: React.FC = () => {
  const pillars = [
    {
      icon: <ShieldCheck className="w-5 h-5" />,
      title: 'Strictly Grounded in Your PDFs',
      desc: 'Questions, definitions, and formulas are extracted directly from the chapters and pages you upload.',
      tone: 'text-violet-300 bg-violet-500/15 border-violet-400/25',
    },
    {
      icon: <ScanText className="w-5 h-5" />,
      title: 'Digital Text + Scanned OCR',
      desc: 'Pages without selectable text are automatically rendered and OCR-processed so scanned notes are covered.',
      tone: 'text-blue-300 bg-blue-500/15 border-blue-400/25',
    },
    {
      icon: <Layers className="w-5 h-5" />,
      title: 'Chunked Full-Book Coverage',
      desc: 'Long textbooks and multi-PDF packs are analyzed chunk-by-chunk with page tracking rather than truncated.',
      tone: 'text-cyan-300 bg-cyan-500/15 border-cyan-400/25',
    },
    {
      icon: <CheckCircle2 className="w-5 h-5" />,
      title: 'Validated Output & References',
      desc: 'Every MCQ is schema-validated, deduplicated, and linked back to its source document, chapter, and page.',
      tone: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/25',
    },
  ];

  return (
    <section className="py-16 px-4 sm:px-6 max-w-7xl mx-auto">
      <div className="text-center max-w-2xl mx-auto mb-10">
        <Badge tone="cyan" className="mb-3">
          Engineering Reliability
        </Badge>
        <h2 className="text-2xl sm:text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>
          Built for real academic preparation, not generic chat
        </h2>
        <p className="text-sm mt-2.5" style={{ color: 'var(--text-secondary)' }}>
          Every step preserves document structure, page traceability, and exam-ready accuracy.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {pillars.map((p) => (
          <GlassCard key={p.title} interactive className="h-full">
            <div className={`w-10 h-10 rounded-xl border flex items-center justify-center mb-4 ${p.tone}`}>
              {p.icon}
            </div>
            <h3 className="text-base font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              {p.title}
            </h3>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {p.desc}
            </p>
          </GlassCard>
        ))}
      </div>
    </section>
  );
};

/* Section 3: Core Features */
export const CoreFeaturesSection: React.FC = () => {
  const features = [
    {
      icon: <FileUp className="w-5 h-5" />,
      title: 'Multi-PDF Upload & Preview',
      desc: 'Drag-and-drop multiple PDFs with real upload progress, cancellation, built-in page preview, and status tracking.',
    },
    {
      icon: <Sparkles className="w-5 h-5" />,
      title: 'Deep Gemini Analysis',
      desc: 'Organizes chapters, extracts definitions and formulas, detects repeated concepts, and maps cross-PDF overlaps.',
    },
    {
      icon: <CheckSquare className="w-5 h-5" />,
      title: 'Customizable MCQ Generator',
      desc: 'Generate 10 to 100 validated MCQs by chapter, important topic, difficulty level, and question type.',
    },
    {
      icon: <Timer className="w-5 h-5" />,
      title: 'Practice & Mock Examinations',
      desc: 'Full-screen timed mock exams with negative marking, question palette, mark-for-review, and detailed review.',
    },
    {
      icon: <Download className="w-5 h-5" />,
      title: 'PDF & Editable DOCX Center',
      desc: 'Export questions-only PDFs, answer keys, explanations, printable exam papers, and editable Word DOCX files.',
    },
    {
      icon: <Brain className="w-5 h-5" />,
      title: '9 Integrated AI Study Tools',
      desc: 'Study notes, flashcards, high-yield question finder, PYQ analysis, smart revision, and document-grounded chat.',
    },
  ];

  return (
    <section id="features" className="py-20 px-4 sm:px-6 max-w-7xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
        <div>
          <Badge tone="purple" className="mb-3">
            Core Capabilities
          </Badge>
          <h2 className="text-3xl sm:text-4xl font-bold" style={{ color: 'var(--text-primary)' }}>
            Everything you need from PDF to <span className="gradient-text">exam mastery</span>
          </h2>
        </div>
        <p className="text-sm max-w-md" style={{ color: 'var(--text-secondary)' }}>
          One unified study workspace replacing scattered PDFs, manual note-taking, and static quiz tools.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {features.map((f, idx) => (
          <motion.div
            key={f.title}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.35, delay: idx * 0.05 }}
          >
            <GlassCard interactive gradientBorder className="h-full flex flex-col justify-between">
              <div>
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center mb-4"
                  style={{
                    background: 'var(--gradient-primary-soft)',
                    color: 'var(--accent-cyan)',
                  }}
                >
                  {f.icon}
                </div>
                <h3 className="text-lg font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>
                  {f.title}
                </h3>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {f.desc}
                </p>
              </div>
            </GlassCard>
          </motion.div>
        ))}
      </div>
    </section>
  );
};

/* Section 4: How It Works */
export const HowItWorksSection: React.FC = () => {
  const steps = [
    {
      step: '01',
      title: 'Upload Study PDFs',
      desc: 'Add lecture notes, textbooks, or scanned handouts. Each page is indexed and OCR-checked.',
    },
    {
      step: '02',
      title: 'Run Gemini AI Analysis',
      desc: 'Watch chunked AI analysis build chapters, topic importance scores, definitions, and formulas.',
    },
    {
      step: '03',
      title: 'Generate & Edit MCQs',
      desc: 'Choose count, difficulty, and coverage. Edit or regenerate individual items anytime.',
    },
    {
      step: '04',
      title: 'Practice, Exam & Export',
      desc: 'Take timed mock exams, fix weak topics with smart revision, or download PDF & DOCX papers.',
    },
  ];

  return (
    <section id="how-it-works" className="py-20 px-4 sm:px-6 max-w-7xl mx-auto">
      <div className="text-center max-w-2xl mx-auto mb-12">
        <Badge tone="blue" className="mb-3">
          How It Works
        </Badge>
        <h2 className="text-3xl sm:text-4xl font-bold" style={{ color: 'var(--text-primary)' }}>
          Four structured steps from reading to retention
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {steps.map((s) => (
          <GlassCard key={s.step} className="relative">
            <span className="font-mono-num text-3xl font-bold gradient-text opacity-90">{s.step}</span>
            <h3 className="text-lg font-semibold mt-3 mb-2" style={{ color: 'var(--text-primary)' }}>
              {s.title}
            </h3>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {s.desc}
            </p>
          </GlassCard>
        ))}
      </div>
    </section>
  );
};

/* Section 5 & 6 & 7: Interactive Previews (Analysis, MCQ, Live Practice Sample) */
export const InteractivePreviewsSection: React.FC = () => {
  const [analysisTab, setAnalysisTab] = useState<'chapters' | 'formulas' | 'overlaps'>('chapters');
  const [selectedSampleOption, setSelectedSampleOption] = useState<number | null>(null);
  const [markedReview, setMarkedReview] = useState(false);

  const sampleCorrectIdx = 1;

  return (
    <section id="ai-tools" className="py-20 px-4 sm:px-6 max-w-7xl mx-auto space-y-16">
      {/* Section 5: AI Document Analysis Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-5 space-y-4">
          <Badge tone="purple">AI Document Analysis Preview</Badge>
          <h2 className="text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>
            Turn dense chapters into structured study intelligence
          </h2>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Analyze a single textbook or combine multiple PDFs in one session. PrepGenius builds a clean chapter index,
            surfaces repeated concepts across documents, and extracts formulas and definitions with page references.
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            {[
              { id: 'chapters', label: 'Chapter Outline' },
              { id: 'formulas', label: 'Extracted Formulas' },
              { id: 'overlaps', label: 'Cross-PDF Overlaps' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setAnalysisTab(tab.id as typeof analysisTab)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  analysisTab === tab.id ? 'btn-primary-gradient' : 'glass-panel'
                }`}
                style={analysisTab === tab.id ? undefined : { color: 'var(--text-secondary)' }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7">
          <GlassCard variant="elevated" gradientBorder>
            <div className="flex items-center justify-between mb-4 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-violet-400" />
                <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                  Sample Output Structure (Thermodynamics_Notes.pdf)
                </span>
              </div>
              <Badge tone="cyan">Preview</Badge>
            </div>

            {analysisTab === 'chapters' && (
              <div className="space-y-3">
                {[
                  { ch: 'Chapter 1', title: 'Laws of Thermodynamics & State Functions', pages: 'pp. 1–14', topics: 6 },
                  { ch: 'Chapter 2', title: 'Carnot Cycle, Entropy & Reversible Processes', pages: 'pp. 15–31', topics: 8 },
                  { ch: 'Chapter 3', title: 'Gibbs Free Energy & Equilibrium Criteria', pages: 'pp. 32–46', topics: 5 },
                ].map((item) => (
                  <div key={item.ch} className="p-3.5 rounded-xl glass-subtle flex items-center justify-between gap-4">
                    <div>
                      <span className="text-xs font-mono-num text-violet-400">{item.ch}</span>
                      <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                        {item.title}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-xs font-mono-num block" style={{ color: 'var(--text-secondary)' }}>
                        {item.pages}
                      </span>
                      <span className="text-[11px] text-cyan-400">{item.topics} key topics</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {analysisTab === 'formulas' && (
              <div className="space-y-3">
                <div className="p-4 rounded-xl glass-subtle">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                      Gibbs Free Energy Equation
                    </span>
                    <span className="text-xs font-mono-num text-cyan-400">Page 34</span>
                  </div>
                  <p className="font-mono-num text-base text-violet-300 my-1">ΔG = ΔH - TΔS</p>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Spontaneity condition at constant temperature and pressure (ΔG &lt; 0).
                  </p>
                </div>
                <div className="p-4 rounded-xl glass-subtle">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                      Carnot Thermal Efficiency
                    </span>
                    <span className="text-xs font-mono-num text-cyan-400">Page 19</span>
                  </div>
                  <p className="font-mono-num text-base text-violet-300 my-1">η = 1 - (T_cold / T_hot)</p>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Maximum theoretical efficiency between two thermal reservoirs in Kelvin.
                  </p>
                </div>
              </div>
            )}

            {analysisTab === 'overlaps' && (
              <div className="space-y-3">
                <div className="p-4 rounded-xl glass-subtle">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                      Second Law &amp; Entropy Increase
                    </span>
                    <Badge tone="emerald">Repeated 3× across PDFs</Badge>
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    Appears in Lecture_02.pdf (p. 9) and Problem_Set_Review.pdf (pp. 4, 12). Flagged as high-priority
                    for MCQ coverage.
                  </p>
                </div>
              </div>
            )}
          </GlassCard>
        </div>
      </div>

      {/* Section 6 & 7: MCQ Generation & Interactive Examination Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 order-2 lg:order-1">
          <GlassCard variant="elevated" gradientBorder>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-4 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center gap-2">
                <Badge tone="purple">Medium</Badge>
                <Badge tone="blue">Conceptual</Badge>
                <span className="text-xs font-mono-num" style={{ color: 'var(--text-muted)' }}>
                  Source: Thermodynamics_Notes.pdf • Page 19
                </span>
              </div>
              <button
                onClick={() => setMarkedReview((v) => !v)}
                className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg border cursor-pointer transition-colors ${
                  markedReview
                    ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                    : 'border-white/10 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                {markedReview ? 'Marked for Review' : 'Mark for Review'}
              </button>
            </div>

            <p className="text-base font-medium mb-4" style={{ color: 'var(--text-primary)' }}>
              Try clicking an option: For an ideal Carnot engine operating between 600 K and 300 K, what is its
              maximum theoretical thermal efficiency?
            </p>

            <div className="space-y-2.5">
              {['25%', '50%', '66.7%', '75%'].map((opt, idx) => {
                const isSelected = selectedSampleOption === idx;
                const isCorrect = idx === sampleCorrectIdx;
                let borderStyle = 'var(--border-subtle)';
                let bgStyle = 'var(--glass-bg-subtle)';
                if (selectedSampleOption !== null) {
                  if (isCorrect) {
                    borderStyle = 'rgba(16, 185, 129, 0.6)';
                    bgStyle = 'rgba(16, 185, 129, 0.14)';
                  } else if (isSelected) {
                    borderStyle = 'rgba(244, 63, 94, 0.6)';
                    bgStyle = 'rgba(244, 63, 94, 0.14)';
                  }
                }
                return (
                  <button
                    key={opt}
                    onClick={() => setSelectedSampleOption(idx)}
                    className="w-full text-left px-4 py-3 rounded-xl border text-sm flex items-center justify-between transition-all cursor-pointer"
                    style={{ borderColor: borderStyle, background: bgStyle, color: 'var(--text-primary)' }}
                  >
                    <span>
                      <span className="font-mono-num font-semibold mr-2.5 text-violet-400">
                        {String.fromCharCode(65 + idx)}.
                      </span>
                      {opt}
                    </span>
                    {selectedSampleOption !== null && isCorrect && (
                      <span className="text-xs font-medium text-emerald-400">Correct Answer</span>
                    )}
                  </button>
                );
              })}
            </div>

            {selectedSampleOption !== null && (
              <div className="mt-4 p-3.5 rounded-xl bg-blue-500/10 border border-blue-400/25 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                <strong style={{ color: 'var(--text-primary)' }}>Grounded Explanation:</strong> Using η = 1 − (T_cold /
                T_hot) = 1 − (300 / 600) = 0.50, or 50%. Derived from Chapter 2, Page 19.
              </div>
            )}
          </GlassCard>
        </div>

        <div className="lg:col-span-5 order-1 lg:order-2 space-y-4">
          <Badge tone="cyan">MCQ &amp; Interactive Exam Preview</Badge>
          <h2 className="text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>
            Practice every concept with instant clarity
          </h2>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Every generated MCQ includes four unambiguous choices, difficulty tags, chapter mapping, source PDF page
            references, and grounded explanations—ready for online testing or DOCX/PDF paper export.
          </p>
          <ul className="space-y-2 text-sm" style={{ color: 'var(--text-secondary)' }}>
            <li className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-400" />
              <span>Edit or regenerate any single MCQ in one click</span>
            </li>
            <li className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-400" />
              <span>Practice only incorrect questions after each test</span>
            </li>
            <li className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-400" />
              <span>Full-screen mock exams with configurable negative marking</span>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
};

/* Section 8: Performance Analytics Preview */
export const AnalyticsPreviewSection: React.FC = () => {
  return (
    <section className="py-20 px-4 sm:px-6 max-w-7xl mx-auto">
      <GlassCard variant="elevated" gradientBorder padding="lg">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-4">
            <Badge tone="emerald">Performance Analytics</Badge>
            <h2 className="text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>
              Pinpoint weak chapters before exam day
            </h2>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              All dashboard and analytics metrics are computed strictly from your real completed tests and uploaded
              documents. Track accuracy per chapter, spot recurring mistakes, and launch targeted AI smart revision.
            </p>
            <div className="grid grid-cols-2 gap-3 pt-2">
              {[
                { icon: <Target className="w-4 h-4 text-cyan-400" />, label: 'Chapter-Level Mastery' },
                { icon: <BarChart3 className="w-4 h-4 text-violet-400" />, label: 'Score Trend Over Time' },
                { icon: <Brain className="w-4 h-4 text-blue-400" />, label: 'Weak Topic Detection' },
                { icon: <FileSpreadsheet className="w-4 h-4 text-emerald-400" />, label: 'Downloadable Reports' },
              ].map((item) => (
                <div key={item.label} className="p-3 rounded-xl glass-subtle flex items-center gap-2.5 text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                  {item.icon}
                  <span>{item.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="p-5 rounded-2xl glass-panel space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                  Analytics Telemetry Layout
                </span>
                <span className="text-xs font-mono-num text-cyan-400">Live User Data Driven</span>
              </div>
              {[
                { topic: 'Chapter Accuracy Breakdown', width: '84%', color: 'from-violet-500 to-blue-500' },
                { topic: 'Concept Retention Index', width: '72%', color: 'from-blue-500 to-cyan-400' },
                { topic: 'Weak Topic Priority Queue', width: '58%', color: 'from-amber-400 to-rose-400' },
              ].map((bar) => (
                <div key={bar.topic} className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span style={{ color: 'var(--text-primary)' }}>{bar.topic}</span>
                    <span className="font-mono-num" style={{ color: 'var(--text-muted)' }}>
                      Sample Bar
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
                    <div className={`h-full rounded-full bg-gradient-to-r ${bar.color}`} style={{ width: bar.width }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </GlassCard>
    </section>
  );
};

/* Section 9: Pricing */
export const PricingSection: React.FC = () => {
  const plans = [
    {
      name: 'Starter Free',
      price: '$0',
      period: 'forever',
      desc: 'Ideal for testing multi-PDF analysis, practice quizzes, and printable exports.',
      features: [
        'Multi-PDF upload & built-in PDF preview',
        'OCR extraction for scanned PDFs',
        'AI chapter, topic, formula & definition analysis',
        'Up to 100 MCQs per generation batch',
        'PDF & DOCX Download Center',
      ],
      cta: 'Start Free Now',
      highlight: false,
    },
    {
      name: 'Pro Scholar',
      price: '$19',
      period: '/month',
      desc: 'Designed for intensive exam cohorts needing full mock exam suites & AI tools.',
      features: [
        'Everything in Starter Free',
        'Unlimited combined multi-PDF study sessions',
        'Full 9-tool AI Study Suite (Flashcards, PYQ, Tutor)',
        'Smart Revision & Weak Topic Diagnostics',
        'Priority processing queue & custom paper headers',
      ],
      cta: 'Get Started',
      highlight: true,
    },
    {
      name: 'Institution',
      price: 'Custom',
      period: 'licensing',
      desc: 'Tailored deployment for coaching centers, universities, and academic departments.',
      features: [
        'Dedicated MongoDB & cloud document storage',
        'Custom Gemini API quota allocation',
        'Department-wide exam paper standardization',
        'Role-based cohort onboarding',
      ],
      cta: 'Create Account',
      highlight: false,
    },
  ];

  return (
    <section id="pricing" className="py-20 px-4 sm:px-6 max-w-7xl mx-auto">
      <div className="text-center max-w-2xl mx-auto mb-12">
        <Badge tone="purple" className="mb-3">
          Transparent Plans
        </Badge>
        <h2 className="text-3xl sm:text-4xl font-bold" style={{ color: 'var(--text-primary)' }}>
          Simple plans built around real study workflows
        </h2>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {plans.map((plan) => (
          <GlassCard
            key={plan.name}
            variant={plan.highlight ? 'elevated' : 'default'}
            gradientBorder={plan.highlight}
            className="flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-lg font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {plan.name}
                </h3>
                {plan.highlight && <Badge tone="cyan">Full Suite</Badge>}
              </div>
              <div className="flex items-baseline gap-1.5 mb-2">
                <span className="text-3xl font-bold font-mono-num" style={{ color: 'var(--text-primary)' }}>
                  {plan.price}
                </span>
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {plan.period}
                </span>
              </div>
              <p className="text-sm mb-6" style={{ color: 'var(--text-secondary)' }}>
                {plan.desc}
              </p>
              <ul className="space-y-2.5 mb-8">
                {plan.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2 text-sm" style={{ color: 'var(--text-secondary)' }}>
                    <Check className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
            <Link to="/register" className="block">
              <Button variant={plan.highlight ? 'primary' : 'secondary'} className="w-full">
                {plan.cta}
              </Button>
            </Link>
          </GlassCard>
        ))}
      </div>
    </section>
  );
};

/* Section 10: FAQ */
export const FaqSection: React.FC = () => {
  const faqs = [
    {
      q: 'Does PrepGenius AI support scanned PDFs and image-based lecture notes?',
      a: 'Yes. During extraction, every page is checked for selectable text. Pages with insufficient text are rendered and processed through OCR automatically before Gemini analysis runs.',
    },
    {
      q: 'How do you make sure multi-page PDFs are fully analyzed?',
      a: 'Instead of sending a single truncated prompt, PrepGenius processes documents in page-indexed chunks, tracks exact page coverage, and merges overlapping topics across chunks and selected PDFs.',
    },
    {
      q: 'Can I edit or regenerate individual MCQs after AI generation?',
      a: 'Yes. Every MCQ can be edited inline (question, four options, answer key, explanation, chapter, and page reference) or regenerated individually while avoiding duplicates.',
    },
    {
      q: 'What export formats are available in the Download Center?',
      a: 'You can export questions-only PDFs, questions with answer keys, questions with full explanations, editable DOCX Word files, and formal printable examination papers with custom headers and instructions.',
    },
    {
      q: 'Is my Google Gemini API key exposed in the browser?',
      a: 'Never. All Gemini API calls execute strictly on the Node.js backend, with JWT-authenticated user ownership enforcement across every document, MCQ set, and exam attempt.',
    },
  ];

  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="faq" className="py-20 px-4 sm:px-6 max-w-4xl mx-auto">
      <div className="text-center mb-10">
        <Badge tone="blue" className="mb-3">
          FAQ
        </Badge>
        <h2 className="text-3xl font-bold" style={{ color: 'var(--text-primary)' }}>
          Frequently asked questions
        </h2>
      </div>

      <div className="space-y-3">
        {faqs.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <GlassCard key={item.q} padding="none" className="overflow-hidden">
              <button
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 cursor-pointer"
              >
                <span className="text-sm sm:text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {item.q}
                </span>
                <ChevronDown
                  className={`w-4 h-4 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                  style={{ color: 'var(--text-secondary)' }}
                />
              </button>
              {isOpen && (
                <div className="px-6 pb-5 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {item.a}
                </div>
              )}
            </GlassCard>
          );
        })}
      </div>
    </section>
  );
};

/* Section 11 & 12: Final CTA + Footer */
export const FinalCtaAndFooter: React.FC = () => {
  return (
    <>
      <section className="py-16 px-4 sm:px-6 max-w-5xl mx-auto">
        <GlassCard variant="elevated" gradientBorder padding="lg" className="text-center">
          <Badge tone="cyan" className="mb-4">
            Upload. Understand. Practice. Achieve.
          </Badge>
          <h2 className="text-3xl sm:text-4xl font-bold mb-3" style={{ color: 'var(--text-primary)' }}>
            Ready to transform your PDFs into exam mastery?
          </h2>
          <p className="text-sm sm:text-base max-w-xl mx-auto mb-7" style={{ color: 'var(--text-secondary)' }}>
            Create your free PrepGenius AI workspace, upload your study materials, and start practicing in minutes.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link to="/register">
              <Button size="lg" rightIcon={<ArrowRight className="w-4 h-4" />}>
                Start Learning Free
              </Button>
            </Link>
            <Link to="/login">
              <Button variant="secondary" size="lg">
                Sign In to Workspace
              </Button>
            </Link>
          </div>
        </GlassCard>
      </section>

      <footer
        className="mt-10 border-t py-10 px-4 sm:px-6"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <PrepGeniusLogo size="sm" showTagline />
          <div className="flex flex-wrap gap-6 text-xs" style={{ color: 'var(--text-secondary)' }}>
            <a href="#features" className="hover:text-[var(--accent-cyan)]">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-[var(--accent-cyan)]">
              How It Works
            </a>
            <a href="#ai-tools" className="hover:text-[var(--accent-cyan)]">
              AI Tools
            </a>
            <a href="#pricing" className="hover:text-[var(--accent-cyan)]">
              Pricing
            </a>
            <a href="#faq" className="hover:text-[var(--accent-cyan)]">
              FAQ
            </a>
            <Link to="/login" className="hover:text-[var(--accent-cyan)]">
              Login
            </Link>
          </div>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            © {new Date().getFullYear()} PrepGenius AI. Powered by Google Gemini.
          </p>
        </div>
      </footer>
    </>
  );
};
