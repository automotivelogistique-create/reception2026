import { describe, it, expect, vi, beforeEach } from "vitest";
import { CircuitBreaker } from "../../utils/circuitBreaker";

type CBState = 'closed' | 'open' | 'half_open';

describe("CircuitBreaker", () => {
  let cb: CircuitBreaker;
  let onStateChange = vi.fn<(state: CBState) => void>();

  beforeEach(() => {
    onStateChange.mockClear();
    cb = new CircuitBreaker(3, 100); // threshold=3, resetMs=100ms
    cb.onStateChange = onStateChange;
  });

  it("starts in closed state", () => {
    expect(cb.currentState).toBe("closed");
    expect(cb.isOpen).toBe(false);
  });

  it("calls onStateChange when transitioning to open", async () => {
    const trippingFn = () => Promise.reject(new Error("fail"));

    await cb.execute(trippingFn); // failure 1
    await cb.execute(trippingFn); // failure 2
    await expect(cb.execute(trippingFn)).rejects.toThrow("fail"); // failure 3 → opens

    expect(cb.currentState).toBe("open");
    expect(cb.isOpen).toBe(true);
    expect(onStateChange).toHaveBeenCalledWith("open");
  });

  it("throws immediately when circuit is open (before resetMs)", async () => {
    const fn = vi.fn<() => Promise<number>>();

    // Trip the breaker with 3 failures
    for (let i = 0; i < 3; i++) {
      try { await cb.execute(() => Promise.reject(new Error("err"))); } catch { /* expected */ }
    }
    expect(cb.currentState).toBe("open");

    // Execute while still open — should throw without calling fn
    await expect(cb.execute(fn)).rejects.toThrow("[SYNC] Circuit breaker OPEN");
    expect(fn).not.toHaveBeenCalled();
  });

  it("transitions to half_open after resetMs expires, then closes on success", async () => {
    // Trip the breaker
    for (let i = 0; i < 3; i++) {
      try { await cb.execute(() => Promise.reject(new Error("err"))); } catch { /* expected */ }
    }
    expect(cb.currentState).toBe("open");

    // Wait for resetMs
    await new Promise<void>((r) => setTimeout(r, 110));

    const succeedingFn = vi.fn<() => Promise<number>>().mockResolvedValue(42);
    const result = await cb.execute(succeedingFn);

    expect(result).toBe(42);
    // After success in half_open, state goes back to closed
    expect(cb.currentState).toBe("closed");
    expect(succeedingFn).toHaveBeenCalledOnce();
  });

  it("re-opens if half_open execution fails", async () => {
    // Trip the breaker
    for (let i = 0; i < 3; i++) {
      try { await cb.execute(() => Promise.reject(new Error("err"))); } catch { /* expected */ }
    }
    expect(cb.currentState).toBe("open");

    await new Promise<void>((r) => setTimeout(r, 110));

    const failingFn = () => Promise.reject(new Error("still failing"));
    await expect(cb.execute(failingFn)).rejects.toThrow("still failing");

    // Failed during half_open → back to open
    expect(cb.currentState).toBe("open");
  });

  it("resets and transitions to closed on first successful call (no prior failures)", () => {
    const fn = vi.fn<() => Promise<number>>().mockResolvedValue(42);
    cb.execute(fn); // sync resolve
    expect(onStateChange).not.toHaveBeenCalled(); // already closed
  });

  it("reset() returns to closed state immediately", () => {
    for (let i = 0; i < 3; i++) {
      try { cb.execute(() => Promise.reject(new Error("err"))); } catch { /* expected */ }
    }
    expect(cb.currentState).toBe("open");

    cb.reset();
    expect(cb.currentState).toBe("closed");
    expect(onStateChange).toHaveBeenLastCalledWith("closed");
  });
});
