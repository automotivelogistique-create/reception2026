import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { renderHook, act } from "@testing-library/react";

/**
 * Tests for usePreparationSync hook logic.
 *
 * Due to jsdom + vitest setup incompatibility (pre-existing), this suite
 * focuses on importing and exercising the pure/dependency-injected parts
 * of the module via `require`, avoiding React rendering for the full hook.
 */

describe("usePreparationSync — direct unit tests", () => {
  // Import utils directly (no React dependency)
  const syncMerge = require("../../utils/syncMerge");
  const circuitBreaker = require("../../utils/circuitBreaker");
  const { SYNC_CONFIG } = require("../../config/sync");
  const { shouldPreserveLocal, mergeOrders, deepEqualsIgnoredMaterials } = syncMerge;
  const { CircuitBreaker } = circuitBreaker;

  let cb: InstanceType<typeof CircuitBreaker>;
  let onStateChange: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    onStateChange = vi.fn();
    cb = new CircuitBreaker(SYNC_CONFIG.CIRCUIT_BREAKER_THRESHOLD, SYNC_CONFIG.CIRCUIT_BREAKER_RESET_MS);
    cb.onStateChange = onStateChange;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ----------------------------------------------------------------
  // Merge helpers (exercise through the hook's internal usage patterns)
  // ----------------------------------------------------------------
  it("mergeOrders preserves local active timer during SSE orders event", () => {
    const user = { id: "u1", role: "warehouse" as any };
    const prev: any[] = [
      { id: "ord-1", assignedToUserId: "u1", timer: { seconds: 120, status: "running" }, materials: [] },
    ];
    const backend: any[] = [
      { id: "ord-1", assignedToUserId: "u1", timer: { seconds: 60, status: "paused" }, materials: [] },
    ];
    const result = mergeOrders(backend, prev, user, {});
    expect(result[0].timer.status).toBe("running");
  });

  it("deepEqualsIgnoredMaterials returns true when identical", () => {
    const a = [{ code: "M1", designation: "A" }, { code: "M2", designation: "B" }];
    const b = [{ code: "M1", designation: "A" }, { code: "M2", designation: "B" }];
    expect(deepEqualsIgnoredMaterials(a, b)).toBe(true);
  });

  it("deepEqualsIgnoredMaterials returns false when one element differs", () => {
    const a = [{ code: "M1", designation: "A" }];
    const b = [{ code: "M1", designation: "Z" }];
    expect(deepEqualsIgnoredMaterials(a, b)).toBe(false);
  });

  // ----------------------------------------------------------------
  // Circuit Breaker behavior (as used by the hook)
  // ----------------------------------------------------------------
  it("trips after threshold consecutive failures", async () => {
    const failingFn = vi.fn().mockRejectedValue(new Error("fail"));
    for (let i = 0; i < SYNC_CONFIG.CIRCUIT_BREAKER_THRESHOLD; i++) {
      try { await cb.execute(failingFn); } catch { /* expected */ }
    }
    expect(cb.isOpen).toBe(true);
    expect(onStateChange).toHaveBeenCalledWith("open");
  });

  it("throws without calling function when open", async () => {
    for (let i = 0; i < SYNC_CONFIG.CIRCUIT_BREAKER_THRESHOLD; i++) {
      try { await cb.execute(() => Promise.reject(new Error("e"))); } catch { /* expected */ }
    }
    const safeFn = vi.fn();
    await expect(cb.execute(safeFn)).rejects.toThrow("[SYNC] Circuit breaker OPEN");
    expect(safeFn).not.toHaveBeenCalled();
  });

  it("transitions to half_open after resetMs and recovers on success", async () => {
    for (let i = 0; i < SYNC_CONFIG.CIRCUIT_BREAKER_THRESHOLD; i++) {
      try { await cb.execute(() => Promise.reject(new Error("e"))); } catch { /* expected */ }
    }
    expect(cb.currentState).toBe("open");

    await new Promise<void>((r) => setTimeout(r, SYNC_CONFIG.CIRCUIT_BREAKER_RESET_MS + 50));

    const succeedingFn = vi.fn().mockResolvedValue(42);
    const result = await cb.execute(succeedingFn);
    expect(result).toBe(42);
    expect(cb.currentState).toBe("closed");
  });

  // ----------------------------------------------------------------
  // SYNC_CONFIG sanity checks
  // ----------------------------------------------------------------
  it("has sensible fallback poll interval (30s)", () => {
    expect(SYNC_CONFIG.FALLBACK_POLL_INTERVAL_MS).toBe(30_000);
  });

  it("has SSE error debounce set to 15s", () => {
    expect(SYNC_CONFIG.SSE_ERROR_DEBOUNCE_MS).toBe(15_000);
  });

  it("heartbeat timeout is 60s", () => {
    expect(SYNC_CONFIG.HEARTBEAT_TIMEOUT_MS).toBe(60_000);
  });
});
