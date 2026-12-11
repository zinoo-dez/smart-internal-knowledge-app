import React from 'react';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { BrandIcon } from '@/components/ui/brand-icon';
import { LanguageSwitcher } from '@/components/ui/language-switcher';
import { MobileNav } from '@/components/marketing/mobile-nav';
import { LandingContent } from '@/content/landing-content';

interface MarketingHeaderProps {
  nav: LandingContent['nav'];
}

export function MarketingHeader({ nav }: MarketingHeaderProps) {
  return (
    <header className="sticky top-0 z-50 bg-white/85 backdrop-blur-xl border-b border-slate-200/70 shadow-[0_1px_0_rgba(15,23,42,0.04)] transition-all">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand Logo */}
        <Link
          href="/"
          className="flex items-center gap-3 group rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
        >
          <BrandIcon className="w-9 h-9 shadow-sm group-hover:brightness-110 transition-all" />
          <div>
            <span className="font-bold text-slate-900 text-base tracking-tight block leading-snug">
              {nav.title}
            </span>
            <span className="text-[11px] text-slate-500 font-medium block">
              {nav.subtitle}
            </span>
          </div>
        </Link>

        {/* Desktop Navigation Links */}
        <nav aria-label="Primary" className="hidden md:flex items-center gap-2 text-sm font-medium text-slate-600">
          <a
            href="#features"
            className="px-3 py-1.5 rounded-lg hover:text-slate-900 hover:bg-slate-100/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {nav.features}
          </a>
          <a
            href="#architecture"
            className="px-3 py-1.5 rounded-lg hover:text-slate-900 hover:bg-slate-100/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {nav.architecture}
          </a>
          <a
            href="#use-cases"
            className="px-3 py-1.5 rounded-lg hover:text-slate-900 hover:bg-slate-100/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {nav.useCases}
          </a>
          <a
            href="#pricing"
            className="px-3 py-1.5 rounded-lg hover:text-slate-900 hover:bg-slate-100/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {nav.pricing}
          </a>
          <Link
            href="/docs"
            className="px-3 py-1.5 rounded-lg hover:text-slate-900 hover:bg-slate-100/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {nav.docs}
          </Link>
        </nav>

        {/* Desktop Right Actions */}
        <div className="hidden md:flex items-center gap-2.5">
          <LanguageSwitcher compact />
          <Link
            href="/admin/documents"
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors border border-slate-200 min-h-[38px] flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            {nav.admin}
          </Link>
          <Link
            href="/chat"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 shadow-sm shadow-blue-600/20 transition-all min-h-[38px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{nav.launch}</span>
          </Link>
        </div>

        {/* Mobile Actions & Menu */}
        <div className="md:hidden flex items-center gap-2">
          <LanguageSwitcher compact />
          <MobileNav nav={nav} />
        </div>
      </div>
    </header>
  );
}
