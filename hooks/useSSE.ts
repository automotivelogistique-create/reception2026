import { useEffect, useRef, useCallback } from "react";
import { debounce } from "../utils/debounce";
import { getApiBase } from "../services/api";
import { sendTokenToSW } from "../utils/serviceWorker";

interface SSEHandlers {
  onSessionsChanged?: (sessionId?: string) => void;
  onSessionScanned?: (sessionId: string) => void;
  onConfigChanged?: () => void;
  onRightsChanged?: () => void;
}

// Token getter function to always get the latest token
const getLatestToken = () => {
  return localStorage.getItem("auth_token");
};

export function useSSE(handlers: SSEHandlers, token: string | null, safetyPollMs = 60000) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  // Stabilize apiBase to prevent spurious reconnections when server_ip hasn't changed
  const apiBaseRef = useRef(getApiBase());
  apiBaseRef.current = getApiBase();

  const debouncedSessionsChanged = useRef(debounce((sessionId?: string) => {
    handlersRef.current.onSessionsChanged?.(sessionId);
  }, 500));

  // Reconnection backoff state
  const attemptRef = useRef(0);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout>>();

  // Safety polling interval ref - persists across effect re-runs
  const safetyTimerRef = useRef<ReturnType<typeof setInterval>>();
  const safetyPollMsRef = useRef(safetyPollMs);
  safetyPollMsRef.current = safetyPollMs;

  // Current EventSource ref for manual reconnection
  const esRef = useRef<EventSource | null>(null);

  // Function to create EventSource connection
  const createEventSource = useCallback(() => {
    const currentToken = getLatestToken();
    if (!currentToken) return null;

    const apiBase = apiBaseRef.current;
    const es = new EventSource(`${apiBase}/api/events?token=${currentToken}`);
    esRef.current = es;

    es.addEventListener("sessions_changed", (e: MessageEvent) => {
      try {
        const { session_id } = JSON.parse(e.data);
        debouncedSessionsChanged.current(session_id);
      } catch {
        debouncedSessionsChanged.current();
      }
    });

    es.addEventListener("session_scanned", (e: MessageEvent) => {
      try {
        const { session_id } = JSON.parse(e.data);
        handlersRef.current.onSessionScanned?.(session_id);
      } catch {
        // ignore parse errors
      }
    });

    es.addEventListener("config_changed", () => {
      handlersRef.current.onConfigChanged?.();
    });

    es.addEventListener("rights_changed", () => {
      handlersRef.current.onRightsChanged?.();
    });

    // Reset backoff on successful connection
    es.addEventListener("connected", () => {
      attemptRef.current = 0;
    });

    es.onerror = () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      const delay = Math.min(1000 * Math.pow(2, attemptRef.current), 30000);
      attemptRef.current++;
      reconnectTimeoutRef.current = setTimeout(() => {
        // EventSource will auto-reconnect with current token
        const newEs = createEventSource();
        if (newEs) {
          // New connection created
        }
      }, delay);
    };

    return es;
  }, []);

  // SSE connection effect
  useEffect(() => {
    if (!token) return;

    const es = createEventSource();
    if (!es) return;

    return () => {
      es.close();
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      // NOTE: Do NOT clear safetyTimerRef here - it persists across effect re-runs
      // It will be cleared when the component truly unmounts (via a separate effect)
    };
  }, [token, safetyPollMs, createEventSource]);

  // Listen for auth:unauthorized event to reconnect with new token
  useEffect(() => {
    const handleUnauthorized = () => {
      // Token expired, trigger reconnection with new token
      if (esRef.current) {
        esRef.current.close();
      }
      // The token effect will re-run when token changes (after re-login)
      // or we can manually trigger reconnection here
      const newEs = createEventSource();
    };

    window.addEventListener("auth:unauthorized", handleUnauthorized);
    return () => {
      window.removeEventListener("auth:unauthorized", handleUnauthorized);
    };
  }, [createEventSource]);

  // Safety polling fallback - create only once per hook instance
  useEffect(() => {
    if (!safetyTimerRef.current) {
      safetyTimerRef.current = setInterval(() => {
        const currentMs = safetyPollMsRef.current;
        handlersRef.current.onSessionsChanged?.();
        handlersRef.current.onConfigChanged?.();
        handlersRef.current.onRightsChanged?.();
      }, safetyPollMs);
    }

    return () => {
      if (safetyTimerRef.current) {
        clearInterval(safetyTimerRef.current);
        safetyTimerRef.current = undefined;
      }
    };
  }, []);

// Update interval if safetyPollMs changes (rare)
  useEffect(() => {
    if (safetyTimerRef.current) {
      clearInterval(safetyTimerRef.current);
      safetyTimerRef.current = setInterval(() => {
        handlersRef.current.onSessionsChanged?.();
        handlersRef.current.onConfigChanged?.();
        handlersRef.current.onRightsChanged?.();
      }, safetyPollMs);
    }
  }, [safetyPollMs]);

  // Send token to service worker when it changes
  useEffect(() => {
    if (token) {
      sendTokenToSW(token);
    }
  }, [token]);
}
