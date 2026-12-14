import { normalizeWithMap } from "./arabic";
import { findTokenRanges } from "./ranges";

export type Span = { text: string; hit: boolean };

function spansFromRanges(text: string, ranges: Array<[number, number]>): Span[] {
  if (ranges.length === 0) return text ? [{ text, hit: false }] : [];
  const spans: Span[] = [];
  let cursor = 0;
  for (const [start, end] of ranges) {
    const safeStart = Math.max(0, Math.min(start, text.length));
    const safeEnd = Math.max(safeStart, Math.min(end, text.length));
    if (safeStart > cursor) spans.push({ text: text.slice(cursor, safeStart), hit: false });
    if (safeEnd > safeStart) spans.push({ text: text.slice(safeStart, safeEnd), hit: true });
    cursor = safeEnd;
  }
  if (cursor < text.length) spans.push({ text: text.slice(cursor), hit: false });
  return spans.filter((span) => span.text.length > 0);
}

function originalRanges(
  map: number[],
  ranges: Array<[number, number]>,
  originalLength: number,
): Array<[number, number]> {
  return ranges.map(([start, end]) => {
    const originStart = map[start] ?? 0;
    const originEnd = end < map.length ? (map[end] ?? originalLength) : originalLength;
    return [originStart, originEnd];
  });
}

export function highlightText(original: string, tokens: string[], phrase: boolean, partial = false): Span[] {
  if (!original) return [];
  if (tokens.length === 0) return [{ text: original, hit: false }];
  const { norm, map } = normalizeWithMap(original);
  const ranges = findTokenRanges(norm, tokens, phrase, partial);
  if (ranges.length === 0) return [{ text: original, hit: false }];
  return spansFromRanges(original, originalRanges(map, ranges, original.length));
}

export function makeSnippet(original: string, tokens: string[], phrase: boolean, partial = false): Span[] {
  const trimmed = original.trim();
  if (!trimmed) return [];
  if (tokens.length === 0) {
    const cut = trimmed.slice(0, 180);
    return [{ text: cut + (trimmed.length > 180 ? "…" : ""), hit: false }];
  }

  const { norm, map } = normalizeWithMap(trimmed);
  const ranges = findTokenRanges(norm, tokens, phrase, partial);
  if (ranges.length === 0) {
    const cut = trimmed.slice(0, 180);
    return [{ text: cut + (trimmed.length > 180 ? "…" : ""), hit: false }];
  }

  const [matchStart, matchEnd] = ranges[0]!;
  let windowStart = Math.max(0, matchStart - 64);
  let windowEnd = Math.min(norm.length, matchEnd + 96);
  while (windowStart > 0 && norm[windowStart] !== " ") windowStart -= 1;
  while (windowEnd < norm.length && norm[windowEnd] !== " ") windowEnd += 1;

  const originStart = map[windowStart] ?? 0;
  const originEnd = windowEnd < map.length ? (map[windowEnd] ?? trimmed.length) : trimmed.length;
  const slice = trimmed.slice(originStart, originEnd);
  const local = ranges
    .filter(([start, end]) => end > windowStart && start < windowEnd)
    .map(([start, end]) => {
      const from = Math.max(start, windowStart);
      const to = Math.min(end, windowEnd);
      const localStart = (map[from] ?? originStart) - originStart;
      const localEnd = (to < map.length ? (map[to] ?? originEnd) : originEnd) - originStart;
      return [localStart, localEnd] as [number, number];
    });

  const spans = spansFromRanges(slice, local);
  if (windowStart > 0) spans.unshift({ text: "…", hit: false });
  if (windowEnd < norm.length) spans.push({ text: "…", hit: false });
  return spans;
}
