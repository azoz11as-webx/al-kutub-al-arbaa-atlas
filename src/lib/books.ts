export type BookId =
  | "rijal-al-najashi"
  | "fihrist-al-tusi"
  | "rijal-al-kashshi"
  | "al-kafi"
  | "man-la-yahduruhu-al-faqih"
  | "tahdhib-al-ahkam"
  | "al-istibsar"
  | "al-amali-saduq"
  | "al-khisal"
  | "al-tawhid"
  | "uyun-akhbar-al-rida"
  | "kamal-al-din"
  | "maani-al-akhbar"
  | "thawab-al-amal"
  | "fadail-al-ashhur"
  | "fadail-al-shia"
  | "sifat-al-shia"
  | "al-mumin"
  | "al-zuhd"
  | "al-imama-wal-tabsira"
  | "kamil-al-ziyarat"
  | "ghayba-numani"
  | "al-amali-mufid"
  | "ghayba-tusi"
  | "nahj-al-balagha"
  | "al-mahasin"
  | "qurb-al-isnad"
  | "cilal-al-sharai"
  | "basair-al-darajat"
  | "tafsir-al-ayyashi"
  | "al-amali-tusi"
  | "kitab-sulaym"
  | "masail-ali-bin-jafar"
  | "al-ikhtisas"
  | "tuhaf-al-uqul"
  | "tafsir-al-qummi"
  | "wasail-al-shia"
  | "tafsir-furat"
  | "tafsir-askari"
  | "nur-al-thaqalayn"
  | "al-jafariyyat"
  | "nawadir-ashari"
  | "al-tamhis"
  | "dalail-al-imama"
  | "al-sahifa-al-sajjadiyya";

export type BookGroup = "arbaa" | "saduq" | "other" | "rijal";

export type BookMeta = {
  id: BookId;
  title: string;
  short: string;
  author: string;
  order: number;
  /** Shelf: the Four Books, al-Saduq's other books, or the other hadith books. */
  group: BookGroup;
  /** Accent used for chips and book cards. */
  color: string;
  colorDark: string;
};

export const BOOKS: BookMeta[] = [
  {
    id: "al-kafi",
    title: "الكافي",
    short: "الكافي",
    author: "الشيخ الكليني",
    order: 1,
    group: "arbaa",
    color: "#0E6B56",
    colorDark: "#7DDEC0",
  },
  {
    id: "man-la-yahduruhu-al-faqih",
    title: "من لا يحضره الفقيه",
    short: "الفقيه",
    author: "الشيخ الصدوق",
    order: 2,
    group: "arbaa",
    color: "#1E4D8C",
    colorDark: "#9EC0F5",
  },
  {
    id: "tahdhib-al-ahkam",
    title: "تهذيب الأحكام",
    short: "التهذيب",
    author: "الشيخ الطوسي",
    order: 3,
    group: "arbaa",
    color: "#8A3E2A",
    colorDark: "#F0B09A",
  },
  {
    id: "al-istibsar",
    title: "الاستبصار",
    short: "الاستبصار",
    author: "الشيخ الطوسي",
    order: 4,
    group: "arbaa",
    color: "#5C3D8F",
    colorDark: "#D2C0F5",
  },
  {
    id: "al-amali-saduq",
    title: "أمالي الصدوق",
    short: "أمالي الصدوق",
    author: "الشيخ الصدوق",
    order: 5,
    group: "saduq",
    color: "#2F6B3A",
    colorDark: "#A1BCA6",
  },
  {
    id: "al-khisal",
    title: "الخصال",
    short: "الخصال",
    author: "الشيخ الصدوق",
    order: 6,
    group: "saduq",
    color: "#7A4E12",
    colorDark: "#C3AF94",
  },
  {
    id: "al-tawhid",
    title: "التوحيد",
    short: "التوحيد",
    author: "الشيخ الصدوق",
    order: 7,
    group: "saduq",
    color: "#215E7A",
    colorDark: "#9BB6C3",
  },
  {
    id: "uyun-akhbar-al-rida",
    title: "عيون أخبار الرضا",
    short: "العيون",
    author: "الشيخ الصدوق",
    order: 8,
    group: "saduq",
    color: "#6B2F5C",
    colorDark: "#BCA1B5",
  },
  {
    id: "kamal-al-din",
    title: "كمال الدين وتمام النعمة",
    short: "كمال الدين",
    author: "الشيخ الصدوق",
    order: 9,
    group: "saduq",
    color: "#3F5A1E",
    colorDark: "#A8B499",
  },
  {
    id: "maani-al-akhbar",
    title: "معاني الأخبار",
    short: "المعاني",
    author: "الشيخ الصدوق",
    order: 10,
    group: "saduq",
    color: "#8A5A2A",
    colorDark: "#CAB49F",
  },
  {
    id: "thawab-al-amal",
    title: "ثواب الأعمال وعقاب الأعمال",
    short: "ثواب الأعمال",
    author: "الشيخ الصدوق",
    order: 11,
    group: "saduq",
    color: "#1F5C5C",
    colorDark: "#9AB5B5",
  },
  {
    id: "fadail-al-ashhur",
    title: "فضائل الأشهر الثلاثة",
    short: "فضائل الأشهر",
    author: "الشيخ الصدوق",
    order: 12,
    group: "saduq",
    color: "#6A3A1A",
    colorDark: "#BBA697",
  },
  {
    id: "fadail-al-shia",
    title: "فضائل الشيعة",
    short: "فضائل الشيعة",
    author: "الشيخ الصدوق",
    order: 13,
    group: "saduq",
    color: "#3C4E8C",
    colorDark: "#A7AFCB",
  },
  {
    id: "sifat-al-shia",
    title: "صفات الشيعة",
    short: "صفات الشيعة",
    author: "الشيخ الصدوق",
    order: 14,
    group: "saduq",
    color: "#5A5A2A",
    colorDark: "#B4B49F",
  },
  {
    id: "al-mumin",
    title: "كتاب المؤمن",
    short: "المؤمن",
    author: "الحسين بن سعيد الأهوازي",
    order: 15,
    group: "other",
    color: "#4B3A6B",
    colorDark: "#AEA6BC",
  },
  {
    id: "al-zuhd",
    title: "كتاب الزهد",
    short: "الزهد",
    author: "الحسين بن سعيد الأهوازي",
    order: 16,
    group: "other",
    color: "#2E5E46",
    colorDark: "#A0B6AB",
  },
  {
    id: "al-imama-wal-tabsira",
    title: "الإمامة والتبصرة من الحيرة",
    short: "الإمامة والتبصرة",
    author: "علي بن بابويه القمي",
    order: 17,
    group: "other",
    color: "#7A3030",
    colorDark: "#C3A1A1",
  },
  {
    id: "kamil-al-ziyarat",
    title: "كامل الزيارات",
    short: "كامل الزيارات",
    author: "ابن قولويه القمي",
    order: 18,
    group: "other",
    color: "#5C4A1E",
    colorDark: "#B5AD99",
  },
  {
    id: "ghayba-numani",
    title: "غيبة النعماني",
    short: "غيبة النعماني",
    author: "ابن أبي زينب النعماني",
    order: 19,
    group: "other",
    color: "#2A4F6B",
    colorDark: "#9FAFBC",
  },
  {
    id: "al-amali-mufid",
    title: "أمالي المفيد",
    short: "أمالي المفيد",
    author: "الشيخ المفيد",
    order: 20,
    group: "other",
    color: "#5E3A6B",
    colorDark: "#B6A6BC",
  },
  {
    id: "ghayba-tusi",
    title: "غيبة الطوسي",
    short: "غيبة الطوسي",
    author: "الشيخ الطوسي",
    order: 21,
    group: "other",
    color: "#3A5A6B",
    colorDark: "#A6B4BC",
  },
  {
    id: "nahj-al-balagha",
    title: "نهج البلاغة",
    short: "نهج البلاغة",
    author: "الشريف الرضي",
    order: 22,
    group: "other",
    color: "#6B5A2A",
    colorDark: "#BCB49F",
  },
  {
    id: "al-mahasin",
    title: "المحاسن",
    short: "المحاسن",
    author: "أحمد بن محمد بن خالد البرقي",
    order: 23,
    group: "other",
    color: "#5A3A1E",
    colorDark: "#B9A796",
  },
  {
    id: "qurb-al-isnad",
    title: "قرب الإسناد",
    short: "قرب الإسناد",
    author: "عبد الله بن جعفر الحميري",
    order: 24,
    group: "other",
    color: "#2E4A3A",
    colorDark: "#A1B3A8",
  },
  {
    id: "cilal-al-sharai",
    title: "علل الشرائع",
    short: "علل الشرائع",
    author: "الشيخ الصدوق",
    order: 25,
    group: "saduq",
    color: "#4A2E5A",
    colorDark: "#AFA1B9",
  },
  {
    id: "basair-al-darajat",
    title: "بصائر الدرجات",
    short: "بصائر الدرجات",
    author: "محمد بن الحسن الصفار",
    order: 26,
    group: "other",
    color: "#1E4A5A",
    colorDark: "#96ADB9",
  },
  {
    id: "tafsir-al-ayyashi",
    title: "تفسير العياشي",
    short: "تفسير العياشي",
    author: "محمد بن مسعود العياشي",
    order: 27,
    group: "other",
    color: "#5A1E2E",
    colorDark: "#B996A0",
  },
  {
    id: "al-amali-tusi",
    title: "الأمالي",
    short: "أمالي الطوسي",
    author: "الشيخ الطوسي",
    order: 28,
    group: "other",
    color: "#3A4A1E",
    colorDark: "#A9B396",
  },
  {
    id: "kitab-sulaym",
    title: "كتاب سليم بن قيس",
    short: "كتاب سليم بن قيس",
    author: "سليم بن قيس الهلالي",
    order: 29,
    group: "other",
    color: "#5A4A2E",
    colorDark: "#B9AFA0",
  },
  {
    id: "masail-ali-bin-jafar",
    title: "مسائل علي بن جعفر",
    short: "مسائل علي بن جعفر",
    author: "علي بن جعفر العريضي",
    order: 30,
    group: "other",
    color: "#2E3A5A",
    colorDark: "#A0A8B9",
  },
  {
    id: "al-ikhtisas",
    title: "الاختصاص",
    short: "الاختصاص",
    author: "الشيخ المفيد",
    order: 31,
    group: "other",
    color: "#4A1E1E",
    colorDark: "#B39696",
  },
  {
    id: "tuhaf-al-uqul",
    title: "تحف العقول",
    short: "تحف العقول",
    author: "ابن شعبة الحراني",
    order: 32,
    group: "other",
    color: "#1E5A4A",
    colorDark: "#96B9AF",
  },
  {
    id: "tafsir-al-qummi",
    title: "تفسير القمي",
    short: "تفسير القمي",
    author: "علي بن إبراهيم القمي",
    order: 33,
    group: "other",
    color: "#5A2E4A",
    colorDark: "#B9A0B0",
  },
  {
    id: "wasail-al-shia",
    title: "وسائل الشيعة",
    short: "وسائل الشيعة",
    author: "الحر العاملي",
    order: 34,
    group: "other",
    color: "#3E4A6E",
    colorDark: "#A7B0CC",
  },
  {
    id: "tafsir-furat",
    title: "تفسير فرات الكوفي",
    short: "تفسير فرات",
    author: "فرات بن إبراهيم الكوفي",
    order: 35,
    group: "other",
    color: "#4E5A2E",
    colorDark: "#B0B996",
  },
  {
    id: "tafsir-askari",
    title: "التفسير المنسوب إلى الإمام العسكري (ع)",
    short: "تفسير العسكري",
    author: "منسوب إلى الإمام الحسن العسكري (ع)",
    order: 36,
    group: "other",
    color: "#2E5A55",
    colorDark: "#96B9B4",
  },
  {
    id: "nur-al-thaqalayn",
    title: "تفسير نور الثقلين",
    short: "نور الثقلين",
    author: "عبد علي بن جمعة العروسي الحويزي",
    order: 37,
    group: "other",
    color: "#6E4A2E",
    colorDark: "#CCB09A",
  },
  {
    id: "al-jafariyyat",
    title: "الجعفريات (الأشعثيات)",
    short: "الجعفريات",
    author: "محمد بن محمد بن الأشعث الكوفي (راويها)",
    order: 38,
    group: "other",
    color: "#5A3E2E",
    colorDark: "#C2AA98",
  },
  {
    id: "nawadir-ashari",
    title: "النوادر",
    short: "نوادر الأشعري",
    author: "أحمد بن محمد بن عيسى الأشعري (المنسوب إليه)",
    order: 39,
    group: "other",
    color: "#2E4A5A",
    colorDark: "#98B2C2",
  },
  {
    id: "al-tamhis",
    title: "التمحيص",
    short: "التمحيص",
    author: "محمد بن همام الإسكافي (المنسوب إليه)",
    order: 40,
    group: "other",
    color: "#4A2E5A",
    colorDark: "#B298C2",
  },
  {
    id: "dalail-al-imama",
    title: "دلائل الإمامة",
    short: "دلائل الإمامة",
    author: "محمد بن جرير بن رستم الطبري (الصغير)",
    order: 41,
    group: "other",
    color: "#5A4E2E",
    colorDark: "#C2B698",
  },
  {
    id: "al-sahifa-al-sajjadiyya",
    title: "الصحيفة السجادية",
    short: "الصحيفة السجادية",
    author: "الإمام علي بن الحسين السجاد (ع)",
    order: 42,
    group: "other",
    color: "#2E5A3E",
    colorDark: "#98C2A8",
  },
  // the rijal books ship with the app (core), read in their original entry order
  {
    id: "rijal-al-najashi",
    title: "رجال النجاشي",
    short: "النجاشي",
    author: "أبو العباس النجاشي",
    order: 101,
    group: "rijal",
    color: "#4B3B6B",
    colorDark: "#B0A6C4",
  },
  {
    id: "fihrist-al-tusi",
    title: "الفهرست",
    short: "الفهرست",
    author: "الشيخ الطوسي",
    order: 102,
    group: "rijal",
    color: "#5A2218",
    colorDark: "#C4A69F",
  },
  {
    id: "rijal-al-kashshi",
    title: "رجال الكشي",
    short: "الكشي",
    author: "أبو عمرو الكشي",
    order: 103,
    group: "rijal",
    color: "#14404B",
    colorDark: "#9FBAC1",
  },
];

export const BOOK_GROUPS: { id: BookGroup; title: string }[] = [
  { id: "arbaa", title: "الكتب الأربعة" },
  { id: "saduq", title: "سائر كتب الشيخ الصدوق" },
  { id: "other", title: "سائر كتب الحديث" },
  { id: "rijal", title: "كتب الرجال" },
];

export const BOOK_BY_ID: Record<string, BookMeta> = Object.fromEntries(
  BOOKS.map((book) => [book.id, book]),
);

const ORDINALS: Record<number, string> = {
  1: "الأول",
  2: "الثاني",
  3: "الثالث",
  4: "الرابع",
  5: "الخامس",
  6: "السادس",
  7: "السابع",
  8: "الثامن",
  9: "التاسع",
  10: "العاشر",
};

export function hasArabic(value: string): boolean {
  return /[\u0600-\u06FF]/.test(value);
}

export function cleanTitle(value: string): string {
  return value
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/[\u200c\u200d\u200e\u200f\u202a-\u202e\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\d+\s*[-–—.:]\s*/, "");
}

function isGenericVolume(title: string): boolean {
  return /^(?:الجزء|المجلد)\s*[\d٠-٩]+$/.test(title);
}

export function volumeLabel(
  bookId: string,
  volume: number,
  sourceTitle: string | null,
): { label: string; mashyakha: boolean } {
  if (bookId === "man-la-yahduruhu-al-faqih" && volume === 5) {
    return { label: "المشيخة", mashyakha: true };
  }
  if (sourceTitle && hasArabic(sourceTitle) && !isGenericVolume(sourceTitle)) {
    return { label: sourceTitle, mashyakha: false };
  }
  const ordinal = ORDINALS[volume] ?? String(volume);
  return { label: `الجزء ${ordinal}`, mashyakha: false };
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat("ar-u-nu-latn").format(value);
}

/** The Four Books and the rijal books ship with the app; every other book is an optional download from the in-app store. */
export function isCoreBook(bookId: string): boolean {
  const group = BOOK_BY_ID[bookId as BookId]?.group;
  return group === "arbaa" || group === "rijal";
}
