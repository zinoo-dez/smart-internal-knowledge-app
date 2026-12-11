import React from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, ShieldCheck } from 'lucide-react';
import { LandingContent } from '@/content/landing-content';
import { HeroShowcase } from '@/components/marketing/hero-showcase';

interface HeroSectionProps {
  hero: LandingContent['hero'];
  mockup: LandingContent['mockup'];
}

export function HeroSection({ hero, mockup }: HeroSectionProps) {
  return (
    <section className="relative pt-14 pb-20 md:pt-20 md:pb-28 overflow-hidden bg-white bg-architectural-grid">
      {/* Subtle 2026 Ambient Radial Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[820px] h-[420px] rounded-full bg-gradient-to-tr from-blue-500/10 via-sky-400/10 to-emerald-400/10 blur-3xl"
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto">
          {/* Pill Badge (no Sparkles icon) */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/90 border border-blue-200/80 text-blue-700 text-xs font-semibold mb-6 shadow-xs">
            <ShieldCheck className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
            <span>{hero.badge}</span>
          </div>

          {/* Main Headline (Myanmar-safe >=1.35 line-height) */}
          <h1 className="text-3xl sm:text-5xl md:text-[3.25rem] font-extrabold text-slate-950 tracking-tight leading-[1.35] mb-6">
            {hero.title}{' '}
            <span className="bg-gradient-to-r from-blue-600 to-sky-600 bg-clip-text text-transparent">
              {hero.highlight}
            </span>
          </h1>

          {/* Subtitle */}
          <p className="text-base sm:text-lg text-slate-600 leading-[1.65] mb-9 max-w-2xl mx-auto">
            {hero.subtitle}
          </p>

          {/* Dual CTAs (WCAG >= 44px touch targets) */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 mb-14">
            <Link
              href="/chat"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 shadow-md shadow-blue-600/20 transition-all min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <span>{hero.ctaLaunch}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            <Link
              href="/docs"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 hover:text-slate-900 transition-colors min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <BookOpen className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <span>{hero.ctaDocs}</span>
            </Link>
          </div>
        </div>

        {/* Interactive 2026 3-Tier Showcase */}
        <HeroShowcase mockup={mockup} />
      </div>
    </section>
  );
}
