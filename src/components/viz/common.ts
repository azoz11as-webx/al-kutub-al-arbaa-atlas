/** Shared look for the «تصوّر البيانات» section: a dark luxe stage in the app's green, gold and parchment. */
export const LUXE = {
  bg0: "#06090d",
  bg1: "#0b131a",
  bg2: "#12202a",
  gold: "#D9B45A",
  goldSoft: "#E9D7A3",
  green: "#3F8A67",
  greenGlow: "#7BD9BC",
  parchment: "#EFE6CF",
  muted: "#A9B3AA",
  line: "rgba(217,180,90,0.28)",
  card: "rgba(8,13,18,0.88)",
};

export const TABQA_COLORS = ["#F2CF6B", "#E79B5A", "#6FD3C4", "#7AA7FF"];

export const BOOK_HUES = ["#4F8DF5", "#46C27A", "#E9B949", "#E8705A", "#B58CFF", "#F4E3B2", "#5AD1E6", "#F28CB1", "#A8D86B", "#E8A05A"];

export const TIER_COLORS: Record<number, string> = { 1: "#F2CF6B", 2: "#E9D7A3", 3: "#7FB8A4", 4: "#B77BD1" };
export const TIER_NAMES: Record<number, string> = { 1: "مطابق", 2: "شبه مطابق", 3: "يشترك في مقطع", 4: "موضع شاهد في رواية أطول" };

export const fmt = (n: number) => n.toLocaleString("en-US");

export const FONT_UI = "IBMPlexSansArabic_400Regular, 'IBM Plex Sans Arabic', sans-serif";
export const FONT_HADITH = "Amiri_400Regular, Amiri, serif";

/** Deterministic pseudo-random generator for background dust. */
export function lcg(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function hexA(hex: string, a: number) {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

type Box = { x1: number; y1: number; x2: number; y2: number };
export const overlaps = (a: Box, b: Box) => !(a.x2 < b.x1 || b.x2 < a.x1 || a.y2 < b.y1 || b.y2 < a.y1);

/** Greedy label placement around points (screen coords). Returns the placed labels. */
export function placeLabels(
  items: Array<{ id: number; x: number; y: number; r: number; text: string; size: number; priority: number }>,
  bounds: Box,
  blocked: Box[],
  measure: (text: string, size: number) => number,
  obstacles: Array<{ x: number; y: number; r: number }> = [],
) {
  const placed: Box[] = [...blocked];
  const out: Array<{ id: number; x: number; y: number; text: string; size: number; anchorX: number; anchorY: number; far: boolean }> = [];
  const sorted = [...items].sort((a, b) => b.priority - a.priority);
  for (const it of sorted) {
    const w = measure(it.text, it.size) + 10;
    const h = it.size * 1.45;
    let best: { px: number; py: number; box: Box; rad: number } | null = null;
    let bestScore = Infinity;
    for (let rad = it.r + 8; rad < 240; rad += 10) {
      for (let k = 0; k < 20; k++) {
        const ang = (k / 20) * Math.PI * 2 - Math.PI / 2;
        const px = it.x + Math.cos(ang) * (rad + w / 2 - 4);
        const py = it.y + Math.sin(ang) * (rad + h / 2 - 4);
        const box = { x1: px - w / 2, x2: px + w / 2, y1: py - h / 2, y2: py + h / 2 };
        if (box.x1 < bounds.x1 || box.x2 > bounds.x2 || box.y1 < bounds.y1 || box.y2 > bounds.y2) continue;
        if (placed.some((p) => overlaps(p, box))) continue;
        if (obstacles.some((o) => o.x + o.r > box.x1 && o.x - o.r < box.x2 && o.y + o.r > box.y1 && o.y - o.r < box.y2)) continue;
        if (rad < bestScore) {
          bestScore = rad;
          best = { px, py, box, rad };
        }
      }
      if (best) break;
    }
    if (!best) continue;
    placed.push(best.box);
    out.push({ id: it.id, x: best.px, y: best.py, text: it.text, size: it.size, anchorX: it.x, anchorY: it.y, far: best.rad > it.r + 16 });
  }
  return out;
}
