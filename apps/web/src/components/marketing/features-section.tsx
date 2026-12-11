import React from 'react';
import {
  Layers,
  Network,
  ShieldCheck,
  Languages,
  Cpu,
  BarChart3,
  CheckCircle2,
} from 'lucide-react';
import { LandingContent } from '@/content/landing-content';

interface FeaturesSectionProps {
  features: LandingContent['features'];
}

const FEATURE_ICONS = [Layers, Network, ShieldCheck, Languages, Cpu, BarChart3];

export function FeaturesSection({ features }: FeaturesSectionProps) {
  return (
    <section id="features" className="py-20 md:py-28 bg-slate-50/80 scroll-mt-20 border-t border-slate-200/70">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-14">
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-slate-950 tracking-tight leading-[1.35] mb-4">
            {features.title}
          </h2>
          <p className="text-base text-slate-600 leading-[1.65]">
            {features.subtitle}
          </p>
        </div>

        {/* 2026 Asymmetric 12-Column Bento Grid */}
        <div className="grid grid-cols-1 md:grid-cols-6 lg:grid-cols-12 gap-5">
          {features.items.map((feat, idx) => {
            const Icon = FEATURE_ICONS[idx % FEATURE_ICONS.length] || Layers;
            const isHeroBento = idx === 0;
            const isWideBottom = idx === 5;
            const colSpan = isHeroBento
              ? 'md:col-span-6 lg:col-span-7 bg-slate-950 text-white border-slate-800 shadow-lg'
              : idx === 1
                ? 'md:col-span-6 lg:col-span-5 bg-white text-slate-900 border-slate-200/90 shadow-xs'
                : isWideBottom
                  ? 'md:col-span-6 lg:col-span-12 bg-white text-slate-900 border-slate-200/90 shadow-xs'
                  : 'md:col-span-2 lg:col-span-4 bg-white text-slate-900 border-slate-200/90 shadow-xs';

            return (
              <div
                key={idx}
                className={`rounded-2xl p-6 sm:p-7 border transition-all hover:shadow-md ${
                  isHeroBento ? 'hover:border-blue-500/50' : 'hover:border-blue-300/80'
                } flex flex-col justify-between gap-5 ${colSpan}`}
              >
                <div className={isWideBottom ? 'lg:flex lg:items-center lg:justify-between lg:gap-8' : ''}>
                  <div className={isWideBottom ? 'lg:max-w-2xl' : ''}>
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center mb-4 border ${
                        isHeroBento
                          ? 'bg-blue-500/15 border-blue-500/30 text-blue-400'
                          : 'bg-blue-50 border-blue-100 text-blue-600'
                      }`}
                    >
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <h3
                      className={`text-base sm:text-lg font-bold mb-2 leading-[1.35] ${
                        isHeroBento ? 'text-white' : 'text-slate-900'
                      }`}
                    >
                      {feat.title}
                    </h3>
                    <p
                      className={`text-xs sm:text-sm leading-[1.65] ${
                        isHeroBento ? 'text-slate-300' : 'text-slate-600'
                      }`}
                    >
                      {feat.description}
                    </p>
                  </div>

                  {isHeroBento && (
                    <div className="mt-5 grid grid-cols-3 gap-2 text-[11px] font-mono">
                      <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                        <div className="text-emerald-400 font-semibold">Tier 1 · OKF</div>
                        <div className="text-slate-400 mt-0.5">$0 · &lt;10ms</div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                        <div className="text-sky-400 font-semibold">Tier 2 · RRF</div>
                        <div className="text-slate-400 mt-0.5">HNSW + BM25</div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-900 border border-slate-800">
                        <div className="text-violet-400 font-semibold">Tier 3 · HITL</div>
                        <div className="text-slate-400 mt-0.5">MCP + 300s</div>
                      </div>
                    </div>
                  )}
                </div>

                <div
                  className={`pt-3.5 border-t flex items-center justify-between text-[11px] font-mono ${
                    isHeroBento
                      ? 'border-slate-800 text-slate-400'
                      : 'border-slate-100 text-slate-500'
                  }`}
                >
                  <span>{feat.tag}</span>
                  <CheckCircle2
                    className={`w-3.5 h-3.5 ${isHeroBento ? 'text-blue-400' : 'text-blue-600'}`}
                    aria-hidden="true"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
