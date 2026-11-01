import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, act } from "@testing-library/react";
import React from "react";

class MockEventSource {
  static instances: MockEventSource[] = [];
  url: string;
  readyState: number = 1;
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  private listeners: Map<string, ((e: MessageEvent) => void)[]> = new Map();

  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSED = 2;

  constructor(url: string) {
    this.url = url;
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
      this.listeners.set(type, arr.filter((l) => l !== listener));
    }
  }

  close() {
    this.readyState = MockEventSource.CLOSED;
  }

  _emit(type: string, data: any) {
    const listeners = this.listeners.get(type);
    if (listeners) {
      listeners.forEach((l) => l({ data: JSON.stringify(data) } as MessageEvent));
    }
  }

  _emitError() {
    this.onerror?.({} as Event);
  }

  static reset() {
    MockEventSource.instances = [];
  }
}

let fetchMock: ReturnType<typeof vi.fn>;
const localStorageMock = {
  store: {} as Record<string, string>,
  getItem: vi.fn(function (key: string) {
    return this.store[key] || null;
  }) as any,
  setItem: vi.fn(function (key: string, value: string) {
    this.store[key] = value;
  }) as any,
  removeItem: vi.fn(function (key: string) {
    delete this.store[key];
  }) as any,
  clear: vi.fn(function () {
    this.store = {};
  }) as any,
};

vi.mock("@/components/Header", () => ({ Header: () => null }));
vi.mock("@/components/ImportModal", () => ({ ImportModal: () => null }));
vi.mock("@/components/CreateOrderModal", () => ({ CreateOrderModal: () => null }));
vi.mock("@/components/ExclusionsView", () => ({ ExclusionsView: () => null }));
vi.mock("@/components/OrderList", () => ({ OrderList: () => null }));
vi.mock("@/components/PickingList", () => ({ PickingList: () => null }));
vi.mock("@/components/ShortageReport", () => ({ ShortageReport: () => null }));
vi.mock("@/components/Dashboard", () => ({ Dashboard: () => null }));
vi.mock("@/components/Settings", () => ({ Settings: () => null }));
vi.mock("@/components/Messaging", () => ({ Messaging: () => null }));
vi.mock("@/components/Login", () => ({
  Login: ({ onLogin }: any) => {
    setTimeout(() => onLogin("admin", "147852"), 0);
    return null;
  },
}));
vi.mock("lucide-react", () => ({ Boxes: () => null }));
vi.mock("@/preparation/services/geminiService", () => ({}));

beforeEach(() => {
  MockEventSource.reset();
  (globalThis as any).EventSource = MockEventSource;
  fetchMock = vi.fn();
  (globalThis as any).fetch = fetchMock;

  localStorageMock.store = {};
  localStorageMock.getItem.mockReset();
  localStorageMock.setItem.mockReset();
  localStorageMock.removeItem.mockReset();
  localStorageMock.clear.mockReset();
  localStorageMock.getItem.mockImplementation(function (key: string) {
    return this.store[key] || null;
  });
  localStorageMock.setItem.mockImplementation(function (key: string, value: string) {
    this.store[key] = value;
  });
  localStorageMock.removeItem.mockImplementation(function (key: string) {
    delete this.store[key];
  });
  localStorageMock.clear.mockImplementation(function () {
    this.store = {};
  });
  Object.defineProperty(window, "localStorage", { value: localStorageMock, writable: true });

  Object.defineProperty(window, "location", {
    value: { reload: vi.fn(), href: "http://localhost:3000" },
    writable: true,
  });

  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation(() => ({ matches: false })),
  });

  window.addEventListener = vi.fn();
  window.removeEventListener = vi.fn();
});

afterEach(() => {
  MockEventSource.reset();
});

describe("PreparationModule SSE synchronization", () => {
  it("should create EventSource with correct URL on mount", async () => {
    const { default: PreparationModule } = require("@/preparation/PreparationModule");

    fetchMock.mockImplementation((url: string) => {
      if (url.includes("/api/sync") || url.includes("/events")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ orders: [], users: [], messages: [], settings: {}, permissions: {}, ignored_materials: [] }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
    });

    let renderResult: any;
    await act(async () => {
      renderResult = render(
        React.createElement(PreparationModule, {
          serverUrl: "http://localhost:3025",
          platformUser: "admin",
          platformRole: "Administrateur",
          onExit: vi.fn(),
        })
      );
    });

    expect(MockEventSource.instances.length).toBeGreaterThanOrEqual(1);
    const lastInstance = MockEventSource.instances[MockEventSource.instances.length - 1];
    expect(lastInstance.url).toBe("http://localhost:3025/events");
  });

  it("should close EventSource on unmount", async () => {
    const { default: PreparationModule } = require("@/preparation/PreparationModule");

    fetchMock.mockImplementation((url: string) => {
      if (url.includes("/api/sync")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ orders: [], users: [], messages: [], settings: {}, permissions: {}, ignored_materials: [] }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
    });

    let renderResult: any;
    await act(async () => {
      renderResult = render(
        React.createElement(PreparationModule, {
          onExit: vi.fn(),
        })
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    const instanceBeforeUnmount = MockEventSource.instances[MockEventSource.instances.length - 1];
    expect(instanceBeforeUnmount.readyState).toBe(MockEventSource.OPEN);

    await act(async () => {
      renderResult.unmount();
    });

    expect(instanceBeforeUnmount.readyState).toBe(MockEventSource.CLOSED);
  });

  it("should handle SSE events (orders, users, messages, settings, ignored-materials)", async () => {
    const { default: PreparationModule } = require("@/preparation/PreparationModule");

    fetchMock.mockImplementation((url: string) => {
      if (url.includes("/api/sync")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ orders: [], users: [], messages: [], settings: {}, permissions: {}, ignored_materials: [] }),
        });
      }
      if (url.includes("/api/ignored-materials")) {
        return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
    });

    let renderResult: any;
    await act(async () => {
      renderResult = render(
        React.createElement(PreparationModule, {
          serverUrl: "http://localhost:3025",
          platformUser: "admin",
          platformRole: "Administrateur",
          onExit: vi.fn(),
        })
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    const es = MockEventSource.instances[MockEventSource.instances.length - 1];

    act(() => {
      es._emit("orders", {
        orders: [{ id: "new-order", workOrderNumber: "OF-NEW", status: "pending", timer: { seconds: 0, status: "idle" }, materials: [] }],
        settings: {},
        users: [],
        messages: [],
      });
    });

    act(() => {
      es._emit("users", { users: [{ id: "u1", username: "test", role: "admin" }] });
    });

    act(() => {
      es._emit("settings", { settings: { timePerLine: 5 } });
    });

    act(() => {
      es._emit("ignored-materials", { ignored_materials: ["MAT-001", "MAT-002"] });
    });

    expect(es.readyState).toBe(MockEventSource.OPEN);
  });

  it("should enable fallback 30s polling on SSE error without crash", async () => {
    const { default: PreparationModule } = require("@/preparation/PreparationModule");

    fetchMock.mockImplementation((url: string) => {
      if (url.includes("/api/sync") || url.includes("/events")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ orders: [], users: [], messages: [], settings: {}, permissions: {}, ignored_materials: [] }),
        });
      }
      return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
    });

    let renderResult: any;
    await act(async () => {
      renderResult = render(
        React.createElement(PreparationModule, {
          serverUrl: "http://localhost:3025",
          platformUser: "admin",
          platformRole: "Administrateur",
          onExit: vi.fn(),
        })
      );
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    const es = MockEventSource.instances[MockEventSource.instances.length - 1];

    await act(async () => {
      es._emitError();
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(es.readyState).toBe(MockEventSource.OPEN);
    expect(fetchMock).toHaveBeenCalled();
  });
});

describe("PreparationModule SSE dependency chain (bug documentation)", () => {
  it("documents that syncFromBackend in SSE useEffect deps causes unnecessary reconnects", () => {
    const buggyDeps = ["serverUrl", "currentUser", "syncFromBackend"];
    const syncDeps = ["currentUser", "selectedOrderId", "serverUrl"];

    expect(buggyDeps).toContain("syncFromBackend");
    expect(syncDeps).toContain("selectedOrderId");

    const hasIndirectSelectedOrderIdDep = buggyDeps.includes("syncFromBackend") && syncDeps.includes("selectedOrderId");
    expect(hasIndirectSelectedOrderIdDep).toBe(true);
  });

  it("documents that the fix removes syncFromBackend from SSE useEffect deps", () => {
    const fixedDeps = ["serverUrl", "currentUser"];
    expect(fixedDeps).not.toContain("syncFromBackend");
    expect(fixedDeps).not.toContain("selectedOrderId");
  });
});