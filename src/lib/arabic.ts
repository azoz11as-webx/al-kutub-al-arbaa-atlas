/** Arabic diacritics, Quranic annotation marks, and superscript alef. */
const HARAKAT =
  /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06DC\u06DF-\u06E4\u06E7\u06E8\u06EA-\u06ED]/;

const BIDI = /[\u200C\u200D\u200E\u200F\u202A-\u202E\uFEFF]/;

function isHarakah(code: number): boolean {
  return (
    (code >= 0x0610 && code <= 0x061a) ||
    (code >= 0x064b && code <= 0x065f) ||
    code === 0x0670 ||
    (code >= 0x06d6 && code <= 0x06dc) ||
    (code >= 0x06df && code <= 0x06e4) ||
    code === 0x06e7 ||
    code === 0x06e8 ||
    (code >= 0x06ea && code <= 0x06ed)
  );
}

function isBidiMark(code: number): boolean {
  return (
    code === 0x200c ||
    code === 0x200d ||
    code === 0x200e ||
    code === 0x200f ||
    (code >= 0x202a && code <= 0x202e) ||
    code === 0xfeff
  );
}

function foldChar(char: string): string {
  switch (char) {
    case "أ":
    case "إ":
    case "آ":
    case "ٱ":
      return "ا";
    case "ى":
      return "ي";
    case "ة":
      return "ه";
    case "ؤ":
      return "و";
    case "ئ":
    case "ی": // Persian yeh, used by some editions (e.g. «أَبِی عَبْدِ اللَّهِ»)
    case "ے":
      return "ي";
    case "ک":
      return "ك";
    case "ۀ":
    case "ہ":
      return "ه";
    case "ٶ":
      return "و";
    default:
      return char;
  }
}

function isSpace(char: string): boolean {
  return char === " " || char === "\n" || char === "\t" || char === "\r" || char === "\u00a0";
}

/**
 * Map every kept character back to its index in the original string.
 * Removals (harakat, tatweel, bidi marks) drop out. Alef, yeh, heh, and
 * hamza-on-carrier folds stay one-to-one so highlights can land on the
 * vocalized text.
 */
export function normalizeWithMap(input: string): { norm: string; map: number[] } {
  const chars: string[] = [];
  const map: number[] = [];

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index]!;
    const code = input.charCodeAt(index);
    if (isHarakah(code) || code === 0x0640) continue;
    // a direction / joiner mark inside a word (شَيْ‏ءٍ) is dropped; between words (verse breaks in some editions) it separates
    if (isBidiMark(code)) {
      let j = index + 1;
      while (j < input.length && isHarakah(input.charCodeAt(j))) j += 1;
      if (input[j] === "ء" || chars.length === 0 || chars[chars.length - 1] === " ") continue;
      chars.push(" ");
      map.push(index);
      continue;
    }

    if (isSpace(char)) {
      if (chars.length > 0 && chars[chars.length - 1] !== " ") {
        chars.push(" ");
        map.push(index);
      }
      continue;
    }

    chars.push(foldChar(char));
    map.push(index);
  }

  while (chars[0] === " ") {
    chars.shift();
    map.shift();
  }
  while (chars[chars.length - 1] === " ") {
    chars.pop();
    map.pop();
  }

  return { norm: chars.join(""), map };
}

/** Strip harakat and tatweel, and fold alef / yeh / teh marbuta / hamza carriers. */
export function normalizeArabic(input: string): string {
  return normalizeWithMap(input).norm;
}

export function isArabicLetter(char: string): boolean {
  return /[\u0621-\u064A]/.test(char);
}

// Keep the regexes referenced so bundlers don't drop the documentation constants.
void HARAKAT;
void BIDI;
