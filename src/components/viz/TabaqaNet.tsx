import { useEffect, useRef } from "react";
import { prepCanvas } from "./canvasKit";
import { INK, layerColor, type NetNode } from "./tabaqaKit";

/** t742: tabaqa-ring network (canvas). Rings = scheme layers; node on the ring of its first stated layer; outer grey band
 *  = tabaqa not stated. Edge level-of-detail: strongest links first, more as you zoom; links bundled toward the centre;
 *  focus = his shaykhs (gold) and students (green) bright, everything else dimmed. Labels: top / hovered / focused only,
 *  with collision avoidance. */
const FONT = "Amiri, 'Noto Naskh Arabic', serif";
export type NetProps = {
  nodes: NetNode[]; edges: [number, number, number][]; layers: { layer: number; short: string }[]; unstated: number;
  visible: Set<number>; focus: number | null; onFocus: (id: number | null) => void; onHover: (h: { x: number; y: number; n: NetNode } | null) => void;
  glide: { id: number; t: number } | null; selLayers: Set<number>; testId?: string; reduced: boolean;
};
export function TabaqaNet(p: NetProps) {
  const wrap = useRef<HTMLDivElement | null>(null); const cvRef = useRef<HTMLCanvasElement | null>(null);
  const P = useRef(p); P.current = p;
  const view = useRef({ k: 0.85, x: 0, y: 0, rot: -0.6 }); const anim = useRef<{ from: { k: number; x: number; y: number; rot: number }; to: { k: number; x: number; y: number; rot: number }; t0: number; dur: number } | null>(null);
  const size = useRef({ w: 800, h: 600 });
  const geomRef = useRef<(n: NetNode) => { x: number; y: number; s: number }>(() => ({ x: 0, y: 0, s: 1 }));
  useEffect(() => { anim.current = { from: { ...view.current }, to: { k: 1, x: 0, y: 0, rot: 0 }, t0: performance.now() + 200, dur: 2200 }; }, []);
  useEffect(() => {
    if (!p.glide) return; const n = p.nodes.find((x) => x.id === p.glide!.id); if (!n) return;
    const g = geomRef.current(n); const { w, h } = size.current; const k = 2.6;
    anim.current = { from: { ...view.current }, to: { k, x: -(g.x - w / 2) * k, y: -(g.y - h / 2) * k, rot: view.current.rot }, t0: performance.now(), dur: 1200 };
  }, [p.glide]);
  useEffect(() => {
    const cv = cvRef.current, el = wrap.current; if (!cv || !el) return;
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); size.current = { w: Math.max(200, r.width), h: Math.max(200, r.height) }; }); ro.observe(el);
    let raf = 0, alive = true; const t0 = performance.now();
    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const draw = () => {
      if (!alive) return; const { w: W, h: H } = size.current; const pr = P.current; const ctx = prepCanvas(cv, W, H);
      if (!ctx) { raf = requestAnimationFrame(draw); return; }
      if (anim.current) { const a = anim.current; const k = Math.max(0, Math.min(1, (performance.now() - a.t0) / a.dur)); const e = ease(k);
        view.current = { k: a.from.k + (a.to.k - a.from.k) * e, x: a.from.x + (a.to.x - a.from.x) * e, y: a.from.y + (a.to.y - a.from.y) * e, rot: a.from.rot + (a.to.rot - a.from.rot) * e }; if (k >= 1) anim.current = null; }
      const v = view.current; const L = pr.unstated + 1; const R = Math.min(W, H) * 0.46, r0 = R * 0.08;
      const ringR = (r: number) => (r >= L - 1 ? R : r0 + ((R * 0.86 - r0) * r) / (L - 2));
      const geom = (n: NetNode) => { const rr = ringR(n.r); const a = n.a + v.rot; return { x: W / 2 + (rr * Math.cos(a)) * v.k + v.x, y: H / 2 + (rr * Math.sin(a)) * v.k + v.y, s: (1.3 + Math.sqrt(n.n) * 0.06) * Math.sqrt(v.k) }; };
      geomRef.current = (n) => { const g = geom(n); return { x: (g.x - v.x - W / 2) / v.k + W / 2, y: (g.y - v.y - H / 2) / v.k + H / 2, s: g.s }; };
      const T = (performance.now() - t0) / 1000; const intro = Math.min(1, T / 2.4);
      const bg = ctx.createRadialGradient(W / 2 + v.x, H / 2 + v.y, 10, W / 2 + v.x, H / 2 + v.y, Math.max(11, Math.max(W, H) * 0.75 * v.k)); bg.addColorStop(0, "#16203a"); bg.addColorStop(1, INK.navy0);
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      const cx = W / 2 + v.x, cy = H / 2 + v.y;
      for (let l = 0; l < L; l++) {
        if (l / L > intro * 1.05) break; const rr = ringR(l) * v.k; const sel = pr.selLayers.has(l);
        ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        if (l >= L - 1) { ctx.strokeStyle = "rgba(140,150,165,0.22)"; ctx.lineWidth = 14 * v.k; ctx.stroke(); }
        else { ctx.strokeStyle = sel ? layerColor(l) : "rgba(217,180,90,0.38)"; ctx.lineWidth = sel ? 2.2 : 1; if (!pr.reduced) { ctx.shadowColor = "#D9B45A"; ctx.shadowBlur = sel ? 12 : 4; } ctx.stroke(); ctx.shadowBlur = 0;
          // illuminated ring ornament: small gold dots every 30°
          ctx.fillStyle = "rgba(243,220,154,0.55)"; for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6 + v.rot; ctx.beginPath(); ctx.arc(cx + rr * Math.cos(a), cy + rr * Math.sin(a), 1.4, 0, Math.PI * 2); ctx.fill(); } }
        const lab = l >= L - 1 ? "لم تُذكر طبقته" : pr.layers[l]?.short ?? "";
        ctx.font = "13px " + FONT; ctx.textAlign = "center"; ctx.textBaseline = "middle"; const tw = ctx.measureText(lab).width + 14;
        // label sits ON its ring, fanned around the circle (alternating sides) and turned along the ring, never stacked in the centre
        if (rr > 34) { const a = -Math.PI / 2 + (l % 2 ? 1 : -1) * (0.18 + Math.floor(l / 2) * 0.2) + v.rot * 0;
          ctx.save(); ctx.translate(cx + rr * Math.cos(a), cy + rr * Math.sin(a)); ctx.rotate(a + Math.PI / 2);
          ctx.fillStyle = "rgba(5,7,13,0.82)"; ctx.beginPath(); ctx.roundRect?.(-tw / 2, -10, tw, 20, 10); if (!ctx.roundRect) ctx.rect(-tw / 2, -10, tw, 20); ctx.fill(); ctx.strokeStyle = "rgba(217,180,90,0.55)"; ctx.lineWidth = 0.8; ctx.stroke();
          ctx.fillStyle = l >= L - 1 ? "#a8b0bd" : layerColor(l); ctx.fillText(lab, 0, 1); ctx.restore(); }
      }
      const byId = new Map(pr.nodes.map((n) => [n.id, n])); const pos = new Map<number, { x: number; y: number; s: number }>();
      for (const n of pr.nodes) if (pr.visible.has(n.id)) pos.set(n.id, geom(n));
      const f = pr.focus; const fset = f != null ? new Set<number>([f]) : null;
      if (fset) for (const [a, b] of pr.edges) { if (a === f) fset.add(b); if (b === f) fset.add(a); }
      const maxE = pr.reduced ? 600 : Math.round(900 + 1600 * Math.min(4, v.k));
      ctx.globalCompositeOperation = "lighter";
      let drawnE = 0;
      for (const [a, b, k] of pr.edges) {
        const pa = pos.get(a), pb = pos.get(b); if (!pa || !pb) continue;
        const on = fset ? a === f || b === f : true; if (!on) continue;
        if (!fset && drawnE++ > maxE) break;
        const nb = byId.get(b)!; ctx.strokeStyle = fset ? (a === f ? "rgba(243,220,154,0.9)" : "rgba(95,224,180,0.85)") : layerColor(nb.r) + (k > 80 ? "60" : k > 20 ? "34" : "16");
        ctx.lineWidth = fset ? Math.min(5, 0.8 + Math.log1p(k) * 0.55) : Math.min(2.6, 0.3 + Math.log1p(k) * 0.22);
        const mx = (pa.x + pb.x) / 2, my = (pa.y + pb.y) / 2; ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.quadraticCurveTo(mx + (cx - mx) * 0.45, my + (cy - my) * 0.45, pb.x, pb.y); ctx.stroke();
      }
      ctx.globalCompositeOperation = "source-over";
      for (const n of pr.nodes) {
        const g = pos.get(n.id); if (!g || n.r / L > intro * 1.05) continue; const dim = fset && !fset.has(n.id);
        const col = n.c === "author" ? "#F2A7D8" : n.c === "shaykh" ? "#F2CF6B" : n.r >= L - 1 ? "#8f9bab" : layerColor(n.r);
        ctx.globalAlpha = dim ? 0.08 : 1; const s = g.s * (n.c === "narrator" ? 1 : 1.7);
        if (!pr.reduced && !dim) { const gl = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, Math.max(0.1, s * 4)); gl.addColorStop(0, col + "99"); gl.addColorStop(1, col + "00"); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(g.x, g.y, s * 4, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = col; ctx.beginPath();
        if (n.c === "author") { ctx.save(); ctx.translate(g.x, g.y); ctx.rotate(Math.PI / 4); ctx.fillRect(-s, -s, 2 * s, 2 * s); ctx.restore(); } else { ctx.arc(g.x, g.y, s, 0, Math.PI * 2); ctx.fill(); }
        if (n.c === "shaykh") { ctx.strokeStyle = "#fff6d0"; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.arc(g.x, g.y, s + 2.5, 0, Math.PI * 2); ctx.stroke(); }
      }
      ctx.globalAlpha = 1;
      // labels with collision avoidance: focused network first, else the most-narrating visible nodes; budget grows with zoom
      const cand = (fset ? pr.nodes.filter((n) => fset.has(n.id)) : pr.nodes).filter((n) => pos.has(n.id));
      cand.sort((a, b) => (a.id === f ? -1 : b.id === f ? 1 : b.n - a.n));
      const budget = fset ? 40 : Math.round((W > 900 ? 16 : 8) * v.k * v.k); const boxes: number[][] = []; let shown = 0;
      ctx.font = "15px " + FONT;
      for (const n of cand) {
        if (shown >= budget) break; const g = pos.get(n.id)!; const tw = ctx.measureText(n.name).width + 10; const b = [g.x - tw / 2, g.y - g.s - 22, g.x + tw / 2, g.y - g.s - 4];
        if (b[2] < 0 || b[0] > W || b[3] < 0 || b[1] > H) continue;
        if (boxes.some((o) => !(b[2] < o[0] || b[0] > o[2] || b[3] < o[1] || b[1] > o[3]))) continue; boxes.push(b); shown++;
        ctx.fillStyle = "rgba(5,7,13,0.82)"; ctx.fillRect(b[0], b[1], tw, 18); ctx.fillStyle = n.id === f ? INK.goldHi : "#EFE3C4"; ctx.fillText(n.name, g.x, (b[1] + b[3]) / 2 + 1);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    const pick = (x: number, y: number) => { const pr = P.current; const v = view.current; const { w: W, h: H } = size.current; const L = pr.unstated + 1; const R = Math.min(W, H) * 0.46, r0 = R * 0.08;
      let best: NetNode | null = null, bd = 1e9; for (const n of pr.nodes) { if (!pr.visible.has(n.id)) continue; const rr = n.r >= L - 1 ? R : r0 + ((R * 0.86 - r0) * n.r) / (L - 2); const a = n.a + v.rot; const gx = W / 2 + rr * Math.cos(a) * v.k + v.x, gy = H / 2 + rr * Math.sin(a) * v.k + v.y; const d = Math.hypot(gx - x, gy - y); if (d < bd && d < 12) { bd = d; best = n; } } return best; };
    const pts = new Map<number, { x: number; y: number }>(); let last: { x: number; y: number } | null = null; let moved = false; let pinch: { d: number; k: number } | null = null;
    const rel = (e: PointerEvent | WheelEvent) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const zoomAt = (x: number, y: number, fk: number) => { const v = view.current; const { w: W, h: H } = size.current; const k = Math.max(0.5, Math.min(14, v.k * fk)); const r = k / v.k; view.current = { ...v, k, x: (x - W / 2) - ((x - W / 2) - v.x) * r, y: (y - H / 2) - ((y - H / 2) - v.y) * r }; anim.current = null; };
    const down = (e: PointerEvent) => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, rel(e)); last = rel(e); moved = false; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k: view.current.k }; } };
    const move = (e: PointerEvent) => { const q = rel(e);
      if (!pts.has(e.pointerId)) { const n = pick(q.x, q.y); P.current.onHover(n ? { x: q.x, y: q.y, n } : null); cv.style.cursor = n ? "pointer" : "grab"; return; }
      pts.set(e.pointerId, q);
      if (pts.size === 2 && pinch) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, (pinch.k * d) / pinch.d / view.current.k); moved = true; return; }
      if (last) { const dx = q.x - last.x, dy = q.y - last.y; if (Math.abs(dx) + Math.abs(dy) > 2) moved = true; if (e.shiftKey) view.current = { ...view.current, rot: view.current.rot + dx * 0.005 }; else view.current = { ...view.current, x: view.current.x + dx, y: view.current.y + dy }; anim.current = null; last = q; } };
    const up = (e: PointerEvent) => { const q = rel(e); pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!moved && pts.size === 0) { const n = pick(q.x, q.y); P.current.onFocus(n ? n.id : null); } if (pts.size === 0) last = null; };
    const wheel = (e: WheelEvent) => { e.preventDefault(); const q = rel(e); zoomAt(q.x, q.y, Math.exp(-e.deltaY * 0.0015)); };
    cv.addEventListener("pointerdown", down); cv.addEventListener("pointermove", move); cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up); cv.addEventListener("wheel", wheel, { passive: false });
    cv.addEventListener("pointerleave", () => P.current.onHover(null));
    return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); cv.removeEventListener("pointerdown", down); cv.removeEventListener("pointermove", move); cv.removeEventListener("pointerup", up); cv.removeEventListener("pointercancel", up); cv.removeEventListener("wheel", wheel); };
  }, []);
  return <div ref={wrap} style={{ position: "absolute", inset: 0 }}><canvas ref={cvRef} data-testid={p.testId ?? "sky-net"} style={{ width: "100%", height: "100%", display: "block", touchAction: "none", cursor: "grab" }} /></div>;
}
