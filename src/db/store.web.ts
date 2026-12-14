import { deserializeDatabaseAsync, type SQLiteDatabase } from "expo-sqlite";
import { gunzipSync } from "fflate";
import { STORE_PACKS, type StorePack } from "../generated/store";
import { idbDelete, idbGet, idbGetText, idbKeys, idbSet, legacyCombinedFound } from "./load.web";

/** One downloadable pack per book outside the Four Books. A pack holds the book's hadiths, isnad tokens
 *  and babs; narrators and rijal links of every book live in the core database. Installing a book copies
 *  its rows into the in-memory core database, so the reader, search and narrator pages see it like any
 *  other book; removing it deletes those rows again. */
export const STORE_SUPPORTED = true;
export { STORE_PACKS, type StorePack };
export const PACK_BY_ID: Record<string, StorePack> = Object.fromEntries(STORE_PACKS.map((p) => [p.id, p]));

const REGISTRY = "store:installed";
const LEGACY = "store:legacy-pending";

type Registry = Record<string, string>; // book id -> installed pack version

async function readRegistry(): Promise<Registry | null> {
  const raw = await idbGetText(REGISTRY).catch(() => null);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Registry;
  } catch {
    return null;
  }
}

async function writeRegistry(reg: Registry): Promise<void> {
  await idbSet(REGISTRY, JSON.stringify(reg));
}

const packKey = (p: StorePack) => `pack:${p.id}:${p.version}`;

/** Copy a pack into the core connection: the patched expo-sqlite worker deserializes bytes that start with
 *  the KUTUBATTACH1 header into an attached schema of the target connection (see scripts/patch-expo-sqlite.mjs). */
async function mergePack(db: SQLiteDatabase, pack: StorePack, gzip: Uint8Array): Promise<void> {
  const plain = gunzipSync(gzip);
  const schema = "pk_store";
  const magic = "KUTUBATTACH1";
  const head = new Uint8Array(magic.length + 1 + schema.length + 4);
  for (let i = 0; i < magic.length; i++) head[i] = magic.charCodeAt(i);
  head[magic.length] = schema.length;
  for (let i = 0; i < schema.length; i++) head[magic.length + 1 + i] = schema.charCodeAt(i);
  const targetId = (db as unknown as { nativeDatabase: { id: number } }).nativeDatabase.id;
  new DataView(head.buffer).setUint32(magic.length + 1 + schema.length, targetId, true);
  const bytes = new Uint8Array(head.length + plain.length);
  bytes.set(head, 0);
  bytes.set(plain, head.length);
  const handle = await deserializeDatabaseAsync(bytes);
  await handle.closeAsync().catch(() => undefined);
  try {
    const meta = await db.getFirstAsync<{ value: string }>(`SELECT value FROM ${schema}.pack_meta WHERE key = 'book_id'`);
    if (meta?.value !== pack.id) throw new Error("حزمة الكتاب لا تطابق الكتاب المطلوب");
    await unmergePack(db, pack);
    await db.execAsync(`BEGIN;
      INSERT INTO main.hadiths SELECT * FROM ${schema}.hadiths;
      INSERT INTO main.isnad_tokens SELECT * FROM ${schema}.isnad_tokens;
      INSERT INTO main.babs SELECT * FROM ${schema}.babs;
      COMMIT;`);
  } catch (error) {
    await db.execAsync("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    await db.execAsync(`DETACH DATABASE ${schema}`).catch(() => undefined);
  }
}

async function unmergePack(db: SQLiteDatabase, pack: StorePack): Promise<void> {
  await db.runAsync(`DELETE FROM isnad_tokens WHERE hadith_id BETWEEN ? AND ?`, [pack.idMin, pack.idMax]);
  await db.runAsync(`DELETE FROM hadiths WHERE book_id = ?`, [pack.id]);
  await db.runAsync(`DELETE FROM babs WHERE book_id = ?`, [pack.id]);
}

async function download(pack: StorePack, onProgress: (ratio: number) => void): Promise<Uint8Array> {
  const response = await fetch(pack.url);
  if (!response.ok) throw new Error("تعذّر تنزيل الكتاب");
  const chunks: Uint8Array[] = [];
  let received = 0;
  if (response.body) {
    const reader = response.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      chunks.push(value);
      received += value.length;
      onProgress(Math.min(0.95, received / pack.gzipBytes));
    }
  } else chunks.push(new Uint8Array(await response.arrayBuffer()));
  const total = chunks.reduce((n, c) => n + c.length, 0);
  if (total !== pack.gzipBytes) throw new Error("نُزّل الكتاب ناقصاً، أعد المحاولة");
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

export type StoreState = { installed: string[]; pendingLegacy: string[]; stale: string[] };

/** At start-up: merge every installed book whose saved pack matches this release; report books whose pack
 *  is out of date (re-downloaded by the caller) and, for readers coming from the combined v32 database,
 *  the books they had. */
export async function restoreInstalled(db: SQLiteDatabase, onStep: (label: string) => void): Promise<StoreState> {
  let reg = await readRegistry();
  if (!reg && legacyCombinedFound) {
    // a reader of the combined v32 database keeps the books he had: they are fetched again as store books
    await idbSet(LEGACY, JSON.stringify(STORE_PACKS.filter((p) => p.source === "thaqalayn").map((p) => p.id)));
    await writeRegistry({});
  }
  reg = reg ?? {};
  let pendingLegacy: string[] = [];
  try {
    pendingLegacy = JSON.parse((await idbGetText(LEGACY)) ?? "[]") as string[];
  } catch {
    pendingLegacy = [];
  }
  pendingLegacy = pendingLegacy.filter((id) => PACK_BY_ID[id] && !(id in reg!));
  const installed: string[] = [];
  const stale: string[] = [];
  for (const [id, version] of Object.entries(reg)) {
    const pack = PACK_BY_ID[id];
    if (!pack) continue;
    if (version !== pack.version) {
      stale.push(id);
      continue;
    }
    const gz = await idbGet(packKey(pack)).catch(() => null);
    if (!gz) {
      stale.push(id);
      continue;
    }
    onStep(`جاري فتح «${id}»…`);
    try {
      await mergePack(db, pack, gz);
      installed.push(id);
    } catch {
      stale.push(id);
    }
  }
  // packs of older releases that are no longer referenced
  const keep = new Set(installed.map((id) => packKey(PACK_BY_ID[id]!)));
  for (const key of await idbKeys().catch(() => [] as string[])) {
    if (key.startsWith("pack:") && !keep.has(key) && !stale.some((id) => key.startsWith(`pack:${id}:`))) await idbDelete(key).catch(() => undefined);
  }
  return { installed, pendingLegacy, stale };
}

export async function installPack(db: SQLiteDatabase, id: string, onProgress: (ratio: number) => void): Promise<void> {
  const pack = PACK_BY_ID[id];
  if (!pack) throw new Error("الكتاب غير موجود في المتجر");
  const gz = await download(pack, onProgress);
  onProgress(0.97);
  await mergePack(db, pack, gz);
  await idbSet(packKey(pack), gz);
  const reg = (await readRegistry()) ?? {};
  for (const key of await idbKeys().catch(() => [] as string[])) {
    if (key.startsWith(`pack:${id}:`) && key !== packKey(pack)) await idbDelete(key).catch(() => undefined);
  }
  reg[id] = pack.version;
  await writeRegistry(reg);
  onProgress(1);
}

export async function removePack(db: SQLiteDatabase, id: string): Promise<void> {
  const pack = PACK_BY_ID[id];
  if (!pack) return;
  await unmergePack(db, pack);
  const reg = (await readRegistry()) ?? {};
  delete reg[id];
  await writeRegistry(reg);
  for (const key of await idbKeys().catch(() => [] as string[])) {
    if (key.startsWith(`pack:${id}:`)) await idbDelete(key).catch(() => undefined);
  }
}

/** After the start-up queue: the registry exists, and the books carried over from v32 are all installed. */
export async function ensureRegistry(): Promise<void> {
  if (!(await readRegistry())) await writeRegistry({});
  const reg = (await readRegistry()) ?? {};
  try {
    const left = (JSON.parse((await idbGetText(LEGACY)) ?? "[]") as string[]).filter((id) => !(id in reg));
    if (left.length === 0) await idbDelete(LEGACY);
  } catch {
    await idbDelete(LEGACY).catch(() => undefined);
  }
}
