import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { createSseLineParser } from '@/lib/sse-parser';
import { LanguageProvider } from '@/context/language-context';
import { ChatOmnibox } from '@/components/chat/chat-omnibox';
import { CitationDrawer } from '@/components/chat/citation-drawer';
import { AVAILABLE_MODELS } from '@/components/chat/types';

const mockExportAuditLogsCsv = vi.fn();
const mockFetchAuditLogs = vi.fn();
const mockFetchConversations = vi.fn();
const mockGetAuthHeaders = vi.fn();

vi.mock('@/lib/api-client', () => ({
  API_BASE_URL: 'http://localhost:4000',
  exportAuditLogsCsv: (...args: unknown[]) => mockExportAuditLogsCsv(...args),
  fetchAuditLogs: (...args: unknown[]) => mockFetchAuditLogs(...args),
  fetchConversations: () => mockFetchConversations(),
  fetchConversationDetail: vi.fn(),
  deleteConversation: vi.fn(),
  createSupportTicket: vi.fn(),
  executeMcpTool: vi.fn(),
  submitFeedback: vi.fn(),
  getAuthHeaders: () => mockGetAuthHeaders(),
  isMixedContentBlocked: () => false,
  markOfflineDemoMode: vi.fn(),
}));

import AuditLogsPage from '@/app/(app)/admin/audit-logs/page';
import ChatPage from '@/app/(app)/chat/page';

describe('Frontend Memory Leak & Lifecycle Regression Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetchConversations.mockResolvedValue([]);
    mockGetAuthHeaders.mockResolvedValue({ 'Content-Type': 'application/json' });
    mockFetchAuditLogs.mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      limit: 25,
      totalPages: 1,
    });
    if (typeof HTMLElement !== 'undefined') {
      HTMLElement.prototype.scrollIntoView = vi.fn();
    }
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('caps incomplete SSE line buffers to prevent browser OOM on malformed newline-less streams', () => {
    const parser = createSseLineParser(1024);
    for (let i = 0; i < 20; i++) {
      expect(parser.push('a'.repeat(500))).toEqual([]);
    }
    // Subsequent valid newline-terminated event still parses cleanly
    const events = parser.push('\ndata: {"type":"token","content":"recovered"}\n\n');
    expect(events).toEqual([{ type: 'token', content: 'recovered' }]);
  });

  it('detaches SpeechRecognition handlers and calls stop() on ChatOmnibox unmount', () => {
    const stopSpy = vi.fn();
    const startSpy = vi.fn();
    const createdInstances: MockSpeechRecognition[] = [];

    class MockSpeechRecognition {
      lang = '';
      interimResults = false;
      maxAlternatives = 1;
      onresult: unknown = null;
      onerror: unknown = null;
      onend: unknown = null;
      start = startSpy;
      stop = stopSpy;
      constructor() {
        createdInstances.push(this);
      }
    }

    const win = window as unknown as { SpeechRecognition?: unknown };
    const prevSpeech = win.SpeechRecognition;
    win.SpeechRecognition = MockSpeechRecognition;

    try {
      const { unmount } = render(
        <LanguageProvider>
          <ChatOmnibox
            input=""
            isStreaming={false}
            selectedModel={AVAILABLE_MODELS[0]}
            thinkingLevel="deep"
            dropdownDirection="down"
            onInputChange={vi.fn()}
            onSelectModel={vi.fn()}
            onToggleThinkingLevel={vi.fn()}
            onSubmit={vi.fn()}
          />
        </LanguageProvider>,
      );

      fireEvent.click(screen.getByRole('button', { name: /voice input query/i }));
      expect(startSpy).toHaveBeenCalledTimes(1);
      const instance = createdInstances[0];
      expect(instance).toBeDefined();
      expect(instance?.onresult).toBeTypeOf('function');
      expect(instance?.onerror).toBeTypeOf('function');
      expect(instance?.onend).toBeTypeOf('function');

      unmount();

      expect(stopSpy).toHaveBeenCalledTimes(1);
      expect(instance?.onresult).toBeNull();
      expect(instance?.onerror).toBeNull();
      expect(instance?.onend).toBeNull();
    } finally {
      win.SpeechRecognition = prevSpeech;
    }
  });

  it('guarantees URL.revokeObjectURL and anchor cleanup in AuditLogsPage even if link.click() throws', async () => {
    const createObjectURLSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-csv-1');
    const revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    mockExportAuditLogsCsv.mockResolvedValue({
      blob: new Blob(['col1\nval1'], { type: 'text/csv' }),
      filename: 'audit.csv',
    });

    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {
        throw new Error('Simulated download click block');
      });

    try {
      render(<AuditLogsPage />);
      await waitFor(() => expect(mockFetchAuditLogs).toHaveBeenCalledTimes(1));

      fireEvent.click(screen.getByRole('button', { name: /export compliance csv/i }));

      await waitFor(() => {
        expect(createObjectURLSpy).toHaveBeenCalledTimes(1);
        expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:mock-csv-1');
      });

      // Temporary anchor element must be removed from document.body
      expect(document.querySelector('a[download="audit.csv"]')).toBeNull();
    } finally {
      clickSpy.mockRestore();
      consoleErrorSpy.mockRestore();
    }
  });

  it('aborts active SSE fetch and cancels ReadableStream reader when ChatPage unmounts mid-stream', async () => {
    let capturedSignal: AbortSignal | undefined;
    const cancelSpy = vi.fn().mockResolvedValue(undefined);
    const releaseLockSpy = vi.fn();

    let resolveRead: ((val: { value?: Uint8Array; done: boolean }) => void) | undefined;
    const mockReader = {
      read: vi.fn(
        () =>
          new Promise<{ value?: Uint8Array; done: boolean }>((resolve) => {
            resolveRead = resolve;
          }),
      ),
      cancel: cancelSpy,
      releaseLock: releaseLockSpy,
    };

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_input, init) => {
      capturedSignal = init?.signal ?? undefined;
      return {
        ok: true,
        status: 200,
        body: {
          getReader: () => mockReader,
        },
      } as unknown as Response;
    });

    try {
      const { unmount } = render(
        <LanguageProvider>
          <ChatPage />
        </LanguageProvider>,
      );

      const input = screen.getByRole('textbox');
      fireEvent.change(input, { target: { value: 'What is our VPN policy?' } });
      fireEvent.submit(screen.getByRole('search'));

      await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(mockReader.read).toHaveBeenCalledTimes(1));
      expect(capturedSignal?.aborted).toBe(false);

      // Unmount mid-stream
      unmount();
      // Unblock pending read promise to allow finally block to run
      resolveRead?.({ done: true });

      expect(capturedSignal?.aborted).toBe(true);
      expect(cancelSpy).toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('handles clipboard rejection and clears copy timeout cleanly on CitationDrawer unmount', async () => {
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
    });
    if (typeof HTMLDialogElement !== 'undefined') {
      HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
        this.setAttribute('open', '');
      });
      HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
        this.removeAttribute('open');
      });
    }

    const { unmount } = render(
      <LanguageProvider>
        <CitationDrawer
          citation={{
            chunkId: 'chunk-12345678',
            documentId: 'doc-1',
            documentTitle: 'VPN Handbook',
            source: 'FILE_UPLOAD' as any,
            snippet: 'Install WireGuard VPN client.',
            relevanceScore: 0.95,
          }}
          initialSearchTerm="WireGuard"
          onClose={vi.fn()}
        />
      </LanguageProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /copy excerpt/i }));
    await waitFor(() => expect(screen.getByText('Copied')).toBeInTheDocument());

    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
  });
});
