import { isArabicLetter } from "./arabic";

export function findTokenRanges(
  norm: string,
  tokens: string[],
  phrase: boolean,
  partial = false,
): Array<[number, number]> {
  const needles = phrase ? [tokens.join(" ")] : tokens;
  const ranges: Array<[number, number]> = [];

  for (const needle of needles) {
    if (!needle) continue;
    let from = 0;
    while (from <= norm.length - needle.length) {
      const index = norm.indexOf(needle, from);
      if (index < 0) break;
      const before = index === 0 || !isArabicLetter(norm[index - 1] ?? "");
      const afterIndex = index + needle.length;
      const after = afterIndex >= norm.length || !isArabicLetter(norm[afterIndex] ?? "");
      if (partial || (before && after)) ranges.push([index, afterIndex]);
      from = index + Math.max(needle.length, 1);
    }
  }

  ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: Array<[number, number]> = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([range[0], range[1]]);
  }
  return merged;
}
