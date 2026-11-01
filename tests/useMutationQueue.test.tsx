import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";

vi.mock("@/components/Toast", () => ({
  useToast: () => ({
    toast: vi.fn(),
  }),
  ToastProvider: ({ children }: { children: React.ReactNode }) => children,
}));

describe("useMutationQueue", () => {
  const { useMutationQueue } = require("@/hooks/useMutationQueue");

  it("should execute a task immediately when enqueued", async () => {
    const execute = vi.fn().mockResolvedValue(undefined);
    const rollback = vi.fn();

    const { result } = renderHook(() => useMutationQueue());

    await act(async () => {
      result.current.enqueue({
        id: "task-1",
        execute,
        snapshot: { value: 0 },
        rollback,
      });
    });

    expect(execute).toHaveBeenCalledTimes(1);
    expect(rollback).not.toHaveBeenCalled();
  });

  it("should process tasks in FIFO order", async () => {
    const order: string[] = [];
    const createTask = (id: string) => ({
      id,
      execute: vi.fn().mockImplementation(async () => {
        order.push(id);
      }),
      snapshot: null,
      rollback: vi.fn(),
    });

    const { result } = renderHook(() => useMutationQueue());

    const task1 = createTask("task-1");
    const task2 = createTask("task-2");
    const task3 = createTask("task-3");

    await act(async () => {
      result.current.enqueue(task1);
      result.current.enqueue(task2);
      result.current.enqueue(task3);
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 100));
    });

    expect(order).toEqual(["task-1", "task-2", "task-3"]);
    expect(task1.execute).toHaveBeenCalledTimes(1);
    expect(task2.execute).toHaveBeenCalledTimes(1);
    expect(task3.execute).toHaveBeenCalledTimes(1);
  });

  it("should call onSuccess callback on successful execution", async () => {
    const onSuccess = vi.fn();
    const execute = vi.fn().mockResolvedValue("success");

    const { result } = renderHook(() => useMutationQueue());

    await act(async () => {
      result.current.enqueue({
        id: "task-1",
        execute,
        snapshot: null,
        rollback: vi.fn(),
        onSuccess,
      });
    });

    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it("should retry once on failure (2 attempts total) before rollback", async () => {
    vi.useFakeTimers();

    const execute = vi
      .fn()
      .mockRejectedValueOnce(new Error("Network error"))
      .mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValueOnce("recovered");

    const rollback = vi.fn();

    const { result } = renderHook(() => useMutationQueue());

    await act(async () => {
      await result.current.enqueue({
        id: "task-retry",
        execute,
        snapshot: { value: 1 },
        rollback,
      });
    });

    await act(async () => {
      vi.advanceTimersByTime(1100);
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(execute).toHaveBeenCalledTimes(2);
    expect(rollback).not.toHaveBeenCalled();

    vi.useRealTimers();
  });

  it("should rollback when all retries fail (non-auth error)", async () => {
    vi.useFakeTimers();

    const execute = vi.fn().mockRejectedValue(new Error("Server error: HTTP 500"));
    const rollback = vi.fn();
    const snapshot = { value: 42 };

    const { result } = renderHook(() => useMutationQueue());

    await act(async () => {
      await result.current.enqueue({
        id: "task-fail",
        execute,
        snapshot,
        rollback,
      });
    });

    act(() => {
      vi.advanceTimersByTime(1000);
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(execute).toHaveBeenCalledTimes(2);
    expect(rollback).toHaveBeenCalledWith(snapshot);

    vi.useRealTimers();
  });

  it("should NOT retry on auth errors and rollback immediately", async () => {
    vi.useFakeTimers();

    const execute = vi.fn().mockRejectedValue(
      new Error("Token invalide ou expiré")
    );
    const rollback = vi.fn();
    const snapshot = { value: 10 };

    const { result } = renderHook(() => useMutationQueue());

    await act(async () => {
      await result.current.enqueue({
        id: "task-auth-fail",
        execute,
        snapshot,
        rollback,
      });
    });

    expect(execute).toHaveBeenCalledTimes(1);
    expect(rollback).toHaveBeenCalledWith(snapshot);

    vi.useRealTimers();
  });

  it("should detect various auth error patterns", async () => {
    vi.useFakeTimers();

    const authErrorMessages = [
      "Token invalide",
      "administrateur requis",
      "Session expirée",
      "Token expiré",
      "invalide",
    ];

    for (const msg of authErrorMessages) {
      const execute = vi.fn().mockRejectedValue(new Error(msg));
      const rollback = vi.fn();

      const { result } = renderHook(() => useMutationQueue());

      await act(async () => {
        await result.current.enqueue({
          id: `auth-test-${msg}`,
          execute,
          snapshot: null,
          rollback,
        });
      });

      expect(execute).toHaveBeenCalledTimes(1);
      expect(rollback).toHaveBeenCalled();
    }

    vi.useRealTimers();
  });

  it("should deduplicate tasks with the same ID (replace, not re-add)", async () => {
    const execute1 = vi.fn().mockResolvedValue("old");
    const execute2 = vi.fn().mockResolvedValue("new");

    const { result } = renderHook(() => useMutationQueue());

    await act(async () => {
      result.current.enqueue({
        id: "dup-task",
        execute: execute1,
        snapshot: null,
        rollback: vi.fn(),
      });
    });

    await act(async () => {
      result.current.enqueue({
        id: "dup-task",
        execute: execute2,
        snapshot: null,
        rollback: vi.fn(),
      });
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(execute1).toHaveBeenCalledTimes(1);
    expect(execute2).toHaveBeenCalledTimes(1);
  });

  it("should report pending count correctly", async () => {
    const execute1 = vi.fn().mockImplementation(() => new Promise(() => {}));
    const execute2 = vi.fn().mockResolvedValue("done");

    const { result } = renderHook(() => useMutationQueue());

    act(() => {
      result.current.enqueue({
        id: "pending-1",
        execute: execute1,
        snapshot: null,
        rollback: vi.fn(),
      });
    });

    act(() => {
      result.current.enqueue({
        id: "pending-2",
        execute: execute2,
        snapshot: null,
        rollback: vi.fn(),
      });
    });

    expect(result.current.pendingCount).toBe(1);
  });

  it("should clear the queue when clearQueue is called", async () => {
    const execute = vi.fn().mockImplementation(() => new Promise(() => {}));
    const rollback = vi.fn();

    const { result } = renderHook(() => useMutationQueue());

    act(() => {
      result.current.enqueue({
        id: "task-1",
        execute,
        snapshot: { value: 1 },
        rollback,
      });
    });

    act(() => {
      result.current.enqueue({
        id: "task-2",
        execute,
        snapshot: { value: 2 },
        rollback,
      });
    });

    expect(result.current.pendingCount).toBe(1);

    act(() => {
      result.current.clearQueue();
    });

    expect(result.current.pendingCount).toBe(0);
  });

  it("should continue processing the queue after a task completes", async () => {
    const order: string[] = [];

    const { result } = renderHook(() => useMutationQueue());

    const task1 = {
      id: "task-1",
      execute: vi.fn().mockImplementation(async () => {
        order.push("t1");
      }),
      snapshot: null,
      rollback: vi.fn(),
    };

    const task2 = {
      id: "task-2",
      execute: vi.fn().mockImplementation(async () => {
        order.push("t2");
      }),
      snapshot: null,
      rollback: vi.fn(),
    };

    await act(async () => {
      result.current.enqueue(task1);
      result.current.enqueue(task2);
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    expect(order).toEqual(["t1", "t2"]);
  });
});