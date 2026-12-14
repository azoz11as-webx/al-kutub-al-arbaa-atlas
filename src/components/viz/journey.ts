import type { SQLiteDatabase } from "expo-sqlite";
import type { AtlasData, NetNode } from "./tabaqaKit";

/** Mode plugin «رحلة الإسناد» (isnad journey). Reads one hadith's parsed isnad (isnad_tokens + isnad_pairs of the app DB);
 *  places come only from the central atlas (scholars' place statements). Nothing is inferred: a narrator without a stated
 *  place is a suspended star between his neighbours; an ambiguous (mushtarak) name is shown as such; the Ma'sum is the origin. */
export type JStopRaw = { id: number | null; name: string; amb: boolean; masum: boolean; group?: boolean };
export type Journey = { h: number; book: string; vol: string; num: number; stops: JStopRaw[]; pairs: [number, number][] };
export type JStop = JStopRaw & { node?: NetNode; place?: { id: string; name: string; lat: number; lon: number; kind: string; src: string; quote: string; more?: string }; star?: { lat: number; lon: number } };

const MASUM = 15000; // ids at or above are Ma'sumin or unnamed groups (same exclusion as labTabaqaViz); the Ma'sum is told by token kind
const KIND_RANK: Record<string, number> = { move: 0, residence: 1, death: 2, origin: 3, nisba: 4, birth: 5, visit: 6 };

export async function loadJourney(db: SQLiteDatabase, h: number): Promise<Journey | null> {
  const hd = await db.getFirstAsync<{ book_id: string; volume_label: string; hadith_number: number }>("SELECT book_id, volume_label, hadith_number FROM hadiths WHERE id = ?", [h]);
  if (!hd) return null;
  const toks = await db.getAllAsync<{ kind: string; text: string; amb: number; id: number | null; name: string | null }>(
    "SELECT t.kind AS kind, t.text AS text, t.ambiguous AS amb, coalesce(n.canonical_id, t.narrator_id) AS id, coalesce(c.name_ar, n.name_ar) AS name FROM isnad_tokens t " +
      "LEFT JOIN narrators n ON n.id = t.narrator_id LEFT JOIN narrators c ON c.id = n.canonical_id WHERE t.hadith_id = ? AND t.kind IN ('narrator', 'masum') ORDER BY t.position", [h]);
  if (!toks.length) return null;
  const seen = new Set<number>(); const stops: JStopRaw[] = [];
  for (const t of toks) {
    const masum = t.kind === "masum"; const id = t.amb && !masum ? null : t.id;
    if (id != null) { if (seen.has(id)) continue; seen.add(id); }
    const group = !masum && id != null && id >= MASUM; // «عدة من أصحابنا» and similar unnamed groups
    stops.push({ id, name: (masum ? t.text : t.name ?? t.text).replace(/[\u064B-\u065F\u0670]/g, "").replace(/\s*\(?عليه السلام\)?/g, ""), amb: !masum && (!!t.amb || t.id == null), masum, group });
  }
  stops.reverse(); // from the Ma'sum towards the compiler
  const pr = await db.getAllAsync<{ a: number; b: number }>("SELECT coalesce(na.canonical_id, p.a) AS a, coalesce(nb.canonical_id, p.b) AS b FROM isnad_pairs p JOIN narrators na ON na.id = p.a JOIN narrators nb ON nb.id = p.b WHERE p.hadith_id = ?", [h]);
  return { h, book: hd.book_id, vol: hd.volume_label, num: hd.hadith_number, stops, pairs: pr.map((r) => [r.b, r.a]) }; // [shaykh, student]
}

export function journeyStops(j: Journey, atlas: AtlasData, nodes?: Map<number, NetNode>) {
  const A = new Map(atlas.narrators.map((n) => [n.id, n])); const P = new Map(atlas.places.map((p) => [p.id, p]));
  const stops: JStop[] = j.stops.map((s) => {
    const out: JStop = { ...s, node: s.id != null ? nodes?.get(s.id) : undefined };
    const n = s.id != null && !s.masum && !s.group ? A.get(s.id) : undefined;
    if (n) {
      let best: { pid: string; k: string; src: string; q: string; r: number } | null = null;
      // lowest kind rank wins; on a tie, the place stated by more scholars' statements
      let bestN = 0;
      for (const [pid, st] of Object.entries(n.p)) { if (!P.has(pid)) continue; let top: { k: string; src: string; q: string; r: number } | null = null; for (const [k, src, q] of st) { const r = KIND_RANK[k] ?? 9; if (!top || r < top.r) top = { k, src, q, r }; }
        if (top && (!best || top.r < best.r || (top.r === best.r && st.length > bestN))) { best = { pid, ...top }; bestN = st.length; } }
      if (best) { const p = P.get(best.pid)!; out.place = { id: p.id, name: p.name, lat: p.lat, lon: p.lon, kind: best.k, src: best.src, quote: best.q.replace(/\s+/g, " "), more: Object.keys(n.p).filter((x) => x !== best!.pid).map((x) => P.get(x)?.name ?? x).join("، ") || undefined }; }
    }
    return out;
  });
  // suspended stars: halfway between the nearest placed neighbours, lifted (never on a city)
  stops.forEach((s, i) => {
    if (s.place || s.masum || s.amb || s.group) return;
    let a: JStop | undefined, b: JStop | undefined;
    for (let k = i - 1; k >= 0 && !a; k--) if (stops[k].place) a = stops[k];
    for (let k = i + 1; k < stops.length && !b; k++) if (stops[k].place) b = stops[k];
    const p = a?.place && b?.place ? { lat: (a.place.lat + b.place.lat) / 2, lon: (a.place.lon + b.place.lon) / 2 } : a?.place ?? b?.place;
    if (p) s.star = { lat: p.lat + 0.9, lon: p.lon + 0.6 };
  });
  const idx = new Map<number, number>(); stops.forEach((s, i) => { if (s.id != null) idx.set(s.id, i); });
  const segs: { from: string; to: string; upto: number }[] = []; let hops = 0, hopsBoth = 0;
  for (const [sh, st] of j.pairs) {
    if (sh >= MASUM || st >= MASUM || sh === st) continue; hops++;
    const a = stops[idx.get(sh) ?? -1], b = stops[idx.get(st) ?? -1];
    if (a?.place && b?.place) { hopsBoth++; if (a.place.id !== b.place.id) segs.push({ from: a.place.id, to: b.place.id, upto: Math.max(idx.get(sh)!, idx.get(st)!) }); }
  }
  return { stops, segs, hops, hopsBoth };
}

/** Same rule as the journey: lowest kind rank, then the place with more statements. */
export function bestPlaceId(p: Record<string, [string, string, string][]>): string | null {
  let best: string | null = null, br = 99, bn = 0;
  for (const [pid, st] of Object.entries(p)) { const r = Math.min(...st.map(([k]) => KIND_RANK[k] ?? 9)); if (r < br || (r === br && st.length > bn)) { best = pid; br = r; bn = st.length; } }
  return best;
}

/** «سماء الرواة»: a narrator's shaykhs (he narrates from) and students, from isnad_pairs (a = student, b = shaykh), canonical ids. */
export async function loadSkyPartners(db: SQLiteDatabase, id: number) {
  const ids = (await db.getAllAsync<{ id: number }>("SELECT id FROM narrators WHERE id = ? OR canonical_id = ?", [id, id])).map((r) => r.id);
  if (!ids.length) return { sh: [] as [number, number][], st: [] as [number, number][], names: {} as Record<number, string> };
  const qs = ids.map(() => "?").join(",");
  const rows = await db.getAllAsync<{ a: number; b: number; n: number }>(
    "SELECT coalesce(na.canonical_id, p.a) AS a, coalesce(nb.canonical_id, p.b) AS b, count(*) AS n FROM isnad_pairs p JOIN narrators na ON na.id = p.a JOIN narrators nb ON nb.id = p.b " +
      "WHERE p.a IN (" + qs + ") OR p.b IN (" + qs + ") GROUP BY 1, 2", [...ids, ...ids]);
  const sh = new Map<number, number>(), st = new Map<number, number>();
  for (const r of rows) { if (r.a === r.b || r.a >= MASUM || r.b >= MASUM) continue; if (r.a === id) sh.set(r.b, (sh.get(r.b) ?? 0) + r.n); else if (r.b === id) st.set(r.a, (st.get(r.a) ?? 0) + r.n); }
  const top = (m: Map<number, number>) => [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, 12);
  const S = top(sh), T = top(st); const all = [...S, ...T].map(([k]) => k); const names: Record<number, string> = {};
  if (all.length) for (const r of await db.getAllAsync<{ id: number; name_ar: string }>("SELECT id, name_ar FROM narrators WHERE id IN (" + all.map(() => "?").join(",") + ")", all)) names[r.id] = r.name_ar.replace(/[\u064B-\u065F\u0670]/g, "");
  return { sh: S, st: T, names };
}
