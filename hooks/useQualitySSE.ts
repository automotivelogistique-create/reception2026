import { useEffect, useRef, useCallback } from "react";
import { getApiBase } from "../services/api";
import { sendTokenToSW } from "../utils/serviceWorker";

interface QualitySSEHandlers {
  onRightsChanged?: () => void;
  onConfigChanged?: () => void;
}

// Token getter function to always get the latest token
const getLatestToken = () => {
  return localStorage.getItem("auth_token");
};

export function useQualitySSE(handlers: QualitySSEHandlers, token: string | null): void {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  // Stabilize apiBase to prevent spurious reconnections when server_ip hasn't changed
  const apiBaseRef = useRef(getApiBase());
  apiBaseRef.current = getApiBase();

  // Reconnection backoff state
  const attemptRef = useRef(0);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout>>();

  // Current EventSource ref for manual reconnection
  const esRef = useRef<EventSource | null>(null);

  // Function to create EventSource connection
  const createEventSource = useCallback(() => {
    const currentToken = getLatestToken();
    if (!currentToken) return null;

    const apiBase = apiBaseRef.current;
    const es = new EventSource(`${apiBase}/api/events?token=${currentToken}`);
    esRef.current = es;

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
        createEventSource();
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
    };
  }, [token, createEventSource]);

  // Listen for auth:unauthorized event to reconnect with new token
  useEffect(() => {
    const handleUnauthorized = () => {
      // Token expired, trigger reconnection with new token
      if (esRef.current) {
        esRef.current.close();
      }
      const newEs = createEventSource();
    };

    window.addEventListener("auth:unauthorized", handleUnauthorized);
    return () => {
      window.removeEventListener("auth:unauthorized", handleUnauthorized);
    };
  }, [createEventSource]);

  // Send token to service worker when it changes
  useEffect(() => {
    if (token) {
      sendTokenToSW(token);
    }
  }, [token]);
}
