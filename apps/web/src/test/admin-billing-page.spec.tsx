import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { SubscriptionTier, TenantUsageSummary } from '@knowledge/shared';
import { LanguageProvider } from '@/context/language-context';

const mockFetchBillingUsage = vi.fn<() => Promise<TenantUsageSummary>>();
const mockUpgradeSubscription = vi.fn<(tier: SubscriptionTier) => Promise<{ tier: SubscriptionTier }>>();

vi.mock('@/lib/api-client', () => ({
  fetchBillingUsage: () => mockFetchBillingUsage(),
  upgradeSubscription: (tier: SubscriptionTier) => mockUpgradeSubscription(tier),
}));

import BillingPage from '@/app/(app)/admin/billing/page';

describe('Admin Billing Page Feature Tests (/admin/billing)', () => {
  const proUsage: TenantUsageSummary = {
    organizationId: 'org-alpha',
    tier: SubscriptionTier.PRO,
    currentPeriodStart: '2026-11-01T00:00:00.000Z',
    currentPeriodEnd: '2026-12-01T00:00:00.000Z',
    queryCount: 500,
    queryLimit: 2500,
    queryUsagePercent: 20,
    tokenCount: 1500000,
    tokenLimit: 5000000,
    tokenUsagePercent: 30,
    documentCount: 40,
    documentLimit: 500,
    isQuotaExceeded: false,
  };

  const enterpriseUsage: TenantUsageSummary = {
    ...proUsage,
    tier: SubscriptionTier.ENTERPRISE,
    queryLimit: 10000,
    queryUsagePercent: 5,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchBillingUsage.mockResolvedValue(proUsage);
    mockUpgradeSubscription.mockResolvedValue({ tier: SubscriptionTier.ENTERPRISE });
  });

  afterEach(() => {
    cleanup();
  });

  it('loads and displays current tier quotas, usage percentages, and the 10,000 Enterprise query limit', async () => {
    render(
      <LanguageProvider>
        <BillingPage />
      </LanguageProvider>,
    );

    await waitFor(() => {
      expect(mockFetchBillingUsage).toHaveBeenCalledTimes(1);
    });

    expect(screen.getByText('30%')).toBeInTheDocument();
    expect(screen.getByText('20%')).toBeInTheDocument();
    expect(screen.getByText('500 queries')).toBeInTheDocument();
    expect(screen.getByText('40 indexed')).toBeInTheDocument();
    expect(screen.getAllByText('10,000')).toHaveLength(2);
  });

  it('upgrades subscription tier, shows status confirmation, and refreshes usage metrics', async () => {
    mockFetchBillingUsage
      .mockResolvedValueOnce(proUsage)
      .mockResolvedValueOnce(enterpriseUsage);

    render(
      <LanguageProvider>
        <BillingPage />
      </LanguageProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('500 queries')).toBeInTheDocument();
    });

    // Two non-active plans expose upgrade buttons (FREE and ENTERPRISE); ENTERPRISE is the second one
    const upgradeButtons = screen.getAllByRole('button', { name: /upgrade|အဆင့်မြှင့်/i });
    expect(upgradeButtons).toHaveLength(2);
    const enterpriseUpgradeBtn = upgradeButtons[1];
    expect(enterpriseUpgradeBtn).toBeDefined();
    if (enterpriseUpgradeBtn) {
      fireEvent.click(enterpriseUpgradeBtn);
    }

    await waitFor(() => {
      expect(mockUpgradeSubscription).toHaveBeenCalledWith(SubscriptionTier.ENTERPRISE);
      expect(mockFetchBillingUsage).toHaveBeenCalledTimes(2);
    });

    expect(screen.getByRole('status')).toHaveTextContent(/Enterprise Scale/i);
  });

  it('degrades gracefully when billing API fails without crashing tier comparison view', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockFetchBillingUsage.mockRejectedValueOnce(new Error('503 Billing Service Unavailable'));

    try {
      render(
        <LanguageProvider>
          <BillingPage />
        </LanguageProvider>,
      );

      await waitFor(() => {
        expect(mockFetchBillingUsage).toHaveBeenCalledTimes(1);
      });

      expect(screen.getByText('Available Subscription Tiers')).toBeInTheDocument();
      expect(screen.getByText('Enterprise Scale')).toBeInTheDocument();
    } finally {
      consoleSpy.mockRestore();
    }
  });
});
