'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  Bot,
  CheckCircle2,
  Cpu,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { LandingContent } from '@/content/landing-content';

interface HeroShowcaseProps {
  mockup: LandingContent['mockup'];
}

type ShowcaseTier = 'rag' | 'okf' | 'agent';

export function HeroShowcase({ mockup }: HeroShowcaseProps) {
  const [activeTier, setActiveTier] = useState<ShowcaseTier>('rag');

  return (
    <div className="max-w-4xl mx-auto rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_60px_-15px_rgba(15,23,42,0.14)] overflow-hidden">
      {/* Dark Editorial Window Chrome */}
      <div className="bg-slate-950 px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2.5">
          <div className="flex gap-1.5" aria-hidden="true">
            <div className="w-2.5 h-2.5 rounded-full bg-slate-700" />
            <div className="w-2.5 h-2.5 rounded-full bg-slate-700" />
            <div className="w-2.5 h-2.5 rounded-full bg-slate-700" />
          </div>
          <span className="font-mono text-[11px] text-slate-300 tracking-tight">
            {mockup.title}
          </span>
        </div>

        {/* Interactive 3-Tier Switcher */}
        <div
          role="tablist"
          aria-label="3-Tier Hybrid AI Routing Preview"
          className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTier === 'okf'}
            onClick={() => setActiveTier('okf')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all min-h-[28px] inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              activeTier === 'okf'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Zap className="w-3 h-3" aria-hidden="true" />
            <span>Tier 1 · OKF</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTier === 'rag'}
            onClick={() => setActiveTier('rag')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all min-h-[28px] inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              activeTier === 'rag'
                ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Activity className="w-3 h-3" aria-hidden="true" />
            <span>Tier 2 · RAG</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTier === 'agent'}
            onClick={() => setActiveTier('agent')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all min-h-[28px] inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              activeTier === 'agent'
                ? 'bg-violet-500/20 text-violet-300 border border-violet-500/30'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Cpu className="w-3 h-3" aria-hidden="true" />
            <span>Tier 3 · HITL</span>
          </button>
        </div>

        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold text-[11px]">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" aria-hidden="true" />
          {mockup.confidence}
        </span>
      </div>

      {/* Interactive Chat Body */}
      <div className="p-5 sm:p-7 space-y-5 bg-slate-50/70">
        {activeTier === 'rag' && (
          <>
            <div className="flex justify-end items-start gap-2.5">
              <div className="bg-blue-600 text-white text-sm px-4 py-2.5 rounded-2xl rounded-tr-none max-w-lg shadow-sm font-medium leading-relaxed">
                {mockup.query}
              </div>
              <div
                className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-bold shrink-0"
                aria-hidden="true"
              >
                U
              </div>
            </div>

            <div className="flex justify-start items-start gap-2.5">
              <div
                className="w-8 h-8 rounded-xl bg-white border border-slate-200 text-blue-600 flex items-center justify-center shrink-0 shadow-sm"
                aria-hidden="true"
              >
                <Bot className="w-4 h-4" />
              </div>
              <div className="bg-white border border-slate-200 text-slate-800 text-sm p-4 rounded-2xl rounded-tl-none max-w-xl shadow-sm space-y-3">
                <p className="leading-relaxed">
                  {mockup.answer.replace(' [1]', '')}{' '}
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-semibold text-xs border border-blue-200">
                    {mockup.sourceNum}
                  </span>
                </p>

                <div className="pt-3 border-t border-slate-100">
                  <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                    <BookOpen className="w-3 h-3 text-blue-600" aria-hidden="true" />
                    <span>{mockup.citedSourcesLabel}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 font-medium border border-blue-100">
                      <span className="font-semibold">{mockup.sourceNum}</span>
                      <span>{mockup.sourceTitle}</span>
                      <span className="text-[10px] text-blue-600 font-mono">{mockup.sourcePage}</span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-500">
                      pgvector HNSW + RRF (k=60)
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {activeTier === 'okf' && (
          <>
            <div className="flex justify-end items-start gap-2.5">
              <div className="bg-blue-600 text-white text-sm px-4 py-2.5 rounded-2xl rounded-tr-none max-w-lg shadow-sm font-medium leading-relaxed">
                How many annual leave days do employees get? / ဝန်ထမ်းခွင့်ရက် ဘယ်နှစ်ရက်ရလဲ?
              </div>
              <div
                className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-bold shrink-0"
                aria-hidden="true"
              >
                U
              </div>
            </div>

            <div className="flex justify-start items-start gap-2.5">
              <div
                className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0 shadow-sm"
                aria-hidden="true"
              >
                <Zap className="w-4 h-4" />
              </div>
              <div className="bg-white border border-slate-200 text-slate-800 text-sm p-4 rounded-2xl rounded-tl-none max-w-xl shadow-sm space-y-3">
                <p className="leading-relaxed">
                  Full-time employees are entitled to <strong>14 days</strong> paid annual leave and{' '}
                  <strong>10 days</strong> paid sick leave per year. Submit requests 3 working days in advance.
                </p>
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    OKF Instant · $0 · 0 LLM calls
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    hr-001 · score 1.00 · 6ms
                  </span>
                </div>
              </div>
            </div>
          </>
        )}

        {activeTier === 'agent' && (
          <>
            <div className="flex justify-end items-start gap-2.5">
              <div className="bg-blue-600 text-white text-sm px-4 py-2.5 rounded-2xl rounded-tr-none max-w-lg shadow-sm font-medium leading-relaxed">
                Create a HIGH priority IT ticket for WireGuard VPN timeout on staging.
              </div>
              <div
                className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-bold shrink-0"
                aria-hidden="true"
              >
                U
              </div>
            </div>

            <div className="flex justify-start items-start gap-2.5">
              <div
                className="w-8 h-8 rounded-xl bg-violet-50 border border-violet-200 text-violet-700 flex items-center justify-center shrink-0 shadow-sm"
                aria-hidden="true"
              >
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="bg-white border border-amber-200 text-slate-800 text-sm p-4 rounded-2xl rounded-tl-none max-w-xl shadow-sm space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-amber-900 text-xs uppercase tracking-wide">
                    Human-in-the-Loop Confirmation
                  </span>
                  <span className="font-mono text-[11px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                    TTL 300s · Single-Use
                  </span>
                </div>
                <pre className="p-2.5 rounded-lg bg-slate-950 text-slate-100 font-mono text-[11px] overflow-x-auto">
                  {`tool: "create_internal_ticket" | priority: "HIGH" | category: "IT"`}
                </pre>
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-3 py-1.5 rounded-md bg-emerald-600 text-white font-semibold">
                    Approve &amp; Execute
                  </span>
                  <span className="px-3 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 font-medium">
                    Cancel
                  </span>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Bottom Interactive Prompt Bar */}
      <div className="px-4 py-3 bg-white border-t border-slate-200 flex items-center justify-between gap-3 text-xs text-slate-500">
        <span className="truncate font-mono text-[11px]">{mockup.inputPlaceholder}</span>
        <Link
          href="/chat"
          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[36px] bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <span>{mockup.launchButton}</span>
          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
