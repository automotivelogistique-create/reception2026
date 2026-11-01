import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";

// Mock EventSource
class MockEventSource {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSED = 2;

  url: string;
  readyState: number = MockEventSource.CONNECTING;
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;

  static instances: MockEventSource[] = [];
  private listeners: Map<string, ((e: MessageEvent) => void)[]> = new Map();

  constructor(url: string) {
    this.url = url;
    this.readyState = MockEventSource.OPEN;
    MockEventSource.instances.push(this);
    setTimeout(() => this.onopen?.({} as Event), 0);
  }

  addEventListener(type: string, listener: (e: MessageEvent) => void) {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, []);
    }
    this.listeners.get(type)!.push(listener);
  }

  removeEventListener(type: string, listener: (e: MessageEvent) => void) {
    const arr = this.listeners.get(type);
    if (arr) {
      this.listeners.set(
        type,
        arr.filter((l) => l !== listener)
      );
    }
  }

  close() {
    this.readyState = MockEventSource.CLOSED;
  }

  _emit(type: string, data: any) {
    const listeners = this.listeners.get(type);
    if (listeners) {
      const event = { data: JSON.stringify(data) } as MessageEvent;
      listeners.forEach((l) => l(event));
    }
  }

  _emitRaw(type: string, dataStr: string) {
    const listeners = this.listeners.get(type);
    if (listeners) {
      const event = { data: dataStr } as MessageEvent;
      listeners.forEach((l) => l(event));
    }
  }

  _emitError() {
    this.onerror?.({} as Event);
  }

  static get lastInstance(): MockEventSource | undefined {
    return MockEventSource.instances[MockEventSource.instances.length - 1];
  }

  static reset() {
    MockEventSource.instances = [];
  }
}

vi.mock("@/services/api", () => ({
  getApiBase: () => "",
  api: {
    auth: { login: vi.fn(), seed: vi.fn() },
    sessions: { list: vi.fn(), get: vi.fn(), create: vi.fn() },
    config: { get: vi.fn(), save: vi.fn(), getRights: vi.fn(), saveRights: vi.fn() },
  },
  setAuthToken: vi.fn(),
  clearAuthToken: vi.fn(),
  getAuthToken: vi.fn(),
}));

beforeEach(() => {
  MockEventSource.reset();
  (globalThis as any).EventSource = MockEventSource;
  Object.defineProperty(window, "localStorage", {
    value: {
      getItem: vi.fn((key: string) => {
        if (key === "auth_token") return "test-token";
        return null;
      }),
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn(),
    },
    writable: true,
  });
});

afterEach(() => {
  MockEventSource.reset();
});

describe("useSSE", () => {
  it("should create an EventSource with the correct URL when token is provided", () => {
    const { useSSE } = require("@/hooks/useSSE");

    const handlers = {
      onSessionsChanged: vi.fn(),
      onSessionScanned: vi.fn(),
      onConfigChanged: vi.fn(),
      onRightsChanged: vi.fn(),
    };

    renderHook(() => useSSE(handlers, "test-token"));

    expect(MockEventSource.instances.length).toBe(1);
    expect(MockEventSource.instances[0].url).toBe("/api/events?token=test-token");
  });

  it("should not create an EventSource when token is null", () => {
    const { useSSE } = require("@/hooks/useSSE");

    const handlers = { onConfigChanged: vi.fn() };

    renderHook(() => useSSE(handlers, null));

    expect(MockEventSource.instances.length).toBe(0);
  });

  it("should call onSessionsChanged with session_id when sessions_changed event is received", () => {
    vi.useFakeTimers();
    const { useSSE } = require("@/hooks/useSSE");

    const handlers = {
      onSessionsChanged: vi.fn(),
    };

    renderHook(() => useSSE(handlers, "test-token"));

    const es = MockEventSource.lastInstance!;

    act(() => {
      es._emit("sessions_changed", { session_id: "abc-123" });
    });

    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(handlers.onSessionsChanged).toHaveBeenCalledWith("abc-123");
    vi.useRealTimers();
  });

  it("should call onSessionsChanged without session_id when parsing fails", () => {
    vi.useFakeTimers();
    const { useSSE } = require("@/hooks/useSSE");

    const handlers = {
      onSessionsChanged: vi.fn(),
    };

    renderHook(() => useSSE(handlers, "test-token"));

    const es = MockEventSource.lastInstance!;

    act(() => {
      es._emitRaw("sessions_changed", "invalid-json");
    });

    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(handlers.onSessionsChanged).toHaveBeenCalledWith(undefined);
    vi.useRealTimers();
  });

  it("should call onSessionScanned when session_scanned event is received", () => {
    const { useSSE } = require("@/hooks/useSSE");

    const handlers = {
      onSessionScanned: vi.fn(),
    };

    renderHook(() => useSSE(handlers, "test-token"));

    const es = MockEventSource.lastInstance!;

    act(() => {
      es._emit("session_scanned", { session_id: "scan-456" });
    });

    expect(handlers.onSessionScanned).toHaveBeenCalledWith("scan-456");
  });

  it("should call onConfigChanged when config_changed event is received", () => {
    const { useSSE } = require("@/hooks/useSSE");

    const handlers = {
      onConfigChanged: vi.fn(),
    };

    renderHook(() => useSSE(handlers, "test-token"));

    const es = MockEventSource.lastInstance!;

    act(() => {
      es._emit("config_changed", null);
    });

    expect(handlers.onConfigChanged).toHaveBeenCalledTimes(1);
  });

  it("should call onRightsChanged when rights_changed event is received", () => {
    const { useSSE } = require("@/hooks/useSSE");

    const handlers = {
      onRightsChanged: vi.fn(),
    };

    renderHook(() => useSSE(handlers, "test-token"));

    const es = MockEventSource.lastInstance!;

    act(() => {
      es._emit("rights_changed", null);
    });

    expect(handlers.onRightsChanged).toHaveBeenCalledTimes(1);
  });

  it("should start safety polling at the specified interval", () => {
    vi.useFakeTimers();
    const { useSSE } = require("@/hooks/useSSE");

    const handlers = {
      onSessionsChanged: vi.fn(),
      onConfigChanged: vi.fn(),
      onRightsChanged: vi.fn(),
    };

    renderHook(() => useSSE(handlers, "test-token", 15000));

    act(() => {
      vi.advanceTimersByTime(15000);
    });

    expect(handlers.onSessionsChanged).toHaveBeenCalledWith(undefined);
    expect(handlers.onConfigChanged).toHaveBeenCalledTimes(1);
    expect(handlers.onRightsChanged).toHaveBeenCalledTimes(1);

    vi.useRealTimers();
  });

  it("should close EventSource and clear interval on unmount", () => {
    const { useSSE } = require("@/hooks/useSSE");

    const handlers = { onConfigChanged: vi.fn() };

    const { unmount } = renderHook(() => useSSE(handlers, "test-token"));

    const es = MockEventSource.lastInstance!;
    expect(es.readyState).toBe(MockEventSource.OPEN);

    unmount();

    expect(es.readyState).toBe(MockEventSource.CLOSED);
  });

  it("should recreate EventSource when safetyPollMs changes but token stays same", () => {
    const { useSSE } = require("@/hooks/useSSE");

    const handlers = { onConfigChanged: vi.fn() };

    const { rerender } = renderHook(
      ({ pollMs }) => useSSE(handlers, "test-token", pollMs),
      { initialProps: { pollMs: 15000 } }
    );

    expect(MockEventSource.instances.length).toBe(1);

    rerender({ pollMs: 30000 });

    expect(MockEventSource.instances.length).toBe(2);
  });

  it("should recreate EventSource when token changes", () => {
    const { useSSE } = require("@/hooks/useSSE");

    const handlers = { onConfigChanged: vi.fn() };

    const { rerender } = renderHook(
      ({ token }) => useSSE(handlers, token),
      { initialProps: { token: "token-1" } }
    );

    expect(MockEventSource.instances.length).toBe(1);
    expect(MockEventSource.instances[0].url).toBe("/api/events?token=token-1");

    rerender({ token: "token-2" });

    expect(MockEventSource.instances.length).toBe(2);
    expect(MockEventSource.instances[1].url).toBe("/api/events?token=token-2");
    expect(MockEventSource.instances[0].readyState).toBe(MockEventSource.CLOSED);
  });

  it("should debounce sessions_changed events (500ms window)", () => {
    vi.useFakeTimers();
    const { useSSE } = require("@/hooks/useSSE");

    const handlers = {
      onSessionsChanged: vi.fn(),
    };

    renderHook(() => useSSE(handlers, "test-token"));

    const es = MockEventSource.lastInstance!;

    act(() => {
      es._emit("sessions_changed", { session_id: "first" });
    });

    act(() => {
      vi.advanceTimersByTime(200);
    });

    act(() => {
      es._emit("sessions_changed", { session_id: "second" });
    });

    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(handlers.onSessionsChanged).toHaveBeenCalledTimes(1);
    expect(handlers.onSessionsChanged).toHaveBeenCalledWith("second");

    vi.useRealTimers();
  });
});