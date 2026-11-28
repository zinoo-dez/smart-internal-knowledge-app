export interface SseEvent {
  type: string;
  [key: string]: unknown;
}

const MAX_SSE_BUFFER_CHARS = 1_000_000;

/**
 * Stateful SSE line-buffered parser that safely handles JSON events split across
 * arbitrary TCP / ReadableStream chunk boundaries without dropping tokens or metadata.
 * Enforces an upper bound on incomplete line buffering to prevent browser OOM on malformed streams.
 */
export function createSseLineParser(maxBufferChars = MAX_SSE_BUFFER_CHARS) {
  let buffer = '';

  return {
    push(chunkText: string): SseEvent[] {
      buffer += chunkText;
      const lines = buffer.split('\n');
      // Keep the trailing fragment (empty string if chunk ended on '\n') for the next chunk
      const trailing = lines.pop() ?? '';
      buffer = trailing.length > maxBufferChars ? trailing.slice(-maxBufferChars) : trailing;

      const events: SseEvent[] = [];
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload) as SseEvent;
          if (parsed && typeof parsed.type === 'string') {
            events.push(parsed);
          }
        } catch {
          // Skip malformed non-JSON lines safely
        }
      }
      return events;
    },

    flush(): SseEvent[] {
      if (!buffer.trim()) {
        buffer = '';
        return [];
      }
      const trailing = buffer;
      buffer = '';
      return this.push(`${trailing}\n`);
    },
  };
}
