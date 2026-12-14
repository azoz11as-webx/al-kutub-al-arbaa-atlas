import { createElement, useEffect, useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { prepCanvas, useElementSize } from "./canvasKit";
import { FONT_HADITH, FONT_UI, LUXE, TIER_COLORS, TIER_NAMES, fmt, hexA } from "./common";
import { useReducedMotion } from "./motion";
import { cardCornerStyle, revealDockedCard, useDockVizCard, vizInfoCard } from "./vizCard";

export type FpLink = { name: string; kind: "narrator" | "masum"; known: boolean; narratorId: number | null };
export type FpSpoke = { id: number; tier: number; contain: number | null; book: string; bookId: string; num: number };
export type FpData = {
  id: number;
  bookId: string;
  book: string;
  num: number;
  links: FpLink[];
  spokes: FpSpoke[];
  excerpt: string;
};

export const BOOK_FP_COLORS: Record<string, string> = {
  "al-kafi": "#4F8DF5",
  "man-la-yahduruhu-al-faqih": "#46C27A",
  "tahdhib-al-ahkam": "#E9B949",
  "al-istibsar": "#E8705A",
  "wasail-al-shia": "#B58CFF",
  "nahj-al-balagha": "#F4E3B2",
};
const EXTRA = ["#5AD1E6", "#F28CB1", "#A8D86B", "#E8A05A", "#9FA8DA", "#80CBC4", "#FFAB91"];
export function bookColor(id: string) {
  if (BOOK_FP_COLORS[id]) return BOOK_FP_COLORS[id]!;
  let s = 0;
  for (const ch of id) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return EXTRA[s % EXTRA.length]!;
}

type Hit = { kind: "link" | "spoke"; idx: number; x: number; y: number };
/** Above this many parallels the spokes are drawn as thin rays in staggered bands, grouped by book. */
const DENSE_AT = 36;
const BANDS = 3;

/** Radial fingerprint: concentric rings = isnad links (compiler side outside → maʿṣūm inside), spokes = parallels coloured by book, spoke style by tier. */
export function Fingerprint({
  data,
  size,
  onOpenHadith,
  onOpenNarrator,
  compact,
}: {
  data: FpData;
  size: number;
  onOpenHadith?: (id: number) => void;
  onOpenNarrator?: (id: number) => void;
  compact?: boolean;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { w } = useElementSize(wrapRef);
  const W = Math.min(size, w);
  const H = W;
  const [hover, setHover] = useState<Hit | null>(null);
  const [sel, setSel] = useState<Hit | null>(null);
  const hits = useRef<Hit[]>([]);
  const reduced = useReducedMotion();
  const hv = useRef(hover);
  hv.current = hover;
  const sl = useRef(sel);
  sl.current = sel;

  const spokes = useMemo(() => {
    const order: Record<number, number> = { 1: 0, 2: 1, 4: 2, 3: 3 };
    const arr = [...data.spokes].sort((a, b) => (order[a.tier] ?? 9) - (order[b.tier] ?? 9) || a.book.localeCompare(b.book, "ar"));
    if (arr.length <= DENSE_AT) return arr;
    // dense fingerprints: keep each tier together but group by book inside it, so the crowd reads as coloured clusters
    const tiers = [...new Set(arr.map((x) => order[x.tier] ?? 9))].sort((a, b) => a - b);
    const out: FpSpoke[] = [];
    for (const t of tiers) {
      const g = arr.filter((x) => (order[x.tier] ?? 9) === t);
      const books = [...new Set(g.map((x) => x.bookId))];
      books.sort((a, b) => g.filter((x) => x.bookId === b).length - g.filter((x) => x.bookId === a).length);
      for (const b of books) out.push(...g.filter((x) => x.bookId === b));
    }
    return out;
  }, [data]);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const pick = (x: number, y: number) => {
      let best: Hit | null = null;
      let bd = 22;
      for (const h of hits.current) {
        const d = Math.hypot(h.x - x, h.y - y);
        if (d < bd) {
          bd = d;
          best = h;
        }
      }
      return best;
    };
    let downAt: { x: number; y: number } | null = null;
    const rel = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const p = rel(e);
      const f = pick(p.x, p.y);
      setHover(f);
      cv.style.cursor = f ? "pointer" : "default";
    };
    const down = (e: PointerEvent) => {
      downAt = rel(e);
    };
    const up = (e: PointerEvent) => {
      const p = rel(e);
      if (downAt && Math.hypot(p.x - downAt.x, p.y - downAt.y) < 8) {
        const f = pick(p.x, p.y);
        setSel((s) => (s && f && s.kind === f.kind && s.idx === f.idx ? null : f));
        if (!f) setHover(null);
      }
      downAt = null;
    };
    const leave = () => setHover(null);
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerdown", down);
    cv.addEventListener("pointerup", up);
    cv.addEventListener("pointerleave", leave);
    return () => {
      cv.removeEventListener("pointermove", move);
      cv.removeEventListener("pointerdown", down);
      cv.removeEventListener("pointerup", up);
      cv.removeEventListener("pointerleave", leave);
    };
  }, []);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    let raf = 0;
    let firstTs: number | null = null;
    const frame = (now: number) => {
      if (firstTs == null) firstTs = now;
      const el = (now - firstTs) / 1000;
      const enter = reduced ? 1 : Math.min(1, el / 1.5);
      draw(reduced ? 0 : el, 1 - Math.pow(1 - enter, 3));
      raf = requestAnimationFrame(frame);
    };
    const draw = (t: number, enter: number) => {
      const ctx = prepCanvas(cv, W, H);
      if (!ctx) return;
      ctx.clearRect(0, 0, W, H);
      const cx = W / 2;
      const cy = H / 2;
      let R = W / 2 - (compact ? 8 : 14);
      const canvasW = W;
      const bg = ctx.createRadialGradient(cx, cy, 5, cx, cy, R * 1.2);
      bg.addColorStop(0, "rgba(30,48,58,0.9)");
      bg.addColorStop(0.7, "rgba(11,19,26,0.6)");
      bg.addColorStop(1, "rgba(6,9,13,0)");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);
      const newHits: Hit[] = [];
      const focus = hv.current ?? sl.current;
      const L = data.links.length;
      let rCore = R * 0.13;
      let rIn = R * 0.2; // innermost ring
      let rOut = R * 0.62; // outermost ring

      // ----- spokes (parallels), radiating outward from rOut to rim
      const n = spokes.length;
      const a0 = -Math.PI / 2;
      // dense: reserve an outer band for the per-cluster labels so rays never run into them
      // dense: outer margin reserved for cluster labels (top/bottom labels sit there; side labels sit beside the ring)
      let labelRoom = n > DENSE_AT ? Math.max(14, R * 0.16) : 0;
      if (n > DENSE_AT) {
        // Dense rings: decide how much room the labels need BEFORE sizing the ring, and shrink the ring exactly as much as
        // needed (no 0.5 floor: a floor left side labels clamped over the ring on /viz, where the card adds padding).
        const fs0 = Math.max(9, Math.round(R * 0.062));
        const runs0: Array<{ book: string; count: number }> = [];
        for (let i = 0; i < n; i++) {
          const last = runs0[runs0.length - 1];
          if (last && last.book === spokes[i]!.book) last.count++;
          else runs0.push({ book: spokes[i]!.book, count: 1 });
        }
        const big = runs0.filter((x) => x.count >= 3);
        const margin = 6;
        if (big.length) {
          let widest = 0;
          for (const x of big) widest = Math.max(widest, (`${x.book} ${fmt(x.count)}`).length * fs0 * 0.62);
          // side room: from the centre to the canvas edge, minus margins and a gap between ring and label
          const sideAvail = W / 2 - margin - 7 - widest;
          const topAvail = H / 2 - margin - fs0 * 1.6;
          // outer reach of rays is about 0.80 R (rOut 0.62 R + ray span); keep labels beyond it at top/bottom
          const cap = Math.min(sideAvail / 0.62, topAvail / 0.8);
          if (cap < R) {
            const f = Math.max(0.3, cap / R);
            R = R * f;
            rOut = R * 0.62;
            rIn = R * 0.2;
            rCore = R * 0.13;
            labelRoom = Math.max(8, labelRoom * f);
          }
        }
      }
      const canvasH = H;
      // ring spacing computed AFTER any dense shrink so the innermost ring never goes negative
      const ringGap = L > 1 ? (rOut - rIn) / (L - 1) : 0;
      // dense: small angular gaps between book clusters
      const gapAfter = new Set<number>();
      if (n > DENSE_AT) {
        for (let i = 0; i < n; i++) if (spokes[i]!.bookId !== spokes[(i + 1) % n]!.bookId) gapAfter.add(i);
      }
      const gapU = gapAfter.size > 1 && gapAfter.size <= 14 ? 0.7 : 0;
      const units = n + gapU * gapAfter.size;
      const cum: number[] = [];
      {
        let acc = 0;
        for (let i = 0; i < n; i++) {
          cum.push(acc);
          acc += 1 + (gapAfter.has(i) ? gapU : 0);
        }
      }
      spokes.forEach((s, i) => {
        const ang = a0 + ((cum[i]! + 0.5) / Math.max(1, units)) * Math.PI * 2;
        const col = bookColor(s.bookId);
        const tier = s.tier;
        const len = tier === 1 ? 1 : tier === 2 ? 0.86 : tier === 4 ? 0.74 : 0.58;
        const r1 = rOut + 6;
        const span = Math.max(0, R - rOut - (compact ? 14 : 22) - labelRoom) * len;
        // dense: stagger neighbouring rays over BANDS tip radii (tier still sets the longest reach)
        const dense = n > DENSE_AT;
        const stag = dense ? [1, 0.66, 0.84][i % BANDS]! : 1;
        const r2 = r1 + span * stag * enter;
        const x1 = cx + r1 * Math.cos(ang);
        const y1 = cy + r1 * Math.sin(ang);
        const x2 = cx + r2 * Math.cos(ang);
        const y2 = cy + r2 * Math.sin(ang);
        const isF = focus?.kind === "spoke" && focus.idx === i;
        const dim = focus != null && !isF && !(focus.kind === "link");
        ctx.save();
        ctx.globalAlpha = dim ? 0.3 : 1;
        ctx.strokeStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = isF ? 18 : 8;
        const lw = tier === 1 ? 4 : tier === 2 ? 3 : tier === 4 ? 2.2 : 1.6;
        const thin = dense ? Math.max(0.45, Math.min(1, 70 / n)) : 1;
        ctx.lineWidth = lw * thin;
        if (tier === 3) ctx.setLineDash([5, 4]);
        if (tier === 4) ctx.setLineDash([9, 3, 2, 3]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);
        // tip
        const tipR = (tier === 1 ? 5 : 3.6) * (dense ? Math.max(0.45, Math.min(1, 60 / n)) : 1);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(x2, y2, tipR * (isF ? 1.4 : 1), 0, Math.PI * 2);
        ctx.fill();
        // containment: arrow toward the longer riwaya (contain 1 = this is inside the other → arrow outward)
        if (tier === 4) {
          const outward = s.contain === 1;
          const [fx, fy, tx, ty] = outward ? [x1, y1, x2, y2] : [x2, y2, x1, y1];
          const a = Math.atan2(ty - fy, tx - fx);
          const mx = (fx + tx) / 2 + Math.cos(a) * 5;
          const my = (fy + ty) / 2 + Math.sin(a) * 5;
          ctx.fillStyle = "#D9B8EA";
          ctx.beginPath();
          ctx.moveTo(mx, my);
          ctx.lineTo(mx - 8 * Math.cos(a - 0.45), my - 8 * Math.sin(a - 0.45));
          ctx.lineTo(mx - 8 * Math.cos(a + 0.45), my - 8 * Math.sin(a + 0.45));
          ctx.closePath();
          ctx.fill();
        }
        // travelling light along spoke (dense rings: only a few spokes carry light at a time, in a slow sweep)
        const sweep = dense ? Math.floor(t * 6) % n : i;
        const carry = !dense || ((i - sweep + n) % n) < 3 || isF;
        if (!reduced && carry) {
          const u = ((t * 0.4 + i * 0.17) % 1 + 1) % 1;
          const px = x1 + (x2 - x1) * u;
          const py = y1 + (y2 - y1) * u;
          ctx.fillStyle = "rgba(255,250,235,0.9)";
          ctx.beginPath();
          ctx.arc(px, py, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        newHits.push({ kind: "spoke", idx: i, x: x2, y: y2 });
      });

      // dense: one small label per book cluster (book name + count) in the cluster's colour.
      // Side clusters get their label OUTSIDE the ring on the left/right (horizontal, clamped inside the canvas);
      // clusters at the top/bottom get it just beyond the ray tips. Labels never overlap each other or the ring.
      if (n > DENSE_AT && enter > 0.6) {
        const runs: Array<{ bookId: string; book: string; from: number; to: number; count: number }> = [];
        for (let i = 0; i < n; i++) {
          const sp = spokes[i]!;
          const last = runs[runs.length - 1];
          if (last && last.bookId === sp.bookId) {
            last.to = i;
            last.count++;
          } else runs.push({ bookId: sp.bookId, book: sp.book, from: i, to: i, count: 1 });
        }
        const fs = Math.max(9, Math.round(R * 0.062));
        ctx.save();
        ctx.font = `600 ${fs}px ${FONT_UI}`;
        ctx.textBaseline = "middle";
        ctx.direction = "rtl";
        type Box = { x0: number; x1: number; y0: number; y1: number };
        const placedL: Box[] = [];
        const tipMax = rOut + 6 + Math.max(0, R - rOut - (compact ? 14 : 22) - labelRoom);
        for (const run of runs.sort((a, b) => b.count - a.count)) {
          if (run.count < 3) continue;
          const mid = (cum[run.from]! + cum[run.to]! + 1) / 2;
          const ang = a0 + (mid / Math.max(1, units)) * Math.PI * 2;
          const txt = `${run.book} ${fmt(run.count)}`;
          const tw = ctx.measureText(txt).width;
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);
          let bx0: number;
          let bx1: number;
          let ly: number;
          if (Math.abs(ca) >= 0.5) {
            // side: horizontal label outside the ring, anchored on its inner edge toward the ring
            const gap = 7;
            const sideR = Math.max(rOut + 4, tipMax * Math.abs(ca) + 4);
            ly = cy + sideR * sa;
            if (ca > 0) {
              bx0 = cx + (sideR + gap) * Math.abs(ca);
              bx1 = bx0 + tw;
            } else {
              bx1 = cx - (sideR + gap) * Math.abs(ca);
              bx0 = bx1 - tw;
            }
          } else {
            // top/bottom: centred just beyond the ray tips
            const lr = tipMax + fs * 0.9;
            const lx = cx + lr * ca;
            ly = cy + lr * sa;
            bx0 = lx - tw / 2;
            bx1 = lx + tw / 2;
          }
          // keep inside the canvas — but a side label is never pushed inward over the ring; if it doesn't fit, it is skipped
          const isSide = Math.abs(ca) >= 0.5;
          if (isSide && (bx0 < 3 || bx1 > canvasW - 3)) continue;
          if (bx0 < 3) {
            bx1 += 3 - bx0;
            bx0 = 3;
          }
          if (bx1 > canvasW - 3) {
            bx0 -= bx1 - (canvasW - 3);
            bx1 = canvasW - 3;
          }
          ly = Math.max(fs * 0.7 + 2, Math.min(canvasH - fs * 0.7 - 2, ly));
          const box: Box = { x0: bx0 - 3, x1: bx1 + 3, y0: ly - fs * 0.7, y1: ly + fs * 0.7 };
          if (placedL.some((q) => box.x0 < q.x1 && box.x1 > q.x0 && box.y0 < q.y1 && box.y1 > q.y0)) continue;
          placedL.push(box);
          const col = bookColor(run.bookId);
          ctx.textAlign = "left";
          ctx.globalAlpha = Math.min(1, (enter - 0.6) / 0.4) * (focus?.kind === "spoke" ? 0.5 : 1);
          ctx.lineWidth = 3;
          ctx.strokeStyle = "rgba(6,9,13,0.85)";
          ctx.strokeText(txt, bx0, ly);
          ctx.fillStyle = col;
          ctx.shadowColor = col;
          ctx.shadowBlur = 8;
          ctx.fillText(txt, bx0, ly);
          ctx.shadowBlur = 0;
        }
        ctx.restore();
      }

      // ----- rings (isnad links): outer ring = compiler side, inner = nearer the maʿṣūm
      for (let j = 0; j < L; j++) {
        const link = data.links[j]!;
        const rr = Math.max(1, L > 1 ? rOut - j * ringGap : (rIn + rOut) / 2);
        const col = link.kind === "masum" ? "#F2CF6B" : link.known ? "#7BD9BC" : "#9AA39C";
        const isF = focus?.kind === "link" && focus.idx === j;
        const grow = reduced ? 1 : Math.min(1, Math.max(0, enter * 1.4 - j * 0.08));
        ctx.save();
        ctx.globalAlpha = focus?.kind === "spoke" ? 0.55 : 1;
        ctx.strokeStyle = col;
        ctx.shadowColor = col;
        ctx.shadowBlur = isF ? 26 : 12;
        ctx.lineWidth = isF ? 5 : link.kind === "masum" ? 4 : 3;
        if (!link.known) ctx.setLineDash([3, 5]);
        ctx.beginPath();
        ctx.arc(cx, cy, rr, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * grow);
        ctx.stroke();
        ctx.setLineDash([]);
        // node bead on the ring (top), slightly offset per ring
        const ba = -Math.PI / 2 + j * 0.0;
        const bx = cx + rr * Math.cos(ba);
        const by = cy + rr * Math.sin(ba);
        ctx.fillStyle = "#FFFDF3";
        ctx.beginPath();
        ctx.arc(bx, by, isF ? 5.5 : 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        newHits.push({ kind: "link", idx: j, x: bx, y: by });
      }

      // core: the hadith itself
      const coreCol = bookColor(data.bookId);
      const pulse = reduced ? 1 : 0.9 + 0.1 * Math.sin(t * 1.6);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rCore * 2.4 * pulse);
      g.addColorStop(0, hexA(coreCol, 0.85));
      g.addColorStop(0.5, hexA(coreCol, 0.25));
      g.addColorStop(1, hexA(coreCol, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, rCore * 2.4 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = coreCol;
      ctx.beginPath();
      ctx.arc(cx, cy, rCore * 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,253,243,0.95)";
      ctx.beginPath();
      ctx.arc(cx, cy, rCore * 0.32, 0, Math.PI * 2);
      ctx.fill();
      hits.current = newHits;
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [W, H, data, spokes, reduced, compact]);

  const focus = hover ?? sel;
  let cardData: { title: string; sub: string; action?: { label: string; go: () => void } } | null = null;
  if (focus?.kind === "spoke" && spokes[focus.idx]) {
    const s = spokes[focus.idx]!;
    const tier = s.tier === 4 ? (s.contain === 1 ? "موضع شاهد: هذا الحديث داخل تلك الرواية الأطول" : "موضع شاهد: تلك الرواية الأقصر داخل هذا الحديث") : TIER_NAMES[s.tier] ?? "";
    cardData = { title: `${s.book} ${s.num}`, sub: tier, action: onOpenHadith ? { label: "افتح النظير ←", go: () => onOpenHadith(s.id) } : undefined };
  } else if (focus?.kind === "link" && data.links[focus.idx]) {
    const l = data.links[focus.idx]!;
    const pos = `${focus.idx + 1} من ${data.links.length}`;
    cardData = {
      title: l.name,
      sub: `${l.kind === "masum" ? "المعصوم" : l.known ? "راوٍ" : "اسم لم يُميَّز"} · الحلقة ${pos} من جهة المصنِّف`,
      action: onOpenNarrator && l.narratorId && l.known ? { label: "افتح صفحة الراوي ←", go: () => onOpenNarrator(l.narratorId!) } : undefined,
    };
  }
  const dock = useDockVizCard(W);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const closeCard = () => {
    setSel(null);
    setHover(null);
  };
  useEffect(() => {
    if (!dock || sel == null) return;
    const id = requestAnimationFrame(() => revealDockedCard(wrapRef.current, cardRef.current));
    return () => cancelAnimationFrame(id);
  }, [dock, sel]);
  const card = cardData
    ? vizInfoCard({
        dock,
        showClose: sel != null,
        onClose: closeCard,
        cardRef,
        overlayStyle: {
          maxWidth: "94%",
          textAlign: "center",
          ...(focus ? cardCornerStyle(focus.x, focus.y, W, H) : { position: "absolute", bottom: 6, left: "50%", transform: "translateX(-50%)" }),
        },
        extraStyle: dock ? { textAlign: "center" } : undefined,
        children: [
          createElement("div", { key: "t", style: { fontSize: 15, fontWeight: 600, color: LUXE.goldSoft } }, cardData.title),
          createElement("div", { key: "s", style: { fontSize: 12, color: LUXE.muted, marginTop: 2 } }, cardData.sub),
          cardData.action && sel
            ? createElement(
                "button",
                { key: "a", onClick: cardData.action.go, style: { marginTop: 6, background: "transparent", border: `1px solid ${LUXE.gold}`, color: LUXE.gold, borderRadius: 999, padding: "4px 12px", fontFamily: FONT_UI, fontSize: 12, cursor: "pointer" } },
                cardData.action.label,
              )
            : null,
        ],
      })
    : null;

  return (
    <View style={{ width: "100%", maxWidth: size, alignSelf: "center" }}>
      <View style={{ width: "100%", aspectRatio: 1 }}>
        {createElement(
          "div",
          { ref: wrapRef, style: { position: "relative", width: "100%", height: "100%", touchAction: "pan-y" } },
          createElement("canvas", { ref: canvasRef, style: { width: "100%", height: "100%", display: "block" }, "aria-label": `بصمة الحديث ${data.book} ${data.num}` }),
          !dock ? card : null,
        )}
      </View>
      {dock ? card : null}
    </View>
  );
}

export const fpFonts = { FONT_HADITH, fmt };
