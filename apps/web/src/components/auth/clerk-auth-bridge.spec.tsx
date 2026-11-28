import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

const mockUseAuth = vi.fn<() => { getToken: () => Promise<string | null>; isLoaded: boolean }>();
const mockRegisterAuthTokenProvider = vi.fn();

vi.mock('@clerk/nextjs', () => ({
  useAuth: () => mockUseAuth(),
}));

vi.mock('@/lib/api-client', () => ({
  registerAuthTokenProvider: (...args: unknown[]) => mockRegisterAuthTokenProvider(...args),
}));

import { ClerkAuthBridge } from './clerk-auth-bridge';

describe('ClerkAuthBridge (Auth Token Provider Lifecycle)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('does not register a token provider until Clerk auth has finished loading', () => {
    mockUseAuth.mockReturnValue({
      getToken: vi.fn().mockResolvedValue('clerk_jwt_token'),
      isLoaded: false,
    });

    render(<ClerkAuthBridge />);

    expect(mockRegisterAuthTokenProvider).not.toHaveBeenCalled();
  });

  it('registers Clerk getToken provider when loaded and clears it cleanly on unmount', async () => {
    const getToken = vi.fn().mockResolvedValue('clerk_live_jwt_123');
    mockUseAuth.mockReturnValue({
      getToken,
      isLoaded: true,
    });

    const { unmount } = render(<ClerkAuthBridge />);

    expect(mockRegisterAuthTokenProvider).toHaveBeenCalledTimes(1);
    const registeredFn = mockRegisterAuthTokenProvider.mock.calls[0]?.[0] as () => Promise<
      string | null
    >;
    expect(typeof registeredFn).toBe('function');

    const token = await registeredFn();
    expect(token).toBe('clerk_live_jwt_123');
    expect(getToken).toHaveBeenCalledTimes(1);

    unmount();
    expect(mockRegisterAuthTokenProvider).toHaveBeenLastCalledWith(null);
  });
});
