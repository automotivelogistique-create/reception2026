import { useEffect, useRef } from 'react';

interface SSEHandlers {
  onSessionsChanged?: () => void;
  onSessionScanned?: (sessionId: string) => void;
  onConfigChanged?: () => void;
  onRightsChanged?: () => void;
}

const API_BASE = import.meta.env.VITE_API_URL || '';

function getAuthToken(): string | null {
  return localStorage.getItem('auth_token');
}

function debounce<T extends (...args: any[]) => void>(fn: T, ms: number): T {
  let timer: ReturnType<typeof setTimeout>;
  return ((...args: any[]) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  }) as T;
}

export function useSSE(handlers: SSEHandlers, safetyPollMs = 60000) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const debouncedSessionsChanged = useRef(debounce(() => {
    handlersRef.current.onSessionsChanged?.();
  }, 500));

  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;

    const es = new EventSource(`${API_BASE}/api/events?token=${token}`);

    es.addEventListener('sessions_changed', () => {
      debouncedSessionsChanged.current();
    });

    es.addEventListener('session_scanned', (e: MessageEvent) => {
      try {
        const { session_id } = JSON.parse(e.data);
        handlersRef.current.onSessionScanned?.(session_id);
      } catch {
        // ignore parse errors
      }
    });

    es.addEventListener('config_changed', () => {
      handlersRef.current.onConfigChanged?.();
    });

    es.addEventListener('rights_changed', () => {
      handlersRef.current.onRightsChanged?.();
    });

    es.onerror = () => {
      // EventSource auto-reconnects natively
    };

    // Safety polling fallback
    const safetyTimer = setInterval(() => {
      handlersRef.current.onSessionsChanged?.();
      handlersRef.current.onConfigChanged?.();
      handlersRef.current.onRightsChanged?.();
    }, safetyPollMs);

    return () => {
      es.close();
      clearInterval(safetyTimer);
    };
  }, [safetyPollMs]);
}
