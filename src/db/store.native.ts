import type { SQLiteDatabase } from "expo-sqlite";
import { STORE_PACKS, type StorePack } from "../generated/store";

/** The native builds ship the core database only; the book store is part of the web app. */
export const STORE_SUPPORTED = false;
export { STORE_PACKS, type StorePack };
export const PACK_BY_ID: Record<string, StorePack> = Object.fromEntries(STORE_PACKS.map((p) => [p.id, p]));
export type StoreState = { installed: string[]; pendingLegacy: string[]; stale: string[] };
export async function restoreInstalled(_db: SQLiteDatabase, _onStep: (label: string) => void): Promise<StoreState> {
  return { installed: [], pendingLegacy: [], stale: [] };
}
export async function installPack(_db: SQLiteDatabase, _id: string, _onProgress: (ratio: number) => void): Promise<void> {
  throw new Error("متجر الكتب متاح في نسخة الويب");
}
export async function removePack(_db: SQLiteDatabase, _id: string): Promise<void> {}
export async function ensureRegistry(): Promise<void> {}
