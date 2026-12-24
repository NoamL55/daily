import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AccountStatus } from "@/lib/myges/sync";

const syncIfStale = vi.fn();
const storedCourses = vi.fn();
const accountStatus = vi.fn();
const listItems = vi.fn();

vi.mock("@/lib/myges/sync", () => ({ knownCampuses: async () => [], syncIfStale: (...a: unknown[]) => syncIfStale(...a), storedCourses: (...a: unknown[]) => storedCourses(...a), accountStatus: (...a: unknown[]) => accountStatus(...a) }));
vi.mock("@/lib/planner/repo", () => ({ listItems: (...a: unknown[]) => listItems(...a) }));
vi.mock("@/lib/db/client", () => ({ databaseConfigured: () => true }));

const { loadAgenda, scheduleMygesSync, syncIsStale } = await import("@/lib/planner/load");
const { syncFinished } = await import("@/components/sections/agenda/MygesSyncWatcher");

const HOUR = 3600_000;
function status(over: Partial<AccountStatus> = {}): AccountStatus {
  return { status: "connected", username: "test", tokenExpiresAt: null, lastSyncAt: new Date(Date.now() - 3 * HOUR).toISOString(), lastError: null, expiresSoon: false, ...over };
}

describe("synchro MyGES en arrière-plan", () => {
  beforeEach(() => {
    syncIfStale.mockReset();
    storedCourses.mockReset().mockResolvedValue([]);
    listItems.mockReset().mockResolvedValue([]);
    accountStatus.mockReset();
  });
  afterEach(() => vi.useRealTimers());

  it("ne considère périmée qu'une synchro connectée de plus de 2 h", () => {
    expect(syncIsStale(null)).toBe(false);
    expect(syncIsStale(status({ status: "expired" }))).toBe(false);
    expect(syncIsStale(status({ status: "disconnected" }))).toBe(false);
    expect(syncIsStale(status({ lastSyncAt: null }))).toBe(true);
    expect(syncIsStale(status())).toBe(true);
    expect(syncIsStale(status({ lastSyncAt: new Date(Date.now() - HOUR).toISOString() }))).toBe(false);
  });

  it("loadAgenda lit la base sans attendre la synchro (mode par défaut)", async () => {
    let release!: () => void;
    syncIfStale.mockReturnValue(new Promise((r) => (release = () => r(null))));
    accountStatus.mockResolvedValue(status());
    const result = await loadAgenda(new Date(), new Date(Date.now() + 86400_000));
    expect(result.databaseReady).toBe(true);
    expect(result.syncPending).toBe(true);
    // La synchro est partie (hors requête : sans `after`) mais n'a pas été attendue.
    expect(syncIfStale).toHaveBeenCalledTimes(1);
    // Une seconde demande pendant la synchro ne relance rien.
    expect(scheduleMygesSync(status())).toBe(true);
    expect(syncIfStale).toHaveBeenCalledTimes(1);
    release();
    await new Promise((r) => setTimeout(r, 0));
  });

  it("le mode bloquant attend la synchro avant de lire", async () => {
    const order: string[] = [];
    syncIfStale.mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 5));
      order.push("sync");
      return null;
    });
    storedCourses.mockImplementation(async () => {
      order.push("lecture");
      return [];
    });
    accountStatus.mockResolvedValue(status({ lastSyncAt: new Date().toISOString() }));
    const result = await loadAgenda(new Date(), new Date(Date.now() + 86400_000), { sync: "blocking" });
    expect(order).toEqual(["sync", "lecture"]);
    expect(result.syncPending).toBe(false);
  });

  it("aucune synchro si elle est récente ou désactivée", async () => {
    accountStatus.mockResolvedValue(status({ lastSyncAt: new Date().toISOString() }));
    expect((await loadAgenda(new Date(), new Date())).syncPending).toBe(false);
    accountStatus.mockResolvedValue(status());
    expect((await loadAgenda(new Date(), new Date(), { sync: false })).syncPending).toBe(false);
    expect(syncIfStale).not.toHaveBeenCalled();
  });

  it("l'indicateur repère la fin de synchro (réussie ou en échec)", () => {
    const before = { lastSyncAt: "2026-01-01T08:00:00.000Z", status: "connected", lastError: null };
    expect(syncFinished(before, { ...before })).toBe(false);
    expect(syncFinished(before, { ...before, lastSyncAt: "2026-01-01T10:00:00.000Z" })).toBe(true);
    expect(syncFinished(before, { ...before, status: "error", lastError: "MyGES ne répond pas" })).toBe(true);
  });
});
