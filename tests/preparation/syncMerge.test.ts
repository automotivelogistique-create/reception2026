import { describe, it, expect } from "vitest";
import {
  shouldPreserveLocal,
  mergeOrders,
  mergeSettings,
  deepEqualsIgnoredMaterials,
} from "../../utils/syncMerge";
import type { ManufacturingOrder, User, IgnoredMaterial } from "../../preparation/types";

const makeUser = (id: string, role: string): User => ({
  id,
  username: "test",
  password: "",
  role: role as User["role"],
  fullName: "Test User",
  preferences: {},
});

const makeOrder = (overrides: Partial<ManufacturingOrder> = {}): ManufacturingOrder => ({
  id: "ord-1",
  workOrderNumber: "OF-001",
  productCode: "PROD-001",
  targetQuantity: 10,
  status: "pending",
  createdAt: new Date().toISOString(),
  materials: [],
  timer: { seconds: 0, status: "idle" },
  assignedToUserId: null,
  isBlocked: false,
  priority: "normal",
  estimatedTimeMinutes: 30,
  ...overrides,
});

describe("shouldPreserveLocal", () => {
  const user = makeUser("u1", "warehouse");
  const recentSaveTs = Date.now() - 1_000; // 1s ago (< 3s window)
  const oldSaveTs = Date.now() - 10_000; // 10s ago (> 3s window)

  it("preserves local when currentUser has active timer running", () => {
    const local = makeOrder({
      assignedToUserId: user.id,
      timer: { seconds: 50, status: "running" },
    });
    const remote = makeOrder({ status: "in_progress" });
    expect(shouldPreserveLocal(local, remote, user, recentSaveTs)).toBe(true);
  });

  it("preserves local when currentUser has active timer paused", () => {
    const local = makeOrder({
      assignedToUserId: user.id,
      timer: { seconds: 0, status: "paused" },
    });
    const remote = makeOrder({ status: "finished" });
    expect(shouldPreserveLocal(local, remote, user, recentSaveTs)).toBe(true);
  });

  it("does NOT preserve local when timer is idle", () => {
    const local = makeOrder({
      assignedToUserId: user.id,
      timer: { seconds: 0, status: "idle" },
    });
    const remote = makeOrder();
    expect(shouldPreserveLocal(local, remote, user, oldSaveTs)).toBe(false);
  });

  it("preserves local when change was very recent (< 3s)", () => {
    const local = makeOrder({
      materials: [{
        id: "m1", materialCode: "C1", designation: "A", quantity: 10,
        pickedQuantity: 5, unit: "pcs", location: "A1", history: [], isValidated: false,
      }],
    });
    const remote = makeOrder({ materials: [] });
    expect(shouldPreserveLocal(local, remote, user, recentSaveTs)).toBe(true);
  });

  it("does NOT preserve local when change was long ago and no active timer", () => {
    const local = makeOrder({ materials: [] });
    const remote = makeOrder({ materials: [] });
    expect(shouldPreserveLocal(local, remote, user, oldSaveTs)).toBe(false);
  });
});

describe("mergeOrders", () => {
  const user = makeUser("u1", "warehouse");
  const now = Date.now();

  it("returns backend order when no local equivalent exists", () => {
    const backend = [makeOrder({ id: "b1", status: "in_progress" })];
    const prev: ManufacturingOrder[] = [];
    const result = mergeOrders(backend, prev, user, {});
    expect(result).toHaveLength(1);
    expect(result[0].status).toBe("in_progress");
  });

  it("preserves local timer when currentUser is operating and timer is running", () => {
    const prev = [makeOrder({
      id: "o1", assignedToUserId: user.id,
      timer: { seconds: 120, status: "running" },
    })];
    const backend = [makeOrder({
      id: "o1", assignedToUserId: user.id,
      timer: { seconds: 60, status: "paused" },
    })];
    const result = mergeOrders(backend, prev, user, {});
    expect(result.find((o) => o.id === "o1")!.timer.status).toBe("running");
  });

  it("returns same reference when orders are identical (no re-render)", () => {
    const order = makeOrder({ id: "o1" });
    const result = mergeOrders([order], [order], user, {});
    expect(result[0]).toBe(order);
  });

  it("keeps local-only pending orders not yet on backend", () => {
    const localOnly = makeOrder({ id: "local-1", workOrderNumber: "OF-LOCAL" });
    const prev = [localOnly];
    const backend: ManufacturingOrder[] = [];
    const result = mergeOrders(backend, prev, user, {});
    expect(result.some((o) => o.id === "local-1")).toBe(true);
  });
});

describe("deepEqualsIgnoredMaterials", () => {
  const a: IgnoredMaterial[] = [
    { code: "MAT-001", designation: "Bolts M6" },
    { code: "MAT-002", designation: "Nuts M6" },
  ];
  const b: IgnoredMaterial[] = [
    { code: "MAT-001", designation: "Bolts M6" },
    { code: "MAT-002", designation: "Nuts M6" },
  ];
  const c: IgnoredMaterial[] = [
    { code: "MAT-001", designation: "Bolts M8" },
    { code: "MAT-002", designation: "Nuts M6" },
  ];
  const d: IgnoredMaterial[] = [{ code: "MAT-001", designation: "Bolts M6" }];

  it("returns true for identical arrays", () => {
    expect(deepEqualsIgnoredMaterials(a, b)).toBe(true);
  });

  it("returns false when one element differs by designation", () => {
    expect(deepEqualsIgnoredMaterials(a, c)).toBe(false);
  });

  it("returns false when lengths differ", () => {
    expect(deepEqualsIgnoredMaterials(a, d)).toBe(false);
  });

  it("returns true for two empty arrays", () => {
    expect(deepEqualsIgnoredMaterials([], [])).toBe(true);
  });
});

describe("mergeSettings", () => {
  it("merges partial settings into current settings object", () => {
    const prev = { timePerLine: 5, enableLaunchDate: true, uapList: [] };
    const patch = { timePerLine: 10 };
    const result = mergeSettings(prev as any, patch as any);
    expect(result).toEqual({ ...prev, ...patch });
  });

  it("returns a new object (not same reference)", () => {
    const prev = { timePerLine: 5, enableLaunchDate: true, uapList: [] } as any;
    const result = mergeSettings(prev, {} as any);
    expect(result).not.toBe(prev);
  });
});
