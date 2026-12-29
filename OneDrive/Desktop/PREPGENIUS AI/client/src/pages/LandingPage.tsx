import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Sparkles } from 'lucide-react';
import { AmbientBackground } from '../components/ui/AmbientBackground';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { LandingNavbar } from '../components/landing/LandingNavbar';
import { HeroPipelineVisual } from '../components/landing/HeroPipelineVisual';
import {
  WorkflowPillarsSection,
  CoreFeaturesSection,
  HowItWorksSection,
  InteractivePreviewsSection,
  AnalyticsPreviewSection,
  PricingSection,
  FaqSection,
  FinalCtaAndFooter,
} from '../components/landing/LandingSections';

export const LandingPage: React.FC = () => {
  return (
    <div className="relative min-h-screen">
      <AmbientBackground />
      <div className="relative z-10">
        <LandingNavbar />

        {/* Section 1: Hero */}
        <section id="home" className="pt-16 pb-12 sm:pt-24 sm:pb-16 px-4 sm:px-6 max-w-7xl mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="max-w-3xl mx-auto"
          >
            <Badge tone="purple" className="mb-5 px-3.5 py-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Upload. Understand. Practice. Achieve.</span>
            </Badge>

            <h1
              className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08]"
              style={{ color: 'var(--text-primary)' }}
            >
              Your Study Material.{' '}
              <span className="gradient-text block sm:inline">Transformed by AI.</span>
            </h1>

            <p
              className="mt-5 text-base sm:text-lg max-w-2xl mx-auto leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              Upload your PDFs and turn every chapter into intelligent MCQs, personalized practice tests and
              exam-ready preparation.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <Link to="/register">
                <Button size="lg" rightIcon={<ArrowRight className="w-4 h-4" />}>
                  Start Learning Free
                </Button>
              </Link>
              <a href="#features">
                <Button variant="secondary" size="lg">
                  Explore Features
                </Button>
              </a>
            </div>
          </motion.div>

          <HeroPipelineVisual />
        </section>

        <WorkflowPillarsSection />
        <CoreFeaturesSection />
        <HowItWorksSection />
        <InteractivePreviewsSection />
        <AnalyticsPreviewSection />
        <PricingSection />
        <FaqSection />
        <FinalCtaAndFooter />
      </div>
    </div>
  );
};
