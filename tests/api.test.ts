import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const localStorageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: vi.fn((key: string) => store[key] || null),
    setItem: vi.fn((key: string, value: string) => {
      store[key] = value;
    }),
    removeItem: vi.fn((key: string) => {
      delete store[key];
    }),
    clear: vi.fn(() => {
      store = {};
    }),
  };
})();

Object.defineProperty(window, "localStorage", {
  value: localStorageMock,
  writable: true,
});

const originalReload = window.location.reload;
const reloadMock = vi.fn();
Object.defineProperty(window, "location", {
  value: {
    ...originalReload,
    reload: reloadMock,
  },
  writable: true,
});

Object.defineProperty(import.meta, "env", {
  value: {
    VITE_API_URL: "",
    VITE_PREP_API_URL: "",
  },
  writable: true,
});

Object.defineProperty(globalThis, "__PROD_API_URL__", {
  value: undefined,
  writable: true,
});

describe("api.ts", () => {
  const { api, getApiBase } = require("@/services/api");

  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    (globalThis as any).fetch = fetchMock;
    localStorageMock.clear();
    reloadMock.mockClear();
    localStorageMock.getItem.mockClear();
    localStorageMock.setItem.mockClear();
    localStorageMock.removeItem.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("getApiBase", () => {
    it("should use server_ip from localStorage when set", () => {
      localStorageMock.getItem.mockImplementation((key: string) => {
        if (key === "server_ip") return "192.168.1.100";
        if (key === "server_port") return "9090";
        return null;
      });

      const result = getApiBase();
      expect(result).toBe("http://192.168.1.100:9090");
    });

    it("should default port to 8080 when server_port is not set", () => {
      localStorageMock.getItem.mockImplementation((key: string) => {
        if (key === "server_ip") return "192.168.1.100";
        return null;
      });

      const result = getApiBase();
      expect(result).toBe("http://192.168.1.100:8080");
    });
  });

  describe("request - successful calls", () => {
    it("should return parsed JSON on 200 OK", async () => {
      fetchMock.mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: () => Promise.resolve({ token: "abc", user: { id: "1", username: "admin", role: "admin" } }),
      });

      const result = await api.auth.login("admin", "password");

      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/api/auth/login"),
        expect.objectContaining({ method: "POST" })
      );
      expect(result.token).toBe("abc");
      expect(result.user.username).toBe("admin");
    });

    it("should return undefined on 204 No Content", async () => {
      fetchMock.mockResolvedValueOnce({
        status: 204,
        ok: true,
        json: () => Promise.resolve(undefined),
      });

      const result = await api.sessions.delete("session-id");
      expect(result).toBeUndefined();
    });

    it("should include Authorization header when token exists", async () => {
      localStorageMock.getItem.mockImplementation((key: string) => {
        if (key === "auth_token") return "test-jwt-token";
        return null;
      });

      fetchMock.mockResolvedValueOnce({
        status: 200,
        ok: true,
        json: () => Promise.resolve([]),
      });

      await api.sessions.list();

      const callArgs = fetchMock.mock.calls[0];
      const headers = callArgs[1].headers;
      expect(headers.Authorization).toBe("Bearer test-jwt-token");
    });

    it("should include Content-Type header on POST requests", async () => {
      fetchMock.mockResolvedValueOnce({
        status: 201,
        ok: true,
        json: () => Promise.resolve({ id: "new-session" }),
      });

      await api.sessions.create({
        type: "RECEPTION",
        reference: "BR-0001",
        third_party_name: "Test Supplier",
        invoice_items: [],
      });

      const callArgs = fetchMock.mock.calls[0];
      const headers = callArgs[1].headers;
      expect(headers["Content-Type"]).toBe("application/json");
      expect(callArgs[1].body).toContain("BR-0001");
    });
  });

  describe("request - 401 interception", () => {
    it("should clear localStorage and reload on 401 (non-login endpoint)", async () => {
      fetchMock.mockResolvedValueOnce({
        status: 401,
        ok: false,
        json: () => Promise.resolve({ detail: "Invalid token" }),
      });

      await expect(api.sessions.list()).rejects.toThrow("Session expirée");

      expect(localStorageMock.removeItem).toHaveBeenCalledWith("auth_token");
      expect(localStorageMock.removeItem).toHaveBeenCalledWith("auth_user");
      expect(reloadMock).toHaveBeenCalledTimes(1);
    });

    it("should NOT trigger 401 logic on /api/auth/login endpoint", async () => {
      fetchMock.mockResolvedValueOnce({
        status: 401,
        ok: false,
        json: () => Promise.resolve({ detail: "Invalid credentials" }),
      });

      await expect(api.auth.login("bad", "creds")).rejects.toThrow();

      expect(localStorageMock.removeItem).not.toHaveBeenCalled();
      expect(reloadMock).not.toHaveBeenCalled();
    });
  });

  describe("request - retry logic", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    it("should retry on TypeError (network error) and succeed", async () => {
      fetchMock
        .mockRejectedValueOnce(new TypeError("Failed to fetch"))
        .mockResolvedValueOnce({
          status: 200,
          ok: true,
          json: () => Promise.resolve({ data: "recovered" }),
        });

      const promise = api.sessions.list();

      await act(async () => {
        vi.advanceTimersByTime(1000);
        return promise;
      });

      const result = await promise;
      expect(result.data).toBe("recovered");
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("should retry on HTTP 503", async () => {
      fetchMock
        .mockResolvedValueOnce({
          status: 503,
          ok: false,
          json: () => Promise.resolve({ detail: "Service Unavailable" }),
        })
        .mockResolvedValueOnce({
          status: 200,
          ok: true,
          json: () => Promise.resolve([]),
        });

      await act(async () => {
        vi.advanceTimersByTime(1000);
      });

      const result = await api.sessions.list();
      expect(result).toEqual([]);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("should retry on HTTP 429 (rate limited)", async () => {
      fetchMock
        .mockResolvedValueOnce({
          status: 429,
          ok: false,
          json: () => Promise.resolve({ detail: "Too Many Requests" }),
        })
        .mockResolvedValueOnce({
          status: 200,
          ok: true,
          json: () => Promise.resolve([]),
        });

      await act(async () => {
        vi.advanceTimersByTime(1000);
      });

      await api.sessions.list();
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("should NOT retry on HTTP 400 (bad request)", async () => {
      fetchMock.mockResolvedValueOnce({
        status: 400,
        ok: false,
        json: () => Promise.resolve({ detail: "Bad Request" }),
      });

      await expect(api.sessions.list()).rejects.toThrow("Bad Request");
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("should NOT retry on HTTP 404 (not found)", async () => {
      fetchMock.mockResolvedValueOnce({
        status: 404,
        ok: false,
        json: () => Promise.resolve({ detail: "Not found" }),
      });

      await expect(api.sessions.list()).rejects.toThrow();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("should NOT retry on HTTP 403 Forbidden", async () => {
      fetchMock.mockResolvedValueOnce({
        status: 403,
        ok: false,
        json: () => Promise.resolve({ detail: "Forbidden" }),
      });

      await expect(api.sessions.list()).rejects.toThrow();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("should NOT retry on HTTP 409 Conflict", async () => {
      fetchMock.mockResolvedValueOnce({
        status: 409,
        ok: false,
        json: () => Promise.resolve({ detail: "Conflict" }),
      });

      await expect(api.sessions.list()).rejects.toThrow();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});

async function act(callback: () => Promise<void> | void) {
  await callback();
  await new Promise((resolve) => setTimeout(resolve, 0));
}