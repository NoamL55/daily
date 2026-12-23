/** Photo de fond gardée dans le navigateur (IndexedDB). */
const DB = "daily";
const STORE = "kv";
export const WALL_KEY = "wallpaper";
/** Photo que cet appareil avait avant de recevoir celle d'un autre. */
export const WALL_BACKUP_KEY = "wallpaper-before-sync";

export function idb<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction(STORE, mode);
      const request = run(tx.objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      tx.oncomplete = () => open.result.close();
    };
  });
}

/** Redessine l'image : la taille baisse et les informations cachées de la photo (lieu, appareil) disparaissent. */
export async function resizeImage(file: Blob, max: number, quality: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("conversion impossible"))), "image/jpeg", quality));
}

/** Version envoyée aux autres appareils : 1,8 Mo au plus. */
export async function photoToShare(blob: Blob): Promise<Blob> {
  for (const [max, quality] of [[2048, 0.82], [2048, 0.65], [1600, 0.6]] as const) {
    const out = await resizeImage(blob, max, quality);
    if (out.size <= 1_800_000) return out;
  }
  return resizeImage(blob, 1200, 0.5);
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
