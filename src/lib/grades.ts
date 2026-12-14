import { normalizeArabic } from "./arabic";

export type Grading = {
  authorAr: string;
  authorEn?: string;
  /** Arabic title of the book the verdict comes from, e.g. «مرآة العقول». */
  bookAr?: string;
  gradeAr: string;
  /** Arabic volume/page, e.g. «ج 1، ص 25». */
  reference: string;
  source: string;
  /** Link to the hadith on the source site (thaqalayn.com). */
  url?: string;
  notInSahih: boolean;
  /** The scholar's own short comment, quoted verbatim from his book. */
  comment?: string;
  /** Editorial note, e.g. a correction against the printed text. */
  note?: string;
};

export const MUNTAQA_NOTE =
  "رموز صاحب المعالم في «منتقى الجمان»: «صحي» صحيح عند الجميع، و«صحر» صحيح عند المشهور، و«ن» حسن. لم يُدرج فيه إلا ما رآه صحيحاً أو حسناً.";

export function gradingNote(grading: Grading): string | null {
  if (grading.notInSahih) return NOT_IN_SAHIH_NOTE;
  if (grading.bookAr === "منتقى الجمان") return MUNTAQA_NOTE;
  const where = [grading.bookAr, grading.reference].filter(Boolean).join("، ");
  const parts = [where, grading.comment ? `قال: «${grading.comment}»` : "", grading.note ?? ""].filter(Boolean);
  return parts.join("\n") || null;
}

export const NOT_IN_SAHIH_NOTE =
  "لم يدرجه في صحيحه. هذا ليس حكماً بالضعف، بل بيان أنه لم يُخرجه في كتابه.";

const AUTHOR_AR: Record<string, string> = {
  majlisi: "العلامة باقر المجلسي",
  behbudi: "الشيخ باقر البهبودي",
  mohseni: "الشيخ محمد آصف محسني",
  ghaffari: "الشيخ علي أكبر الغفاري",
};

export function isNotInSahih(grade: string): boolean {
  return normalizeArabic(grade).includes("لم يخرجه");
}

function authorKey(name: string): string | null {
  const folded = name.toLowerCase();
  if (folded.includes("majlisi") || name.includes("المجلسي")) return "majlisi";
  if (folded.includes("behbudi") || folded.includes("behboudi") || name.includes("البهبودي")) return "behbudi";
  if (folded.includes("mohseni") || folded.includes("muhsini") || name.includes("محسني") || name.includes("المحسني")) return "mohseni";
  if (folded.includes("ghaffari") || folded.includes("ghifari") || name.includes("الغفاري")) return "ghaffari";
  return null;
}

export function arabicAuthor(nameAr: string, nameEn: string): string {
  if (nameAr && /[\u0600-\u06FF]/.test(nameAr)) return nameAr.trim();
  const key = authorKey(`${nameEn} ${nameAr}`);
  return key ? AUTHOR_AR[key] : nameAr || nameEn;
}

/** ThaqalaynData stores Kafi gradings as HTML strings. */
export function parseHtmlGradings(values: string[]): Grading[] {
  const gradings: Grading[] = [];
  for (const value of values) {
    const plain = value
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const split = plain.split(":");
    if (split.length < 2) continue;
    const authorEn = split[0]?.trim() ?? "";
    const rest = split.slice(1).join(":").trim();
    const dash = rest.split(/\s+-\s+/);
    const gradeAr = (dash[0] ?? "").trim();
    const reference = (dash.slice(1).join(" - ") || "").trim();
    if (!gradeAr) continue;
    gradings.push({
      authorAr: arabicAuthor("", authorEn),
      authorEn,
      gradeAr,
      reference,
      source: "thaqalayn-data",
      notInSahih: isNotInSahih(gradeAr),
    });
  }
  return gradings;
}

export type ApiGrading = {
  author?: { name_ar?: string | null; name_en?: string | null };
  grade_ar?: string | null;
  reference_en?: string | null;
  reference_ar?: string | null;
};

export function fromApiGradings(items: ApiGrading[]): Grading[] {
  const gradings: Grading[] = [];
  for (const item of items) {
    const gradeAr = (item.grade_ar ?? "").replace(/\s+/g, " ").trim();
    if (!gradeAr) continue;
    const authorEn = item.author?.name_en ?? "";
    const authorAr = arabicAuthor(item.author?.name_ar ?? "", authorEn);
    gradings.push({
      authorAr,
      authorEn,
      gradeAr,
      reference: (item.reference_ar || item.reference_en || "").trim(),
      source: "thaqalayn-api",
      notInSahih: isNotInSahih(gradeAr),
    });
  }
  return gradings;
}

export const GRADE_WORDS = [
  "لم يخرجه",
  "ثقة ثقة",
  "ثقة",
  "صحيح الحديث",
  "ضعيف جدا",
  "ضعيف",
  "ضعيفة",
  "ممدوح",
  "غال",
  "غالي",
  "فطحي",
  "واقفي",
  "ناووسي",
  "كيساني",
  "كذاب",
  "وضاع",
  "مجهول",
  "متروك",
  "مخلط",
  "مرتفع",
  "عين",
  "وجه",
];

export type TextSpan = { text: string; hit: boolean };

/** Highlight rijal judgement words. Longer phrases are tried first. */
export function highlightGradeWords(text: string): TextSpan[] {
  const hits: Array<[number, number]> = [];
  for (const word of GRADE_WORDS) {
    let from = 0;
    while (from < text.length) {
      const index = text.indexOf(word, from);
      if (index < 0) break;
      const end = index + word.length;
      const overlaps = hits.some(([start, stop]) => index < stop && end > start);
      if (!overlaps) hits.push([index, end]);
      from = index + word.length;
    }
  }
  hits.sort((a, b) => a[0] - b[0]);
  if (hits.length === 0) return [{ text, hit: false }];
  const spans: TextSpan[] = [];
  let cursor = 0;
  for (const [start, end] of hits) {
    if (start > cursor) spans.push({ text: text.slice(cursor, start), hit: false });
    spans.push({ text: text.slice(start, end), hit: true });
    cursor = end;
  }
  if (cursor < text.length) spans.push({ text: text.slice(cursor), hit: false });
  return spans;
}
