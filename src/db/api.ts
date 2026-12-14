import type { SQLiteDatabase } from "expo-sqlite";
import { BOOK_BY_ID, BOOKS } from "../lib/books";
import type { Grading } from "../lib/grades";
import {
  advancedFtsQuery,
  filterClause,
  likeTextClause,
  type AdvancedFilters,
  COUNT_SQL,
  SEARCH_SQL,
  likeCountSql,
  likePattern,
  likeSearchSql,
  queryTokens,
  toFtsQuery,
} from "../lib/query";

export type HadithHit = {
  id: number;
  book_id: string;
  volume: number;
  volume_label: string;
  is_mashyakha: number;
  kitab_title: string | null;
  bab_title: string | null;
  hadith_number: number;
  isnad: string;
  body: string;
};

export type BookCount = {
  bookId: string;
  count: number;
  mashyakha: number;
};

export type VolumeOption = {
  volume: number;
  label: string;
  mashyakha: number;
  count: number;
};

export type SearchPage = {
  rows: HadithHit[];
  total: number;
  mode: "idle" | "search" | "browse";
  engine: "fts" | "like" | "none";
};

const PAGE_FIELDS = `id, book_id, volume, volume_label, is_mashyakha, kitab_title, bab_title, hadith_number, isnad, body`;

function missingFts(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /no such module:\s*fts5/i.test(message);
}

export async function loadCatalog(db: SQLiteDatabase): Promise<BookCount[]> {
  const rows = await db.getAllAsync<{ bookId: string; count: number; mashyakha: number }>(
    `SELECT book_id AS bookId, count(*) AS count,
            sum(CASE WHEN is_mashyakha = 1 THEN 1 ELSE 0 END) AS mashyakha
     FROM hadiths GROUP BY book_id`,
  );
  return rows;
}

export async function loadVolumes(db: SQLiteDatabase, bookId: string): Promise<VolumeOption[]> {
  return db.getAllAsync<VolumeOption>(
    `SELECT volume, volume_label AS label, is_mashyakha AS mashyakha, count(*) AS count
     FROM hadiths WHERE book_id = ? GROUP BY volume ORDER BY volume`,
    [bookId],
  );
}

/** Old hadith ids of a book that was renumbered (rows added in place) map to their new ids. */
export async function resolveHadithAlias(db: SQLiteDatabase, id: number): Promise<number> {
  try {
    const row = await db.getFirstAsync<{ new_id: number }>("SELECT new_id FROM hadith_alias WHERE old_id = ?", [id]);
    return row?.new_id ?? id;
  } catch {
    return id;
  }
}

export async function getHadith(db: SQLiteDatabase, id: number): Promise<HadithHit | null> {
  return db.getFirstAsync<HadithHit>(`SELECT ${PAGE_FIELDS} FROM hadiths WHERE id = ?`, [id]);
}

export function referenceLine(hit: HadithHit): string {
  const book = BOOK_BY_ID[hit.book_id]?.title ?? hit.book_id;
  const parts = [book, hit.volume_label];
  if (hit.kitab_title) parts.push(hit.kitab_title);
  if (hit.bab_title) parts.push(hit.bab_title);
  parts.push(`الحديث ${hit.hadith_number}`);
  return parts.join(" · ");
}

export const SITE_URL = "https://al-kutub-al-arbaa.pages.dev";

/** Stable link to one hadith in the web app. */
export function hadithUrl(id: number): string {
  return `${SITE_URL}/hadith/${id}`;
}

/** One-line summary of up to four verdicts: «المجلسي (مرآة العقول): ضعيف». */
export function shortGradings(gradings: Grading[], limit = 4): string {
  return gradings
    .filter((g) => g.gradeAr && !g.notInSahih)
    .slice(0, limit)
    .map((g) => {
      const who = g.authorAr.replace(/^(العلامة|الشيخ)\s+/, "").split(/\s+/).slice(-1)[0];
      return `${who}${g.bookAr ? ` («${g.bookAr}»)` : ""}: ${g.gradeAr}`;
    })
    .join("؛ ");
}

export function shareMessage(hit: HadithHit, gradings: Grading[] = [], withGrades = false): string {
  const lines = [referenceLine(hit), ""];
  if (hit.isnad.trim()) lines.push(hit.isnad.trim());
  lines.push(hit.body.trim(), "");
  const grades = withGrades ? shortGradings(gradings) : "";
  if (grades) lines.push(`الدرجة: ${grades}`);
  lines.push(`«الكتب الأربعة»: ${hadithUrl(hit.id)}`);
  return lines.join("\n");
}

export type ParallelRow = {
  other_id: number;
  score: number;
  /** 0 = near-equal, 1 = this matn is contained in the other, 2 = the other is contained in this one. */
  kind: number;
  book_id: string;
  volume_label: string;
  bab_title: string | null;
  hadith_number: number;
  snippet: string;
  same_book: number;
  /** 1 = same chain, 2 = the chains meet (meet_name), 0 = another route, null = chain unknown. */
  route: number | null;
  meet_name: string | null;
  shared: number | null;
  /** 1 identical, 2 near-identical, 3 shares a distinctive segment */
  tier: number | null;
  /** tier 4: 1 = this hadith lies inside the other (longer) riwaya, 2 = this hadith contains the other */
  contain: number | null;
  body: string;
};

const BOOK_RANK = `CASE h.book_id ${BOOKS.map((b) => `WHEN '${b.id}' THEN ${b.order}`).join(" ")} ELSE 99 END`;

/** Near-duplicate matns (takhrij), ordered by book then similarity. Empty on a database without the table. */
export async function getParallels(db: SQLiteDatabase, id: number): Promise<ParallelRow[]> {
  try {
    return await db.getAllAsync<ParallelRow>(
      `SELECT s.other_id, s.score, s.kind, h.book_id, h.volume_label, h.bab_title, h.hadith_number,
              substr(h.body, 1, 180) AS snippet, (h.book_id = (SELECT book_id FROM hadiths WHERE id = ?)) AS same_book,
              s.route, nm.name_ar AS meet_name, s.shared, s.tier, s.contain, h.body
       FROM similar s JOIN hadiths h ON h.id = s.other_id LEFT JOIN narrators nm ON nm.id = s.meet_id
       WHERE s.hadith_id = ?
       ORDER BY ${BOOK_RANK}, CASE coalesce(s.tier, 2) WHEN 4 THEN 2.5 ELSE coalesce(s.tier, 2) END, s.score DESC, h.id`,
      [id, id],
    );
  } catch {
    return [];
  }
}

export type SameChain = { count: number; samples: Array<{ id: number; book_id: string; volume_label: string; hadith_number: number; snippet: string }> };

/** Hadiths with exactly the same chain whose matn is not a parallel of this one (a count and a few examples). */
export async function getSameChain(db: SQLiteDatabase, id: number): Promise<SameChain> {
  try {
    const where = `h.chain_key = (SELECT chain_key FROM hadiths WHERE id = ?) AND h.id <> ? AND h.id NOT IN (SELECT other_id FROM similar WHERE hadith_id = ?)`;
    const count = await db.getFirstAsync<{ c: number }>(`SELECT count(*) AS c FROM hadiths h WHERE ${where}`, [id, id, id]);
    if (!count || count.c === 0) return { count: 0, samples: [] };
    const samples = await db.getAllAsync<SameChain["samples"][number]>(
      `SELECT h.id, h.book_id, h.volume_label, h.hadith_number, substr(h.body, 1, 140) AS snippet
       FROM hadiths h WHERE ${where}
       ORDER BY (h.book_id = (SELECT book_id FROM hadiths WHERE id = ?)), h.id LIMIT 5`,
      [id, id, id, id],
    );
    return { count: count.c, samples };
  } catch {
    return { count: 0, samples: [] };
  }
}

export type NetNode = { other_id: number; name_ar: string; n: number; status: number; flag?: number; etype?: number };
export type NarratorNetwork = { status: number; teachers: NetNode[]; students: NetNode[]; teachersTotal: number; studentsTotal: number };

/** Teachers (role 0) and students (role 1) of a narrator, from adjacent narrators in the chains, most frequent first. */
export async function getNarratorNetwork(db: SQLiteDatabase, id: number, cap = 40): Promise<NarratorNetwork> {
  const empty: NarratorNetwork = { status: 0, teachers: [], students: [], teachersTotal: 0, studentsTotal: 0 };
  try {
    id = await resolveNarratorId(db, id);
    const side = async (role: number) => {
      const rows = await db.getAllAsync<NetNode>(
        `SELECT x.other_id, n.name_ar, x.n, n.rijal_status AS status, x.flag AS flag, x.etype AS etype
         FROM narrator_net x JOIN narrators n ON n.id = x.other_id
         WHERE x.narrator_id = ? AND x.role = ? ORDER BY x.etype, x.n DESC, x.other_id LIMIT ?`,
        [id, role, cap],
      );
      const total = await db.getFirstAsync<{ c: number }>(`SELECT count(*) AS c FROM narrator_net WHERE narrator_id = ? AND role = ?`, [id, role]);
      return { rows, total: total?.c ?? rows.length };
    };
    const [t, s, me] = await Promise.all([
      side(0),
      side(1),
      db.getFirstAsync<{ rijal_status: number }>(`SELECT rijal_status FROM narrators WHERE id = ?`, [id]),
    ]);
    return { status: me?.rijal_status ?? 0, teachers: t.rows, students: s.rows, teachersTotal: t.total, studentsTotal: s.total };
  } catch {
    return empty;
  }
}

export type RelatedBab = {
  id: number;
  book_id: string;
  volume: number;
  kitab_title: string | null;
  bab_title: string;
  first_id: number;
  n: number;
  kind: number;
  score: number;
  shared: number;
};

/** The same bab (by title or by shared parallel hadiths) in the other books. */
export async function getRelatedBabs(db: SQLiteDatabase, id: number): Promise<RelatedBab[]> {
  try {
    return await db.getAllAsync<RelatedBab>(
      `SELECT b.id, b.book_id, b.volume, b.kitab_title, b.bab_title, b.first_id, b.n, r.kind, r.score, r.shared
       FROM hadiths h JOIN bab_related r ON r.bab_id = h.bab_id JOIN babs b ON b.id = r.other_id
       WHERE h.id = ?
       ORDER BY CASE b.book_id WHEN 'al-kafi' THEN 0 WHEN 'man-la-yahduruhu-al-faqih' THEN 1 WHEN 'tahdhib-al-ahkam' THEN 2 ELSE 3 END,
                (r.kind & 1) DESC, r.shared DESC, r.score DESC`,
      [id],
    );
  } catch {
    return [];
  }
}

async function searchFts(
  db: SQLiteDatabase,
  match: string,
  bookId: string,
  volume: number,
  limit: number,
  offset: number,
): Promise<SearchPage> {
  const totalRow = await db.getFirstAsync<{ c: number }>(COUNT_SQL, [match, bookId, bookId, volume, volume]);
  const rows = await db.getAllAsync<HadithHit>(SEARCH_SQL, [
    match,
    bookId,
    bookId,
    volume,
    volume,
    limit,
    offset,
  ]);
  return { rows, total: totalRow?.c ?? 0, mode: "search", engine: "fts" };
}

async function searchLike(
  db: SQLiteDatabase,
  tokens: string[],
  phrase: boolean,
  bookId: string,
  volume: number,
  limit: number,
  offset: number,
): Promise<SearchPage> {
  const patterns = likePattern(tokens, phrase);
  const filters = [bookId, bookId, volume, volume, ...patterns];
  const totalRow = await db.getFirstAsync<{ c: number }>(likeCountSql(patterns.length), filters);
  const rows = await db.getAllAsync<HadithHit>(likeSearchSql(patterns.length), [
    ...filters,
    limit,
    offset,
  ]);
  return { rows, total: totalRow?.c ?? 0, mode: "search", engine: "like" };
}

export async function searchHadiths(
  db: SQLiteDatabase,
  options: {
    query: string;
    phrase: boolean;
    bookId: string | null;
    volume: number | null;
    limit: number;
    offset: number;
  },
): Promise<SearchPage> {
  const bookId = options.bookId ?? "";
  const volume = options.volume ?? 0;
  const tokens = queryTokens(options.query);

  if (tokens.length === 0 && !bookId) {
    return { rows: [], total: 0, mode: "idle", engine: "none" };
  }

  if (tokens.length === 0) {
    const totalRow = await db.getFirstAsync<{ c: number }>(
      `SELECT count(*) AS c FROM hadiths WHERE book_id = ? AND (? = 0 OR volume = ?)`,
      [bookId, volume, volume],
    );
    const rows = await db.getAllAsync<HadithHit>(
      `SELECT ${PAGE_FIELDS} FROM hadiths
       WHERE book_id = ? AND (? = 0 OR volume = ?)
       ORDER BY id LIMIT ? OFFSET ?`,
      [bookId, volume, volume, options.limit, options.offset],
    );
    return { rows, total: totalRow?.c ?? 0, mode: "browse", engine: "none" };
  }

  const match = toFtsQuery(options.query, options.phrase);
  if (!match) return { rows: [], total: 0, mode: "idle", engine: "none" };

  try {
    return await searchFts(db, match, bookId, volume, options.limit, options.offset);
  } catch (error) {
    if (!missingFts(error)) throw error;
    return searchLike(db, tokens, options.phrase, bookId, volume, options.limit, options.offset);
  }
}

export type AdvancedPage = SearchPage & { perBook: Record<string, number> };

let ftsAvailable: boolean | null = null;

/** Search with scope (isnad / matn), any-word or phrase, partial words, grading and narrator filters,
 *  and a result count per book. Native builds use FTS5 (ranked); the web build scans with LIKE. */
export async function advancedSearch(
  db: SQLiteDatabase,
  options: AdvancedFilters & { query: string; sort: "relevance" | "order"; limit: number; offset: number },
): Promise<AdvancedPage> {
  const tokens = queryTokens(options.query);
  const filtersOnly = !!(options.bookId || options.gradeMask || options.narratorId);
  if (tokens.length === 0 && !filtersOnly) return { rows: [], total: 0, mode: "idle", engine: "none", perBook: {} };

  const all = filterClause(options, true);
  const noBook = filterClause(options, false);
  let from = "FROM hadiths h WHERE 1";
  let textSql = "";
  let textParams: Array<string | number> = [];
  let engine: SearchPage["engine"] = "none";
  let order = "h.id";
  if (tokens.length > 0) {
    const fts = ftsAvailable !== false ? advancedFtsQuery(tokens, options) : null;
    if (fts) {
      try {
        await db.getFirstAsync("SELECT rowid FROM hadith_fts WHERE hadith_fts MATCH ? LIMIT 1", [fts]);
        ftsAvailable = true;
        from = "FROM hadith_fts JOIN hadiths h ON h.id = hadith_fts.rowid WHERE hadith_fts MATCH ?";
        textParams = [fts];
        engine = "fts";
        if (options.sort === "relevance") order = "rank";
      } catch (error) {
        if (!missingFts(error)) throw error;
        ftsAvailable = false;
      }
    }
    if (engine !== "fts") {
      const like = likeTextClause(tokens, options);
      textSql = like.sql;
      textParams = like.params;
      engine = "like";
    }
  }
  const perBookRows = await db.getAllAsync<{ book_id: string; c: number }>(
    `SELECT h.book_id, count(*) AS c ${from} ${textSql} ${noBook.sql} GROUP BY h.book_id`,
    [...textParams, ...noBook.params],
  );
  const perBook = Object.fromEntries(perBookRows.map((r) => [r.book_id, r.c]));
  let total: number;
  if (!options.bookId) total = perBookRows.reduce((sum, r) => sum + r.c, 0);
  else if (!options.volume) total = perBook[options.bookId] ?? 0;
  else {
    const row = await db.getFirstAsync<{ c: number }>(`SELECT count(*) AS c ${from} ${textSql} ${all.sql}`, [
      ...textParams,
      ...all.params,
    ]);
    total = row?.c ?? 0;
  }
  const rows = await db.getAllAsync<HadithHit>(
    `SELECT ${PAGE_FIELDS.split(", ").map((f) => `h.${f}`).join(", ")} ${from} ${textSql} ${all.sql} ORDER BY ${order} LIMIT ? OFFSET ?`,
    [...textParams, ...all.params, options.limit, options.offset],
  );
  return { rows, total, mode: tokens.length ? "search" : "browse", engine, perBook };
}

export type NarratorOption = { id: number; name_ar: string; narration_count: number; rijal_status?: number };

/** Narrators whose name contains every typed word (diacritics ignored), most frequent first. */
export async function searchNarrators(db: SQLiteDatabase, raw: string, limit = 8): Promise<NarratorOption[]> {
  const tokens = queryTokens(raw);
  if (tokens.length === 0) return [];
  const nameWhere = tokens.map(() => "(' ' || n.name_norm || ' ') LIKE ?").join(" AND ");
  const formWhere = tokens.map(() => "(' ' || form || ' ') LIKE ?").join(" AND ");
  return db.getAllAsync<NarratorOption>(
    `SELECT n.id, n.name_ar, n.narration_count FROM narrators n
     WHERE n.is_masum = 0 AND n.canonical_id = n.id AND n.narration_count > 0
       AND ( (${nameWhere}) OR n.id IN (SELECT canon_id FROM narrator_forms WHERE ${formWhere}) )
     ORDER BY n.narration_count DESC LIMIT ?`,
    [...tokens.map((t) => `%${t}%`), ...tokens.map((t) => `%${t}%`), limit],
  );
}

export type IsnadToken = {
  position: number;
  kind: string;
  text: string;
  narrator_id: number | null;
  ambiguous: number;
  candidates?: string | null;
  /** Why a shared name was assigned (or why it stayed shared): the documented evidence, quoted. */
  reason?: string | null;
  evidence_kind?: string | null;
  /** t723: masum_ident — lafz | kunya | tabaqa | silsila | mushtarak | jam | ghayr */
  masum_rule?: string | null;
  masum_imam?: number | null;
  /** JSON array of Imam ordinals (0 = the Prophet … 12 = al-Mahdi) when shared */
  masum_cands?: string | null;
  masum_mashhur?: number | null;
};

export async function getHadithExtras(db: SQLiteDatabase, id: number): Promise<{
  gradings: Grading[];
  tokens: IsnadToken[];
}> {
  const row = await db.getFirstAsync<{ gradings_json: string }>(
    `SELECT gradings_json FROM hadiths WHERE id = ?`,
    [id],
  );
  let tokens: IsnadToken[];
  try {
    try {
      // t723: the rule that identified each ma'sum mention (masum_ident), or its candidates and mashhur when shared
      tokens = await db.getAllAsync<IsnadToken>(
        `SELECT t.position, t.kind, t.text, t.narrator_id, t.ambiguous, t.candidates, e.reason, e.kind AS evidence_kind,
                mi.rule AS masum_rule, mi.imam_id AS masum_imam, mi.candidates AS masum_cands, mi.mashhur AS masum_mashhur
         FROM isnad_tokens t LEFT JOIN token_evidence e ON e.token_id = t.id LEFT JOIN masum_ident mi ON mi.token_id = t.id
         WHERE t.hadith_id = ? ORDER BY t.position`,
        [id],
      );
    } catch {
      tokens = await db.getAllAsync<IsnadToken>(
        `SELECT t.position, t.kind, t.text, t.narrator_id, t.ambiguous, t.candidates, e.reason, e.kind AS evidence_kind
         FROM isnad_tokens t LEFT JOIN token_evidence e ON e.token_id = t.id WHERE t.hadith_id = ? ORDER BY t.position`,
        [id],
      );
    }
  } catch {
    tokens = await db.getAllAsync<IsnadToken>(
      `SELECT position, kind, text, narrator_id, ambiguous, candidates FROM isnad_tokens WHERE hadith_id = ? ORDER BY position`,
      [id],
    );
  }
  let gradings: Grading[] = [];
  try {
    gradings = JSON.parse(row?.gradings_json || "[]") as Grading[];
  } catch {
    gradings = [];
  }
  return { gradings, tokens };
}

export type NarratorProfile = {
  id: number;
  name_ar: string;
  narration_count: number;
  is_masum?: number;
  rijal_status?: number;
  aliases?: string[];
  candidates?: Array<{ id: number; name: string; status?: number; resolved?: number; tarjih?: number; count?: number }>;
  note?: string | null;
  act_lo?: number | null;
  act_hi?: number | null;
};

export type MethodNote = { id: number; trigger: string; title: string; body: string };
/** Notes setting out the rijal schools' differing views on a general tawthiq, shown when a narrator's texts rely on it. */
export async function getMethodNotes(db: SQLiteDatabase): Promise<MethodNote[]> {
  try {
    return await db.getAllAsync<MethodNote>(`SELECT id, trigger, title, body FROM method_notes ORDER BY id`);
  } catch {
    return [];
  }
}

export type MasumInfo = { name_ar: string; kunya: string; laqab: string; about: string; source: string };
export type MasumLink = { other_id: number; other_name: string; role: number; n: number };

/** An Imam of Ahl al-Bayt (peace be upon them) met in a chain: identity card and who narrated to and from him, across every book. */
export async function getMasum(db: SQLiteDatabase, id: number): Promise<{ info: MasumInfo | null; links: MasumLink[] }> {
  try {
    const info = await db.getFirstAsync<MasumInfo>(`SELECT name_ar, kunya, laqab, about, source FROM masum_info WHERE narrator_id = ?`, [id]);
    const links = await db.getAllAsync<MasumLink>(`SELECT other_id, other_name, role, n FROM masum_net WHERE masum_id = ? ORDER BY role, n DESC`, [id]);
    return { info: info ?? null, links };
  } catch {
    return { info: null, links: [] };
  }
}

export type NarratorRelation = {
  other_id: number;
  other_name_ar: string;
  role: string;
};

export type NarratorExcerpt = {
  excerpt_ar: string;
  subject_name_ar: string;
  title_ar: string;
  author_ar: string;
  license: string;
  credit: string;
  source_id: string;
  section_ar: string | null;
  url?: string | null;
  match_kind: string;
  /** Why the entry was tied to this narrator (the scholar's own wording that decided it), when recorded. */
  why?: string | null;
};

export async function resolveNarratorId(db: SQLiteDatabase, id: number): Promise<number> {
  try {
    const row = await db.getFirstAsync<{ canonical_id: number | null }>(`SELECT canonical_id FROM narrators WHERE id = ?`, [id]);
    return row?.canonical_id || id;
  } catch {
    return id;
  }
}

export async function getNarrator(db: SQLiteDatabase, id: number) {
  const canon = await resolveNarratorId(db, id);
  const narrator = await db.getFirstAsync<NarratorProfile>(
    `SELECT id, name_ar, narration_count, is_masum, rijal_status FROM narrators WHERE id = ?`,
    [canon],
  );
  const relations = await db.getAllAsync<NarratorRelation>(
    `SELECT other_id, other_name_ar, role FROM narrator_relations WHERE narrator_id = ? ORDER BY role, other_name_ar`,
    [canon],
  );
  const excerpts = await db.getAllAsync<NarratorExcerpt>(
    `SELECT e.excerpt_ar, e.subject_name_ar, e.section_ar, e.url, s.id AS source_id, s.title_ar, s.author_ar, s.license, s.credit, l.match_kind,
            (SELECT a.why FROM rijal_link_audit a WHERE a.excerpt_id = l.excerpt_id AND a.narrator_id = l.narrator_id AND a.action = 'link' LIMIT 1) AS why
     FROM rijal_links l
     JOIN rijal_excerpts e ON e.id = l.excerpt_id
     JOIN rijal_sources s ON s.id = e.source_id
     WHERE l.narrator_id = ?
     ORDER BY s.sort_order, e.entry_index`,
    [canon],
  );
  const hadiths = await db.getAllAsync<HadithHit>(
    `SELECT DISTINCT ${PAGE_FIELDS.split(", ").map((field) => `h.${field}`).join(", ")}
     FROM isnad_tokens t
     JOIN hadiths h ON h.id = t.hadith_id
     WHERE t.narrator_id = ? AND (t.ambiguous = 0 OR EXISTS (SELECT 1 FROM narrator_candidates c WHERE c.narrator_id = t.narrator_id))
     ORDER BY h.id
     LIMIT 30`,
    [canon],
  );
  if (narrator) {
    try {
      const aliasRows = await db.getAllAsync<{ form: string }>(`SELECT form FROM narrator_forms WHERE canon_id = ?`, [canon]);
      narrator.aliases = aliasRows.map((row) => row.form);
      let candRows: Array<{ other_id: number; other_name: string; status?: number; resolved?: number; tarjih?: number; count?: number }> = [];
      try {
        candRows = await db.getAllAsync(
          `SELECT c.other_id, c.other_name, n.rijal_status AS status, n.narration_count AS count,
                  (SELECT k.n FROM candidate_counts k WHERE k.narrator_id = c.narrator_id AND k.other_id = c.other_id) AS resolved,
                  (SELECT k.n FROM candidate_tarjih k WHERE k.narrator_id = c.narrator_id AND k.other_id = c.other_id) AS tarjih
           FROM narrator_candidates c LEFT JOIN narrators n ON n.id = c.other_id WHERE c.narrator_id = ?`,
          [canon],
        );
      } catch {
        candRows = await db.getAllAsync(`SELECT other_id, other_name FROM narrator_candidates WHERE narrator_id = ?`, [canon]);
      }
      narrator.candidates = candRows.map((row) => ({
        id: row.other_id,
        name: row.other_name,
        status: row.status ?? undefined,
        resolved: row.resolved ?? undefined,
        tarjih: row.tarjih ?? undefined,
        count: row.count ?? undefined,
      }));
      const noteRow = await db.getFirstAsync<{ note: string }>(`SELECT note FROM narrator_notes WHERE narrator_id = ?`, [canon]);
      narrator.note = noteRow?.note ?? null;
      try {
        const act = await db.getFirstAsync<{ act_lo: number | null; act_hi: number | null }>(`SELECT act_lo, act_hi FROM narrators WHERE id = ?`, [canon]);
        narrator.act_lo = act?.act_lo ?? null;
        narrator.act_hi = act?.act_hi ?? null;
      } catch {
        narrator.act_lo = null;
      }
    } catch {
      narrator.aliases = [];
      narrator.candidates = [];
    }
  }
  return { narrator, relations, excerpts, hadiths };
}

export type NarratorBookCount = { book_id: string; n: number; installed: boolean };
export type StoreHadith = { id: number; book_id: string; volume_label: string; bab_title: string | null; hadith_number: number; snippet: string };

/** How many narrations the narrator has in each book of the library: installed books are counted from their
 *  isnads; books not downloaded from the light index the core keeps for every store book. */
export async function getNarratorBooks(db: SQLiteDatabase, id: number): Promise<NarratorBookCount[]> {
  const canon = await resolveNarratorId(db, id);
  const here = await db.getAllAsync<{ book_id: string; n: number }>(
    `SELECT h.book_id, count(DISTINCT h.id) AS n FROM isnad_tokens t JOIN hadiths h ON h.id = t.hadith_id
     WHERE t.narrator_id = ? AND (t.ambiguous = 0 OR EXISTS (SELECT 1 FROM narrator_candidates c WHERE c.narrator_id = t.narrator_id))
     GROUP BY h.book_id`,
    [canon],
  );
  const rows: NarratorBookCount[] = here.map((r) => ({ ...r, installed: true }));
  const seen = new Set(here.map((r) => r.book_id));
  try {
    const away = await db.getAllAsync<{ book_id: string; n: number }>(
      `SELECT s.book_id, count(*) AS n FROM store_narrations x JOIN store_hadiths s ON s.id = x.hadith_id WHERE x.narrator_id = ? GROUP BY s.book_id`,
      [canon],
    );
    // an installed book has the same narrations in its isnads as in the index, so it is already in `seen`
    for (const r of away) if (!seen.has(r.book_id)) rows.push({ ...r, installed: false });
  } catch {
    // a database without the store index
  }
  return rows.sort((a, b) => (BOOK_BY_ID[a.book_id]?.order ?? 99) - (BOOK_BY_ID[b.book_id]?.order ?? 99));
}

/** The narrator's narrations in one book that is installed (or all installed books when bookId is null). */
export async function getNarratorHadiths(db: SQLiteDatabase, id: number, bookId: string | null, limit = 40): Promise<HadithHit[]> {
  const canon = await resolveNarratorId(db, id);
  return db.getAllAsync<HadithHit>(
    `SELECT DISTINCT ${PAGE_FIELDS.split(", ").map((field) => `h.${field}`).join(", ")}
     FROM isnad_tokens t
     JOIN hadiths h ON h.id = t.hadith_id
     WHERE t.narrator_id = ? AND (t.ambiguous = 0 OR EXISTS (SELECT 1 FROM narrator_candidates c WHERE c.narrator_id = t.narrator_id))
       ${bookId ? "AND h.book_id = ?" : ""}
     ORDER BY h.id
     LIMIT ${Math.max(1, Math.min(200, limit))}`,
    bookId ? [canon, bookId] : [canon],
  );
}

/** The narrator's narrations in a store book that is not downloaded: reference and opening words only. */
export async function getNarratorStoreHadiths(db: SQLiteDatabase, id: number, bookId: string, limit = 12): Promise<StoreHadith[]> {
  const canon = await resolveNarratorId(db, id);
  try {
    return await db.getAllAsync<StoreHadith>(
      `SELECT s.id, s.book_id, s.volume_label, s.bab_title, s.hadith_number, s.snippet
       FROM store_narrations x JOIN store_hadiths s ON s.id = x.hadith_id
       WHERE x.narrator_id = ? AND s.book_id = ? ORDER BY s.id LIMIT ${Math.max(1, Math.min(100, limit))}`,
      [canon, bookId],
    );
  } catch {
    return [];
  }
}

export async function getNarratorsByIds(db: SQLiteDatabase, ids: number[]): Promise<NarratorProfile[]> {
  const clean = ids.filter((id) => Number.isInteger(id)).slice(0, 20);
  if (clean.length === 0) return [];
  const rows = await db.getAllAsync<NarratorProfile>(
    `SELECT id, name_ar, narration_count, rijal_status FROM narrators WHERE is_masum = 0 AND id IN (${clean.map(() => "?").join(",")})`,
    clean,
  );
  const order = new Map(clean.map((id, index) => [id, index]));
  return rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
}

// ---------- reading mode ----------
export const READ_PAGE_SIZE = 8;

export type BookRange = { minId: number; maxId: number; count: number };

export async function getBookRange(db: SQLiteDatabase, bookId: string): Promise<BookRange> {
  const row = await db.getFirstAsync<BookRange>(
    `SELECT min(id) AS minId, max(id) AS maxId, count(*) AS count FROM hadiths WHERE book_id = ?`,
    [bookId],
  );
  return row ?? { minId: 0, maxId: 0, count: 0 };
}

export type ReadingRow = HadithHit & { tokens: IsnadToken[] };

export async function getReadingPage(db: SQLiteDatabase, range: BookRange, page: number): Promise<ReadingRow[]> {
  const start = range.minId + (page - 1) * READ_PAGE_SIZE;
  const end = Math.min(range.maxId, start + READ_PAGE_SIZE - 1);
  return getReadingRange(db, start, end);
}

/** hadiths (with isnad tokens) for an id interval; used by the single-page reader and the two-page flipbook */
export async function getReadingRange(db: SQLiteDatabase, start: number, end: number): Promise<ReadingRow[]> {
  const rows = await db.getAllAsync<HadithHit>(
    `SELECT ${PAGE_FIELDS} FROM hadiths WHERE id BETWEEN ? AND ? ORDER BY id`,
    [start, end],
  );
  const tokens = await db
    .getAllAsync<IsnadToken & { hadith_id: number }>(
      `SELECT t.hadith_id, t.position, t.kind, t.text, t.narrator_id, t.ambiguous, t.candidates,
              mi.rule AS masum_rule, mi.imam_id AS masum_imam, mi.candidates AS masum_cands, mi.mashhur AS masum_mashhur
       FROM isnad_tokens t LEFT JOIN masum_ident mi ON mi.token_id = t.id
       WHERE t.hadith_id BETWEEN ? AND ? ORDER BY t.hadith_id, t.position`,
      [start, end],
    )
    .catch(() =>
      db.getAllAsync<IsnadToken & { hadith_id: number }>(
        `SELECT hadith_id, position, kind, text, narrator_id, ambiguous, candidates FROM isnad_tokens
         WHERE hadith_id BETWEEN ? AND ? ORDER BY hadith_id, position`,
        [start, end],
      ),
    );
  const byId = new Map<number, IsnadToken[]>();
  for (const token of tokens) {
    const list = byId.get(token.hadith_id) ?? [];
    list.push(token);
    byId.set(token.hadith_id, list);
  }
  return rows.map((row) => ({ ...row, tokens: byId.get(row.id) ?? [] }));
}

/** per-hadith lengths and heading changes of a whole book (cheap), used to fit text to printed pages */
export type FlowMeta = { ids: number[]; li: number[]; lb: number[]; fl: number[] };
export async function getFlowMeta(db: SQLiteDatabase, bookId: string): Promise<FlowMeta> {
  const rows = await db.getAllAsync<{ id: number; volume: number; k: string | null; b: string | null; li: number; lb: number }>(
    `SELECT id, volume, kitab_title AS k, bab_title AS b, length(isnad) AS li, length(body) AS lb FROM hadiths WHERE book_id = ? ORDER BY id`,
    [bookId],
  );
  const meta: FlowMeta = { ids: [], li: [], lb: [], fl: [] };
  let pv = -1;
  let pk: string | null = null;
  let pb: string | null = null;
  for (const r of rows) {
    const nv = r.volume !== pv;
    const nk = nv || r.k !== pk;
    const nb = nk || r.b !== pb;
    meta.ids.push(r.id);
    meta.li.push(r.li);
    meta.lb.push(r.lb);
    meta.fl.push((nv ? 1 : 0) | (nk && r.k ? 2 : 0) | (nb && r.b ? 4 : 0));
    pv = r.volume;
    pk = r.k;
    pb = r.b;
  }
  return meta;
}

export async function getFlowSample(db: SQLiteDatabase, bookId: string): Promise<string> {
  const rows = await db.getAllAsync<{ body: string }>(
    // the rijal books keep their entry text in the isnad column (so names are tappable); sample that when there is no body
    `SELECT t AS body FROM (SELECT id, CASE WHEN length(body) > 0 THEN body ELSE isnad END AS t FROM hadiths WHERE book_id = ?)
     WHERE length(t) BETWEEN 150 AND 900 ORDER BY id LIMIT 6 OFFSET 200`,
    [bookId],
  );
  return rows.map((r) => r.body).join(" ");
}

export type TocEntry = { volume: number; volume_label: string; kitab_title: string | null; bab_title: string | null; first_id: number; n: number };

export async function getBookToc(db: SQLiteDatabase, bookId: string): Promise<TocEntry[]> {
  return db.getAllAsync<TocEntry>(
    `SELECT volume, volume_label, kitab_title, bab_title, min(id) AS first_id, count(*) AS n
     FROM hadiths WHERE book_id = ?
     GROUP BY volume, kitab_title, bab_title ORDER BY first_id`,
    [bookId],
  );
}
