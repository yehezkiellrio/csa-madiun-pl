import type { ProductWithTiers, PromoSummary } from "./types";

import type { StockItem, StockSummary } from "./stock";

export interface Snapshot {
  products: ProductWithTiers[];
  summaries: PromoSummary[];
  // Phase 4 snapshots do not have stock fields.
  stocks?: StockItem[];
  stockMeta?: StockSummary | null;
  savedAt: string;
}
type Stored = { snapshot: Snapshot; persistent: boolean };
const store = "catalog";
const key = "latest";
let memory: Stored | null = null;
let opening: Promise<IDBDatabase> | undefined;
let syncing: Promise<Stored> | undefined;

function database() {
  if (!opening) {
    opening = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("csa-sales-offline", 1);
      let blocked = false;
      request.onupgradeneeded = () => request.result.createObjectStore(store);
      request.onblocked = () => {
        blocked = true;
        reject(new Error("Penyimpanan sedang digunakan tab lain."));
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        if (blocked) {
          db.close();
          return;
        }
        db.onversionchange = () => {
          db.close();
          opening = undefined;
        };
        db.onclose = () => {
          opening = undefined;
        };
        resolve(db);
      };
    }).catch((error) => {
      opening = undefined;
      throw error;
    });
  }
  return opening;
}

function remember(snapshot: Snapshot, persistent: boolean): Stored {
  if (
    !memory ||
    snapshot.savedAt > memory.snapshot.savedAt ||
    (snapshot.savedAt === memory.snapshot.savedAt && persistent)
  ) {
    memory = { snapshot, persistent };
  }
  return memory;
}

export async function readSnapshot(): Promise<Stored | null> {
  if (memory) return memory;
  try {
    const db = await database();
    const saved = await new Promise<Snapshot | undefined>((resolve, reject) => {
      const request = db.transaction(store).objectStore(store).get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    if (saved) return remember(saved, true);
  } catch {
    /* Private browsing may only allow memory storage. */
  }
  return memory;
}

async function save(snapshot: Snapshot): Promise<Stored> {
  try {
    const db = await database();
    const latest = await new Promise<Snapshot>((resolve, reject) => {
      // Compare and replace inside one transaction, including across tabs.
      const tx = db.transaction(store, "readwrite");
      const table = tx.objectStore(store);
      const previous = table.get(key);
      let result = snapshot;
      previous.onsuccess = () => {
        if (previous.result?.savedAt >= snapshot.savedAt)
          result = previous.result;
        else table.put(snapshot, key);
      };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error);
    });
    return remember(latest, true);
  } catch {
    return remember(snapshot, false);
  }
}

async function download() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch("/api/catalog", {
      cache: "no-store",
      credentials: "omit",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error("Sinkronisasi gagal.");
    const { products, summaries, stocks, stockMeta, updatedAt } =
      await response.json();
    if (
      !Array.isArray(products) ||
      !Array.isArray(summaries) ||
      !Array.isArray(stocks) ||
      typeof updatedAt !== "string" ||
      !Number.isFinite(Date.parse(updatedAt))
    ) {
      throw new Error("Snapshot tidak lengkap.");
    }
    return await save({
      products,
      summaries,
      stocks,
      stockMeta,
      savedAt: new Date(updatedAt).toISOString(),
    });
  } finally {
    clearTimeout(timer);
  }
}

export function refreshSnapshot() {
  syncing ??= download().finally(() => {
    syncing = undefined;
  });
  return syncing;
}
