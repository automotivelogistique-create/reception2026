import { useEffect, useRef } from 'react';
import { debounce } from '../utils/debounce';
import { getApiBase } from '../services/api';

interface SSEHandlers {
  onSessionsChanged?: (sessionId?: string) => void;
  onSessionScanned?: (sessionId: string) => void;
  onConfigChanged?: () => void;
  onRightsChanged?: () => void;
}

export function useSSE(handlers: SSEHandlers, token: string | null, safetyPollMs = 60000) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const debouncedSessionsChanged = useRef(debounce((sessionId?: string) => {
    handlersRef.current.onSessionsChanged?.(sessionId);
  }, 500));

  useEffect(() => {
    if (!token) return;

    // Calculer l'URL dynamiquement à chaque connexion (rafraîchi quand server_ip change)
    const apiBase = getApiBase();
    const es = new EventSource(`${apiBase}/api/events?token=${token}`);

    es.addEventListener('sessions_changed', (e: MessageEvent) => {
      try {
        const { session_id } = JSON.parse(e.data);
        debouncedSessionsChanged.current(session_id);
      } catch {
        debouncedSessionsChanged.current();
      }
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
  }, [token, safetyPollMs]);
}