import type { SavedCall } from "../shared/records";
const store = "calls";
function openHistory(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("aura.history", 1);
    req.onupgradeneeded = () =>
      req.result.createObjectStore(store, { keyPath: "record.call_id" });
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("History is blocked"));
    req.onsuccess = () => resolve(req.result);
  });
}
export async function saveCall(call: SavedCall) {
  const db = await openHistory();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(store, "readwrite");
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      tx.objectStore(store).add(call);
    });
  } finally {
    db.close();
  }
}
export async function readCalls(): Promise<SavedCall[]> {
  const db = await openHistory();
  try {
    return await new Promise<SavedCall[]>((resolve, reject) => {
      const req = db.transaction(store).objectStore(store).getAll();
      req.onsuccess = () =>
        resolve(req.result.sort((a, b) => b.started - a.started));
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}
export function resetDemo() {
  localStorage.removeItem("aura.cancelled");
}
