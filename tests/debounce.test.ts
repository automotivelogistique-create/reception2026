import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { debounce } from "../utils/debounce";

describe("debounce", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("should delay execution by the specified milliseconds", () => {
    const fn = vi.fn();
    const debounced = debounce(fn, 500);

    debounced();

    // Not called immediately
    expect(fn).not.toHaveBeenCalled();

    // Called after delay
    vi.advanceTimersByTime(500);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("should reset the timer on subsequent calls within the delay window", () => {
    const fn = vi.fn();
    const debounced = debounce(fn, 300);

    debounced("first");
    vi.advanceTimersByTime(200);
    expect(fn).not.toHaveBeenCalled();

    debounced("second");
    vi.advanceTimersByTime(100);
    expect(fn).not.toHaveBeenCalled();

    vi.advanceTimersByTime(200);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith("second");
  });

  it("should preserve the latest arguments passed", () => {
    const fn = vi.fn();
    const debounced = debounce(fn, 100);

    debounced("a", 1);
    debounced("b", 2);
    debounced("c", 3);

    vi.advanceTimersByTime(100);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith("c", 3);
  });

  it("should allow calling the debounced function multiple times after the delay", () => {
    const fn = vi.fn();
    const debounced = debounce(fn, 100);

    debounced("first");
    vi.advanceTimersByTime(100);
    expect(fn).toHaveBeenCalledTimes(1);

    debounced("second");
    vi.advanceTimersByTime(100);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(fn).toHaveBeenLastCalledWith("second");
  });

  it("should handle functions with no arguments", () => {
    const fn = vi.fn();
    const debounced = debounce(fn, 50);

    debounced();
    vi.advanceTimersByTime(50);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith();
  });

  it("should work with different delay values", () => {
    const fn = vi.fn();
    const debounced = debounce(fn, 10);

    debounced();
    vi.advanceTimersByTime(5);
    expect(fn).not.toHaveBeenCalled();

    vi.advanceTimersByTime(5);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});