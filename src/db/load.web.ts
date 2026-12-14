import { deserializeDatabaseAsync, type SQLiteDatabase } from "expo-sqlite";
import { gunzipSync } from "fflate";
import { DB_GZIP_BYTES, DB_VERSION } from "../generated/dbVersion";

export type LoadProgress = { ratio: number; label: string };

const DB_NAME = "kutub-arbaa";

function concat(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

export function openStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("files");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function idbGet(key: string): Promise<Uint8Array | null> {
  const db = await openStore();
  return new Promise((resolve, reject) => {
    const request = db.transaction("files", "readonly").objectStore("files").get(key);
    request.onsuccess = () => {
      const value = request.result as ArrayBuffer | Uint8Array | undefined;
      if (!value) resolve(null);
      else resolve(value instanceof Uint8Array ? value : new Uint8Array(value));
    };
    request.onerror = () => reject(request.error);
  });
}

export async function idbSet(key: string, value: Uint8Array | string): Promise<void> {
  const db = await openStore();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("files", "readwrite");
    tx.objectStore("files").put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function readAll(response: Response, onChunk: (bytes: number) => void): Promise<Uint8Array[]> {
  if (!response.body) return [new Uint8Array(await response.arrayBuffer())];
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    chunks.push(value);
    onChunk(value.length);
  }
  return chunks;
}

/** The gzipped database ships as numbered parts (hosts such as Cloudflare Pages cap single files at 25 MiB). */
async function downloadGzip(onProgress: (progress: LoadProgress) => void): Promise<Uint8Array> {
  const manifest = await fetch(`/db/parts.json?v=${DB_VERSION}`);
  if (!manifest.ok) throw new Error("تعذّر تنزيل قاعدة الكتب");
  const { parts, bytes, version } = (await manifest.json()) as { parts: string[]; bytes: number; version: string };
  if (version !== DB_VERSION) throw new Error("نسخة قاعدة الكتب على الخادم لا تطابق التطبيق، أعد تحميل الصفحة");
  const total = bytes || DB_GZIP_BYTES;
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (const part of parts) {
    const response = await fetch(part);
    if (!response.ok) throw new Error("تعذّر تنزيل قاعدة الكتب");
    chunks.push(
      ...(await readAll(response, (n) => {
        received += n;
        onProgress({
          ratio: Math.min(0.82, received / total),
          label: `جاري تنزيل الكتب… ${Math.min(100, Math.round((received / total) * 100))}٪`,
        });
      })),
    );
  }
  const gzip = concat(chunks);
  if (gzip.length !== total) throw new Error("نُزّلت قاعدة الكتب ناقصة، أعد المحاولة");
  return gzip;
}

export async function idbGetText(key: string): Promise<string | null> {
  const db = await openStore();
  return new Promise((resolve, reject) => {
    const request = db.transaction("files", "readonly").objectStore("files").get(key);
    request.onsuccess = () => resolve(typeof request.result === "string" ? request.result : null);
    request.onerror = () => reject(request.error);
  });
}

export async function idbDelete(key: string): Promise<void> {
  const db = await openStore();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("files", "readwrite");
    tx.objectStore("files").delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function idbKeys(): Promise<string[]> {
  const db = await openStore();
  return new Promise((resolve, reject) => {
    const request = db.transaction("files", "readonly").objectStore("files").getAllKeys();
    request.onsuccess = () => resolve((request.result as IDBValidKey[]).map(String));
    request.onerror = () => reject(request.error);
  });
}

/** The combined database of v32 (Four Books + the 18 added books in one file). Readers who had it get those books installed from the store. */
export const LEGACY_COMBINED_VERSIONS = ["e0d1d55b436b"];
/** Set when an older cached database was found at start-up (only once). */
export let legacyCombinedFound = false;

async function dropStaleDatabases(): Promise<void> {
  const keys = await idbKeys();
  for (const key of keys) {
    if (key.startsWith("gzip-") && key !== `gzip-${DB_VERSION}`) {
      if (LEGACY_COMBINED_VERSIONS.includes(key.slice(5))) legacyCombinedFound = true;
      await idbDelete(key);
    }
  }
}

export async function openBundledDatabase(onProgress: (progress: LoadProgress) => void): Promise<SQLiteDatabase> {
  const cacheKey = `gzip-${DB_VERSION}`;
  onProgress({ ratio: 0.04, label: "جاري التحقق من النسخة المحفوظة…" });
  await dropStaleDatabases().catch(() => undefined);
  let gzip = await idbGet(cacheKey);
  if (!gzip) {
    gzip = await downloadGzip(onProgress);
    void idbSet(cacheKey, gzip).catch(() => undefined);
  } else {
    onProgress({ ratio: 0.7, label: "فُتحت النسخة المحفوظة على الجهاز" });
  }
  onProgress({ ratio: 0.88, label: "جاري فك ضغط الكتب…" });
  const plain = gunzipSync(gzip);
  onProgress({ ratio: 0.97, label: "جاري فتح البحث…" });
  const database = await deserializeDatabaseAsync(plain);
  onProgress({ ratio: 1, label: "جاهز" });
  return database;
}
