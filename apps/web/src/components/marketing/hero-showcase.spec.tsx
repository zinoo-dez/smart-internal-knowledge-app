import React from 'react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { HeroShowcase } from './hero-showcase';
import { LANDING_CONTENT } from '@/content/landing-content';

describe('HeroShowcase 2026 Interactive 3-Tier Switcher', () => {
  it('switches between Tier 2 RAG, Tier 1 OKF, and Tier 3 HITL previews', () => {
    render(<HeroShowcase mockup={LANDING_CONTENT.en.mockup} />);

    // Default tab is Tier 2 RAG
    expect(screen.getByText(LANDING_CONTENT.en.mockup.query)).toBeInTheDocument();
    expect(screen.getByText(/pgvector HNSW \+ RRF/i)).toBeInTheDocument();

    // Switch to Tier 1 OKF
    fireEvent.click(screen.getByRole('tab', { name: /Tier 1 · OKF/i }));
    expect(screen.getByText(/OKF Instant · \$0 · 0 LLM calls/i)).toBeInTheDocument();

    // Switch to Tier 3 HITL
    fireEvent.click(screen.getByRole('tab', { name: /Tier 3 · HITL/i }));
    expect(screen.getByText(/Human-in-the-Loop Confirmation/i)).toBeInTheDocument();
    expect(screen.getByText(/TTL 300s · Single-Use/i)).toBeInTheDocument();
  });
});
