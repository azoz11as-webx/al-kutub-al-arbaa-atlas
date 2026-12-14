import type { SQLiteDatabase } from "expo-sqlite";
import type { FpData, FpLink, FpSpoke } from "../components/viz/Fingerprint";
import { BOOK_BY_ID } from "./books";

const MASUM_LO = 15015;
const MASUM_HI = 15025;

export function cleanName(s: string) {
  return s
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/\(.*?\)/g, "")
    .replace(/^\d+ـ\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Isnad links of one hadith (compiler side first), resolving shared kunyas through token_evidence when it names one person. */
export async function getIsnadLinks(db: SQLiteDatabase, id: number): Promise<FpLink[]> {
  type Row = { position: number; kind: string; text: string; narrator_id: number | null; ambiguous: number; canon_id: number | null; canonical_id: number | null; name_ar: string | null };
  let rows: Row[] = [];
  try {
    rows = await db.getAllAsync<Row>(
      `SELECT t.position, t.kind, t.text, t.narrator_id, t.ambiguous, e.canon_id, n.canonical_id, n.name_ar
       FROM isnad_tokens t
       LEFT JOIN token_evidence e ON e.token_id = t.id
       LEFT JOIN narrators n ON n.id = t.narrator_id
       WHERE t.hadith_id = ? AND t.kind IN ('narrator','masum') ORDER BY t.position`,
      [id],
    );
  } catch {
    rows = await db.getAllAsync<Row>(
      `SELECT t.position, t.kind, t.text, t.narrator_id, t.ambiguous, NULL AS canon_id, n.canonical_id, n.name_ar
       FROM isnad_tokens t LEFT JOIN narrators n ON n.id = t.narrator_id
       WHERE t.hadith_id = ? AND t.kind IN ('narrator','masum') ORDER BY t.position`,
      [id],
    );
  }
  const out: FpLink[] = [];
  for (const r of rows) {
    let nid: number | null = null;
    if (r.canon_id) nid = r.canon_id;
    else if (r.narrator_id != null && !r.ambiguous) nid = r.canonical_id || r.narrator_id;
    const known = nid != null;
    let name = known && r.name_ar && nid === (r.canonical_id || r.narrator_id) ? r.name_ar : r.text;
    if (known && nid !== r.narrator_id) {
      const n = await db.getFirstAsync<{ name_ar: string }>(`SELECT name_ar FROM narrators WHERE id = ?`, [nid]);
      if (n) name = n.name_ar;
    }
    const isMasum = r.kind === "masum" || (nid != null && nid >= MASUM_LO && nid <= MASUM_HI);
    const link: FpLink = { name: cleanName(name) || cleanName(r.text), kind: isMasum ? "masum" : "narrator", known: known || isMasum, narratorId: nid };
    const prev = out[out.length - 1];
    if (prev && prev.name === link.name) continue;
    out.push(link);
  }
  return out;
}

export async function getFingerprint(db: SQLiteDatabase, id: number): Promise<FpData | null> {
  type H = { id: number; book_id: string; hadith_number: number; body: string };
  let h = await db.getFirstAsync<H>(`SELECT id, book_id, hadith_number, body FROM hadiths WHERE id = ?`, [id]);
  if (!h) {
    // books outside the Four Books live in downloadable packs; their catalogue rows are always present
    try {
      h = await db.getFirstAsync<H>(`SELECT id, book_id, hadith_number, snippet AS body FROM store_hadiths WHERE id = ?`, [id]);
    } catch {
      h = null;
    }
  }
  if (!h) return null;
  const links = await getIsnadLinks(db, id);
  let spokes: FpSpoke[] = [];
  try {
    const rows = await db.getAllAsync<{ other_id: number; tier: number | null; contain: number | null; book_id: string; hadith_number: number }>(
      `SELECT s.other_id, s.tier, s.contain, coalesce(h.book_id, sh.book_id) AS book_id, coalesce(h.hadith_number, sh.hadith_number) AS hadith_number
       FROM similar s LEFT JOIN hadiths h ON h.id = s.other_id LEFT JOIN store_hadiths sh ON sh.id = s.other_id
       WHERE s.hadith_id = ? AND coalesce(h.book_id, sh.book_id) IS NOT NULL`,
      [id],
    );
    const seen = new Set<number>();
    spokes = rows
      .filter((r) => (seen.has(r.other_id) ? false : (seen.add(r.other_id), true)))
      .map((r) => ({ id: r.other_id, tier: r.tier ?? 2, contain: r.contain, book: BOOK_BY_ID[r.book_id]?.short ?? r.book_id, bookId: r.book_id, num: r.hadith_number }));
  } catch {
    spokes = [];
  }
  const excerpt = cleanName(h.body).slice(0, 160);
  return { id: h.id, bookId: h.book_id, book: BOOK_BY_ID[h.book_id]?.short ?? h.book_id, num: h.hadith_number, links, spokes, excerpt };
}

const cache = new Map<string, Promise<unknown>>();
export function loadVizJson<T>(url: string): Promise<T> {
  if (!cache.has(url)) {
    cache.set(
      url,
      fetch(url).then((r) => {
        if (!r.ok) throw new Error(`تعذّر تحميل ${url}`);
        return r.json();
      }),
    );
  }
  return cache.get(url) as Promise<T>;
}
