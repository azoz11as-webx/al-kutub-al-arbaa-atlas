import { isArabicLetter, normalizeArabic } from "./arabic";

const MAX_TOKENS = 12;

export function queryTokens(raw: string): string[] {
  const norm = normalizeArabic(raw);
  const tokens: string[] = [];
  for (const part of norm.split(" ")) {
    if (!part || !isArabicLetter(part[0]!)) continue;
    let token = "";
    for (const char of part) {
      if (isArabicLetter(char)) token += char;
    }
    if (token) tokens.push(token);
    if (tokens.length >= MAX_TOKENS) break;
  }
  return tokens;
}

/** FTS5 MATCH expression. Null when the query has no Arabic words. */
export function toFtsQuery(raw: string, phrase: boolean): string | null {
  const tokens = queryTokens(raw);
  if (tokens.length === 0) return null;
  if (phrase) return `"${tokens.join(" ")}"`;
  return tokens.map((token) => `"${token}"`).join(" ");
}

export const SEARCH_SQL = `
SELECT h.id, h.book_id, h.volume, h.volume_label, h.is_mashyakha,
       h.kitab_title, h.bab_title, h.hadith_number, h.isnad, h.body
FROM hadith_fts
JOIN hadiths h ON h.id = hadith_fts.rowid
WHERE hadith_fts MATCH ?
  AND (? = '' OR h.book_id = ?)
  AND (? = 0 OR h.volume = ?)
ORDER BY rank
LIMIT ? OFFSET ?
`;

export const COUNT_SQL = `
SELECT count(*) AS c
FROM hadith_fts
JOIN hadiths h ON h.id = hadith_fts.rowid
WHERE hadith_fts MATCH ?
  AND (? = '' OR h.book_id = ?)
  AND (? = 0 OR h.volume = ?)
`;

export function likeClause(tokenCount: number): string {
  return Array.from({ length: tokenCount }, () => `AND (' ' || h.norm || ' ') LIKE ?`).join("\n");
}

export function likeSearchSql(tokenCount: number): string {
  return `
SELECT h.id, h.book_id, h.volume, h.volume_label, h.is_mashyakha,
       h.kitab_title, h.bab_title, h.hadith_number, h.isnad, h.body
FROM hadiths h
WHERE (? = '' OR h.book_id = ?)
  AND (? = 0 OR h.volume = ?)
  ${likeClause(tokenCount)}
ORDER BY h.id
LIMIT ? OFFSET ?
`;
}

export function likeCountSql(tokenCount: number): string {
  return `
SELECT count(*) AS c
FROM hadiths h
WHERE (? = '' OR h.book_id = ?)
  AND (? = 0 OR h.volume = ?)
  ${likeClause(tokenCount)}
`;
}

/** Whole-token LIKE pattern. Tokens are Arabic letters only, so % and _ are safe. */
export function likePattern(tokens: string[], phrase: boolean): string[] {
  if (phrase) return [`% ${tokens.join(" ")} %`];
  return tokens.map((token) => `% ${token} %`);
}

// ---------- advanced search (isnad / matn scope, any word, partial words, grading, narrator) ----------
export type SearchScope = "all" | "isnad" | "matn";
export type MatchMode = "all" | "any" | "phrase";
export type AdvancedFilters = {
  scope: SearchScope;
  match: MatchMode;
  /** Match inside words too (with و، ف، ب، ل، ال… attached, or a longer form). */
  partial: boolean;
  bookId: string | null;
  volume: number | null;
  /** Bit set of grading classes; 0 = any. */
  gradeMask: number;
  narratorId: number | null;
};

/** Grading classes stored in hadiths.grade_mask by scripts/augment-db.py. */
export const GRADE_CLASSES: Array<{ bit: number; label: string }> = [
  { bit: 1, label: "صحيح" },
  { bit: 2, label: "حسن" },
  { bit: 4, label: "موثّق" },
  { bit: 8, label: "معتبر" },
  { bit: 16, label: "ضعيف" },
  { bit: 32, label: "مجهول" },
  { bit: 64, label: "مرسل/مرفوع" },
];

const PROCLITICS = ["", "و", "ف", "ب", "ل", "ك", "ال", "وال", "فال", "بال", "كال", "لل", "ولل", "وب", "ول", "فب", "فل"];

/** FTS5 expression for native builds (expo-sqlite ships FTS5). */
export function advancedFtsQuery(tokens: string[], f: AdvancedFilters): string | null {
  if (tokens.length === 0) return null;
  let expr: string;
  if (f.match === "phrase") {
    expr = `"${tokens.join(" ")}"`;
  } else {
    const groups = tokens.map((t) =>
      f.partial ? `(${PROCLITICS.map((p) => `"${p}${t}" *`).join(" OR ")})` : `"${t}"`,
    );
    expr = groups.join(f.match === "any" ? " OR " : " AND ");
  }
  if (f.scope === "isnad") return `{isnad_norm} : (${expr})`;
  if (f.scope === "matn") return `{body_norm} : (${expr})`;
  return expr;
}

/** The searched text for the LIKE engine (web: wa-sqlite has no FTS5). */
function likeField(scope: SearchScope): string {
  if (scope === "isnad") return `(' ' || h.isnad_norm || ' ')`;
  if (scope === "matn") return `(' ' || h.body_norm || ' ')`;
  return `(' ' || h.isnad_norm || ' ' || h.body_norm || ' ' || h.norm || ' ')`;
}

/** WHERE clause + params for the LIKE engine's text part. */
export function likeTextClause(tokens: string[], f: AdvancedFilters): { sql: string; params: string[] } {
  if (tokens.length === 0) return { sql: "", params: [] };
  const field = likeField(f.scope);
  const wrap = (needle: string) => (f.partial ? `%${needle}%` : `% ${needle} %`);
  if (f.match === "phrase") return { sql: `AND ${field} LIKE ?`, params: [wrap(tokens.join(" "))] };
  const parts = tokens.map(() => `${field} LIKE ?`);
  return {
    sql: `AND (${parts.join(f.match === "any" ? " OR " : " AND ")})`,
    params: tokens.map(wrap),
  };
}

/** Book / volume / grading / narrator filters, shared by both engines. */
export function filterClause(f: AdvancedFilters, withBook: boolean): { sql: string; params: Array<string | number> } {
  const sql: string[] = [];
  const params: Array<string | number> = [];
  if (withBook && f.bookId) {
    sql.push("AND h.book_id = ?");
    params.push(f.bookId);
    if (f.volume) {
      sql.push("AND h.volume = ?");
      params.push(f.volume);
    }
  }
  if (f.gradeMask) {
    sql.push("AND (h.grade_mask & ?) != 0");
    params.push(f.gradeMask);
  }
  if (f.narratorId) {
    sql.push("AND h.id IN (SELECT hadith_id FROM isnad_tokens WHERE narrator_id = ? AND ambiguous = 0)");
    params.push(f.narratorId);
  }
  return { sql: sql.join("\n  "), params };
}
