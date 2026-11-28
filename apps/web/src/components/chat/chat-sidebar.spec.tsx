import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { ConversationSummary } from '@knowledge/shared';
import { LanguageProvider } from '@/context/language-context';
import { ChatSidebar } from './chat-sidebar';

describe('ChatSidebar (Thread History, Keyboard Accessibility & Mobile Drawer)', () => {
  afterEach(() => {
    cleanup();
  });

  const sampleThreads: ConversationSummary[] = [
    {
      id: 'conv-1',
      organizationId: 'org-alpha',
      userId: 'user-1',
      title: 'WireGuard VPN Onboarding',
      messageCount: 4,
      createdAt: '2026-11-20T01:00:00.000Z',
      updatedAt: '2026-11-20T01:10:00.000Z',
    },
    {
      id: 'conv-2',
      organizationId: 'org-alpha',
      userId: 'user-1',
      title: 'Annual Leave Policy',
      messageCount: 2,
      createdAt: '2026-11-20T02:00:00.000Z',
      updatedAt: '2026-11-20T02:05:00.000Z',
    },
  ];

  function renderSidebar(overrides?: Partial<React.ComponentProps<typeof ChatSidebar>>) {
    const props: React.ComponentProps<typeof ChatSidebar> = {
      conversations: sampleThreads,
      activeConversationId: 'conv-1',
      isStreaming: false,
      isDesktopSidebarOpen: true,
      isMobileDrawerOpen: false,
      onCloseMobileDrawer: vi.fn(),
      onNewChat: vi.fn(),
      onSelectThread: vi.fn(),
      onDeleteThread: vi.fn(),
      ...overrides,
    };

    render(
      <LanguageProvider>
        <ChatSidebar {...props} />
      </LanguageProvider>,
    );

    return props;
  }

  it('renders empty state and zero count when no saved conversations exist', () => {
    renderSidebar({ conversations: [], activeConversationId: null });

    expect(screen.getByLabelText('0 total saved conversations')).toHaveTextContent('0');
    expect(screen.getByText(/no past conversations|စကားပြောမှတ်တမ်း မရှိသေးပါ/i)).toBeInTheDocument();
  });

  it('marks active conversation with aria-current and handles click, Enter/Space selection, and delete', () => {
    const props = renderSidebar();

    const activeThread = screen.getByRole('button', {
      name: 'Open conversation: WireGuard VPN Onboarding',
    });
    const inactiveThread = screen.getByRole('button', {
      name: 'Open conversation: Annual Leave Policy',
    });

    expect(activeThread).toHaveAttribute('aria-current', 'true');
    expect(inactiveThread).not.toHaveAttribute('aria-current');

    fireEvent.click(inactiveThread);
    expect(props.onSelectThread).toHaveBeenCalledWith('conv-2');

    fireEvent.keyDown(activeThread, { key: 'Enter' });
    fireEvent.keyDown(inactiveThread, { key: ' ' });
    expect(props.onSelectThread).toHaveBeenCalledWith('conv-1');
    expect(props.onSelectThread).toHaveBeenCalledTimes(3);

    const deleteBtn = screen.getByRole('button', {
      name: 'Delete conversation: Annual Leave Policy',
    });
    fireEvent.click(deleteBtn);
    expect(props.onDeleteThread).toHaveBeenCalledWith('conv-2', expect.anything());
  });

  it('disables New Chat button while streaming and triggers onNewChat when idle', () => {
    const streamingProps = renderSidebar({ isStreaming: true });
    const disabledBtn = screen.getByRole('button', { name: /new chat|new conversation|စကားဝိုင်းအသစ်/i });
    expect(disabledBtn).toBeDisabled();
    fireEvent.click(disabledBtn);
    expect(streamingProps.onNewChat).not.toHaveBeenCalled();

    cleanup();

    const idleProps = renderSidebar({ isStreaming: false });
    const enabledBtn = screen.getByRole('button', { name: /new chat|new conversation|စကားဝိုင်းအသစ်/i });
    expect(enabledBtn).toBeEnabled();
    fireEvent.click(enabledBtn);
    expect(idleProps.onNewChat).toHaveBeenCalledTimes(1);
  });

  it('closes mobile drawer when clicking close menu button', () => {
    const props = renderSidebar({ isMobileDrawerOpen: true });

    fireEvent.click(screen.getByRole('button', { name: 'Close menu' }));
    expect(props.onCloseMobileDrawer).toHaveBeenCalledTimes(1);
  });
});
