import { useEffect, useRef } from "react";
import { prepCanvas } from "./canvasKit";
import { INK, KIND_AR, layerColor, type AtlasData, type AtlasNarr } from "./tabaqaKit";

/** t742: the narrators' atlas as a vector, 2.5D canvas map (no tiles): equirectangular Natural Earth land/rivers,
 *  camera with zoom, pan, bearing and pitch; extruded city columns (height = narrators with a STATED place there);
 *  travel arcs that rise between the stated places; narration «light trails» along shaykh-place → student-place links
 *  (isnad_pairs between narrators who both have stated places). Optional geo-anchored network overlay. */
export type Cam = { lon: number; lat: number; z: number; bearing: number; pitch: number };
export type EvSource = { author?: string; title?: string; vol?: string; page?: string; quote?: string; edition_named?: boolean };
export type AtlasEvent = { id: string; title: string; era: number | null; type: string; type_label?: string; date: string | null; date_basis?: string | null; date_source?: string | null; variants?: { date?: string; source?: EvSource }[]; note?: string; layer?: string; layer_label?: string; on?: boolean; imam_role?: string; imam_role_sources?: string[]; riwaya_impact?: string; riwaya_impact_sources?: string[]; riwaya_impact_note?: string; place: string; pname: string | null; lat: number | null; lon: number | null; label: string | null; status: string; sources: { author?: string; title?: string; vol?: string; page?: string; quote?: string; edition_named?: boolean }[] };
export const EVENT_COLOR: Record<string, string> = { repression: "#E0533F", revolt: "#F08A3C", dynasty_ruler: "#8FA8C8", political: "#C7B07A" };
export const EVENT_AR: Record<string, string> = { repression: "تضييق وقمع", revolt: "ثورة", dynasty_ruler: "دولة وحاكم", political: "حدث سياسي" };
export type AtlasProps = {
  data: AtlasData;
  narrators: Set<number> | null; // the visible narrator set (layer / search / lab results); null = all
  layer: number; // −1 all
  mode3d: boolean;
  globe?: boolean; // orthographic globe instead of the tilted plane
  overlayNet: boolean; // narrator-level network drawn on the map
  pairs?: [number, number, number][]; // [student, shaykh, n] for the overlay
  focusNarrator: number | null;
  selPlace: string | null;
  onPlace: (p: string | null) => void;
  onHover: (h: { x: number; y: number; html: string } | null) => void;
  camTarget: { cam: Partial<Cam>; t: number } | null;
  events?: AtlasEvent[];
  orbit: boolean;
  reduced: boolean;
  show?: { places: boolean; travels: boolean; links: boolean; events: boolean };
  testId?: string;
};
const FONT = "Amiri, 'Noto Naskh Arabic', serif";
const D2R = Math.PI / 180;

export function AtlasMap(p: AtlasProps) {
  const wrap = useRef<HTMLDivElement | null>(null);
  const cvRef = useRef<HTMLCanvasElement | null>(null);
  const P = useRef(p); P.current = p;
  const cam = useRef<Cam>({ lon: 47, lat: 30, z: 0.55, bearing: -25, pitch: 62 }); // opening shot: high, wide, tilted
  const anim = useRef<{ from: Cam; to: Cam; t0: number; dur: number } | null>(null);
  const size = useRef({ w: 800, h: 600 });
  useEffect(() => {
    const t = p.camTarget; if (!t) return;
    const to = { ...cam.current, ...t.cam, pitch: t.cam.pitch ?? (P.current.mode3d ? cam.current.pitch || 50 : 0) };
    anim.current = { from: { ...cam.current }, to, t0: performance.now(), dur: 1400 };
  }, [p.camTarget]);
  useEffect(() => { anim.current = { from: { ...cam.current }, to: { ...cam.current, pitch: p.mode3d ? 50 : 0, bearing: p.mode3d ? cam.current.bearing : 0 }, t0: performance.now(), dur: 900 }; }, [p.mode3d]);
  useEffect(() => {
    // opening: glide from the wide tilted shot down onto the Islamic east
    anim.current = { from: { ...cam.current }, to: { lon: 46.5, lat: 30.5, z: 1, bearing: 0, pitch: P.current.mode3d ? (size.current.w < 700 ? 34 : 48) : 0 }, t0: performance.now() + 300, dur: 2600 };
  }, []);

  useEffect(() => {
    const cv = cvRef.current, el = wrap.current; if (!cv || !el) return;
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); size.current = { w: Math.max(200, r.width), h: Math.max(200, r.height) }; });
    ro.observe(el);
    let raf = 0, alive = true;
    let hits: { x: number; y: number; r: number; kind: string; id: string; html: string }[] = [];
    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const draw = () => {
      if (!alive) return;
      const { w: W, h: H } = size.current; const pr = P.current; const d = pr.data;
      const ctx = prepCanvas(cv, W, H); if (!ctx) { raf = requestAnimationFrame(draw); return; }
      const now = performance.now(), T = now / 1000;
      if (anim.current) {
        const a = anim.current; const k = Math.max(0, Math.min(1, (now - a.t0) / a.dur)); const e = ease(k);
        const c: Cam = { lon: a.from.lon + (a.to.lon - a.from.lon) * e, lat: a.from.lat + (a.to.lat - a.from.lat) * e,
          z: a.from.z * Math.pow(a.to.z / a.from.z, e), bearing: a.from.bearing + (a.to.bearing - a.from.bearing) * e, pitch: a.from.pitch + (a.to.pitch - a.from.pitch) * e };
        // fly-to arc: zoom out in the middle of a long flight
        const dist = Math.hypot(a.to.lon - a.from.lon, a.to.lat - a.from.lat);
        if (dist > 3) c.z *= 1 - Math.sin(Math.PI * e) * Math.min(0.45, dist / 40);
        cam.current = c; if (k >= 1) anim.current = null;
      } else if (pr.orbit) cam.current = { ...cam.current, bearing: cam.current.bearing + 0.12 };
      const C = cam.current;
      const bb0 = d.base.bbox; const cosH = Math.cos(((bb0[1] + bb0[3]) / 2) * D2R);
      const base = pr.globe ? Math.min(W / 40, H / 30) * C.z : Math.max(W / ((bb0[2] - bb0[0]) * cosH), H / (bb0[3] - bb0[1])) * (pr.mode3d ? 1.18 : 1.02) * C.z; // px per degree: at z=1 the atlas covers its frame
      const cosL = Math.cos(C.lat * D2R), sb = Math.sin(C.bearing * D2R), cb = Math.cos(C.bearing * D2R);
      const pit = (pr.mode3d ? C.pitch : C.pitch) * D2R, cp = Math.cos(pit), sp = Math.sin(pit);
      const FOC = Math.max(W, H) * 1.3;
      const GR = base * 57.2958 * 0.9;
      const sl0 = Math.sin(C.lat * D2R), cl0 = Math.cos(C.lat * D2R);
      const projG = (lon: number, lat: number, hgt = 0) => {
        const l = (lon - C.lon) * D2R, ph = lat * D2R; const cph = Math.cos(ph), sph = Math.sin(ph);
        const cosc = sl0 * sph + cl0 * cph * Math.cos(l); const R2 = GR + hgt * 0.8;
        let x = R2 * cph * Math.sin(l), y = R2 * (cl0 * sph - sl0 * cph * Math.cos(l));
        const xr = x * cb + y * sb, yr = -x * sb + y * cb;
        return { x: W / 2 + xr, y: H / 2 - yr, f: cosc > 0 ? 1 : 0 };
      };
      const projP = (lon: number, lat: number, hgt = 0) => {
        let x = (lon - C.lon) * cosL * base, y = -(lat - C.lat) * base;
        const xr = x * cb - y * sb, yr = x * sb + y * cb; x = xr; y = yr;
        const depth = y * sp; const f = FOC / (FOC + depth);
        return { x: W / 2 + x * f, y: H * (pr.mode3d ? 0.56 : 0.5) + (y * cp - hgt) * f, f };
      };
      const G = !!pr.globe;
      const proj = G ? projG : projP;
      // atmosphere: night-blue sky above the horizon, tinted by the selected tabaqa
      const tint = pr.layer >= 0 ? layerColor(pr.layer) : "#D9B45A";
      const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, "#03050b"); sky.addColorStop(0.5, INK.navy1); sky.addColorStop(1, "#0d1526");
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
      const halo = ctx.createRadialGradient(W / 2, H * 0.2, 10, W / 2, H * 0.2, W * 0.8); halo.addColorStop(0, tint + "33"); halo.addColorStop(1, tint + "00");
      ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
      const bb = d.base.bbox;
      const quad = [proj(bb[0], bb[1]), proj(bb[2], bb[1]), proj(bb[2], bb[3]), proj(bb[0], bb[3])];
      if (G) {
        const atm = ctx.createRadialGradient(W / 2, H / 2, Math.max(0, GR * 0.95), W / 2, H / 2, Math.max(1, GR * 1.12)); atm.addColorStop(0, tint + "88"); atm.addColorStop(1, tint + "00");
        ctx.fillStyle = atm; ctx.beginPath(); ctx.arc(W / 2, H / 2, GR * 1.12, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(W / 2, H / 2, GR, 0, Math.PI * 2);
      } else {
        ctx.beginPath(); quad.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath();
      }
      const sea = ctx.createLinearGradient(0, quad[3].y, 0, quad[0].y); sea.addColorStop(0, "#7FA3AC"); sea.addColorStop(1, INK.sea);
      ctx.fillStyle = sea; ctx.fill(); ctx.save(); ctx.clip();
      const path = (arr: number[][], close: boolean) => { ctx.beginPath(); for (const r of arr) { let pen = false; for (let i = 0; i < r.length; i += 2) { const q = proj(r[i], r[i + 1]); if (G && !q.f) { pen = false; continue; } pen ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); pen = true; } if (close && !G) ctx.closePath(); } };
      path(d.base.land, true);
      if (pr.mode3d && !pr.reduced) { ctx.save(); ctx.translate(0, 3); ctx.fillStyle = "rgba(60,40,15,0.55)"; ctx.fill("evenodd"); ctx.restore(); path(d.base.land, true); }
      ctx.fillStyle = INK.land; ctx.fill("evenodd"); ctx.strokeStyle = "rgba(90,60,20,0.6)"; ctx.lineWidth = 1; ctx.stroke();
      path(d.base.lakes, true); ctx.fillStyle = INK.sea; ctx.fill();
      path(d.base.rivers, false); ctx.strokeStyle = "rgba(60,110,145,0.8)"; ctx.lineWidth = 1.1; ctx.stroke();
      hits = [];
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      for (const [nm, lon, lat] of d.base.regions) { const q = proj(lon, lat); ctx.font = "italic " + Math.max(11, Math.min(22, 15 * C.z * q.f)) + "px " + FONT; ctx.fillStyle = "rgba(110,72,30,0.55)"; ctx.fillText(nm, q.x, q.y); hits.push({ x: q.x, y: q.y, r: 26, kind: "region", id: nm, html: "إقليم <b>" + nm + "</b> (تسمية جغرافية تاريخية للخريطة فقط)" }); }
      for (const [nm, lon, lat] of d.base.seas) { const q = proj(lon, lat); ctx.font = "italic " + Math.max(10, 13 * C.z * q.f) + "px " + FONT; ctx.fillStyle = "rgba(25,60,90,0.6)"; ctx.fillText(nm, q.x, q.y); }
      ctx.restore();
      if (G) { ctx.beginPath(); ctx.arc(W / 2, H / 2, GR, 0, Math.PI * 2); ctx.strokeStyle = "rgba(217,180,90,0.9)"; ctx.lineWidth = 2; ctx.stroke(); const sh = ctx.createRadialGradient(W / 2 - GR * 0.35, H / 2 - GR * 0.35, GR * 0.2, W / 2, H / 2, GR); sh.addColorStop(0, "rgba(255,255,255,0.08)"); sh.addColorStop(1, "rgba(0,0,20,0.35)"); ctx.fillStyle = sh; ctx.beginPath(); ctx.arc(W / 2, H / 2, GR, 0, Math.PI * 2); ctx.fill(); }
      else { ctx.beginPath(); quad.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.closePath(); ctx.strokeStyle = "rgba(217,180,90,0.9)"; ctx.lineWidth = 2; ctx.stroke(); }

      // ---- data ----
      const pl = new Map(d.places.map((x) => [x.id, x]));
      const vis = (n: AtlasNarr) => (pr.narrators ? pr.narrators.has(n.id) : true) && (pr.layer < 0 || (pr.layer >= d.scheme.layers.length ? !n.t.length : n.t.includes(pr.layer)));
      const per = new Map<string, AtlasNarr[]>(); const visIds = new Set<number>();
      for (const n of d.narrators) { if (!vis(n)) continue; visIds.add(n.id); for (const k of Object.keys(n.p)) { if (!per.has(k)) per.set(k, []); per.get(k)!.push(n); } }
      const firstLayer = new Map(d.narrators.map((n) => [n.id, n.t.length ? Math.min(...n.t) : 13]));
      // light trails: shaykh place → student place (narrator pairs among the visible set)
      const SH = pr.show ?? { places: true, travels: true, links: true, events: true };
      if (!pr.overlayNet && SH.links) {
        for (const [pa, pb, c] of d.links.slice(0, pr.reduced ? 40 : 110)) {
          if (!per.has(pa) || !per.has(pb)) continue;
          const A = pl.get(pa)!, B = pl.get(pb)!; const a = proj(A.lon, A.lat), b = proj(B.lon, B.lat);
          const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - Math.hypot(b.x - a.x, b.y - a.y) * 0.12;
          ctx.strokeStyle = "rgba(243,220,154," + Math.min(0.35, 0.05 + Math.log1p(c) * 0.04) + ")"; ctx.lineWidth = Math.min(3, 0.5 + Math.log1p(c) * 0.3);
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(mx, my, b.x, b.y); ctx.stroke();
          if (!pr.reduced) { const np = Math.min(4, 1 + Math.floor(Math.log1p(c))); for (let i = 0; i < np; i++) { const t = (T * 0.18 + i / np + (pa.length * 0.13)) % 1; const x = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * mx + t * t * b.x, y = (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * my + t * t * b.y; ctx.fillStyle = "rgba(255,240,190,0.85)"; ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill(); } }
        }
      }
      // geo-anchored network overlay: every visible narrator as a dot around his first stated place
      if (pr.overlayNet) {
        const pos = new Map<number, { x: number; y: number }>(); const cnt = new Map<string, number>();
        for (const n of d.narrators) {
          if (!visIds.has(n.id)) continue; const k = Object.keys(n.p)[0]; const A = pl.get(k); if (!A) continue;
          const i = cnt.get(k) ?? 0; cnt.set(k, i + 1); const ang = i * 2.39996, rr = 4 + Math.sqrt(i) * 3.2;
          const q = proj(A.lon, A.lat); pos.set(n.id, { x: q.x + Math.cos(ang) * rr * C.z, y: q.y + Math.sin(ang) * rr * C.z * (pr.mode3d ? cp : 1) });
        }
        for (const [a, b, n] of pr.pairs ?? []) {
          const pa = pos.get(a), pb = pos.get(b); if (!pa || !pb) continue;
          const on = pr.focusNarrator == null || a === pr.focusNarrator || b === pr.focusNarrator;
          ctx.strokeStyle = on ? layerColor(firstLayer.get(b) ?? 13) + (pr.focusNarrator != null ? "DD" : "40") : "rgba(200,200,200,0.04)"; ctx.lineWidth = Math.min(2.5, 0.3 + Math.log1p(n) * 0.25);
          ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
        }
        for (const [id, q] of pos) { ctx.fillStyle = layerColor(firstLayer.get(id) ?? 13); ctx.beginPath(); ctx.arc(q.x, q.y, id === pr.focusNarrator ? 4 : 1.8, 0, Math.PI * 2); ctx.fill(); }
      }
      // stated travels: arcs that rise between the places, coloured by the narrator's first stated tabaqa
      for (const t of SH.travels ? d.travels : []) {
        if (!visIds.has(t.n)) continue; const A = pl.get(t.frm), B = pl.get(t.to); if (!A || !B) continue;
        const col = layerColor(firstLayer.get(t.n) ?? 13); const N = 28; const pts: { x: number; y: number }[] = [];
        const span = Math.hypot(B.lon - A.lon, B.lat - A.lat) * base * 0.35;
        for (let i = 0; i <= N; i++) { const u = i / N; pts.push(proj(A.lon + (B.lon - A.lon) * u, A.lat + (B.lat - A.lat) * u, Math.sin(Math.PI * u) * (pr.mode3d ? span : span * 0.5))); }
        const foc = pr.focusNarrator == null || pr.focusNarrator === t.n;
        ctx.strokeStyle = col; ctx.globalAlpha = foc ? 1 : 0.2; ctx.lineWidth = 2.4; if (!pr.reduced) { ctx.shadowColor = col; ctx.shadowBlur = 10; }
        ctx.setLineDash([7, 6]); ctx.lineDashOffset = -T * 24; ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke();
        ctx.setLineDash([]); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
        const m = pts[N >> 1]; const who = d.narrators.find((x) => x.id === t.n)?.name ?? "";
        hits.push({ x: m.x, y: m.y, r: 10, kind: "travel", id: String(t.n), html: "<b>" + who + "</b><br>«" + t.fq + "» … «" + t.q + "»<br><i>" + (d.sources[t.src] ?? t.src) + "</i>" });
        const e = pts[N]; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(e.x, e.y, 3, 0, Math.PI * 2); ctx.fill();
      }
      // cities: extruded gilded columns (3D) or glowing seals (2D); labels as gilded cartouches with collision avoidance
      const cities = d.places.filter((x) => SH.places && per.has(x.id)).map((x) => ({ x, n: per.get(x.id)!.length })).sort((a, b) => b.n - a.n);
      const maxN = Math.max(1, ...cities.map((c) => c.n));
      const drawn = [...cities].map((c) => ({ ...c, g: proj(c.x.lon, c.x.lat) })).sort((a, b) => a.g.y - b.g.y);
      for (const c of drawn) {
        const g = c.g; const hgt = pr.mode3d || G ? 8 + 120 * Math.sqrt(c.n / maxN) * C.z : 0; const top = proj(c.x.lon, c.x.lat, hgt);
        const r = (3 + Math.sqrt(c.n) * 1.3) * Math.min(1.6, Math.sqrt(C.z)) * g.f;
        const glow = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, Math.max(0.1, r * 3)); glow.addColorStop(0, "rgba(255,226,150,0.75)"); glow.addColorStop(1, "rgba(255,226,150,0)");
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(g.x, g.y, r * 3, 0, Math.PI * 2); ctx.fill();
        if (pr.mode3d || G) {
          const wcol = Math.max(3, r * 0.9);
          const gr = ctx.createLinearGradient(top.x - wcol, 0, top.x + wcol, 0); gr.addColorStop(0, "#8a6420"); gr.addColorStop(0.5, "#F3DC9A"); gr.addColorStop(1, "#7a561a");
          ctx.fillStyle = gr; ctx.fillRect(top.x - wcol, top.y, wcol * 2, g.y - top.y);
          ctx.fillStyle = c.x.id === pr.selPlace ? "#fff3c4" : "#F3DC9A"; ctx.beginPath(); ctx.ellipse(top.x, top.y, wcol, wcol * Math.max(0.25, cp), 0, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.fillStyle = c.x.id === pr.selPlace ? "#7a1f1f" : "#3b2410"; ctx.beginPath(); ctx.arc(g.x, g.y, r, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = "#D9B45A"; ctx.lineWidth = 1.5; ctx.stroke();
        }
        hits.push({ x: top.x, y: (top.y + g.y) / 2, r: Math.max(12, r * 1.5), kind: "city", id: c.x.id, html: "<b>" + c.x.name + "</b>: " + c.n + " راويًا نُصّ على صلتهم بها" });
        (c as unknown as { top: { x: number; y: number } }).top = top;
      }
      const boxes: { x0: number; y0: number; x1: number; y1: number }[] = [];
      const budget = Math.round(6 + 10 * C.z * C.z);
      let shown = 0;
      for (const c of cities) {
        const dd = drawn.find((x) => x.x.id === c.x.id) as unknown as { top: { x: number; y: number } };
        const t = dd.top; const label = c.x.name + "  " + c.n; ctx.font = "bold 14px " + FONT; const tw = ctx.measureText(label).width + 18;
        const bx = { x0: t.x - tw / 2, y0: t.y - 30, x1: t.x + tw / 2, y1: t.y - 8 };
        const force = c.x.id === pr.selPlace;
        if (!force && (shown >= budget || boxes.some((b) => !(bx.x1 < b.x0 || bx.x0 > b.x1 || bx.y1 < b.y0 || bx.y0 > b.y1)))) continue;
        boxes.push(bx); shown++;
        const gg = ctx.createLinearGradient(0, bx.y0, 0, bx.y1); gg.addColorStop(0, "#F7E7B4"); gg.addColorStop(1, "#E2C178");
        ctx.fillStyle = gg; ctx.strokeStyle = "#8a6420"; ctx.lineWidth = 1.2;
        ctx.beginPath(); const rr = 9; ctx.moveTo(bx.x0 + rr, bx.y0); ctx.lineTo(bx.x1 - rr, bx.y0); ctx.quadraticCurveTo(bx.x1, (bx.y0 + bx.y1) / 2, bx.x1 - rr, bx.y1); ctx.lineTo(bx.x0 + rr, bx.y1); ctx.quadraticCurveTo(bx.x0, (bx.y0 + bx.y1) / 2, bx.x0 + rr, bx.y0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#2a1a08"; ctx.fillText(label, t.x, (bx.y0 + bx.y1) / 2 + 1);
      }
      // historical context layer (editorial, not rijal data): banner markers at the event's place
      const evAt = new Map<string, number>();
      for (const ev of pr.events ?? []) {
        if (ev.lat == null || ev.lon == null) continue; const key = ev.lat + ":" + ev.lon; const k = evAt.get(key) ?? 0; evAt.set(key, k + 1); if (k >= 3) { if (k === 3) { const q3 = proj(ev.lon, ev.lat); const tot = (pr.events ?? []).filter((z) => z.lat === ev.lat && z.lon === ev.lon).length; if (!(G && !q3.f)) { ctx.font = "bold 11px sans-serif"; ctx.fillStyle = "#E8A05A"; ctx.textAlign = "center"; ctx.fillText("+" + (tot - 3), q3.x - 16 - 3 * 9 - 4, q3.y - 12); } } continue; }
        const q = proj(ev.lon, ev.lat); if (G && !q.f) continue; const x = q.x - 16 - k * 9, y = q.y - 10 - k * 4; const col = EVENT_COLOR[ev.type] ?? "#ccc";
        ctx.strokeStyle = "rgba(20,10,5,0.8)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y + 14); ctx.lineTo(x, y - 6); ctx.stroke();
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x + 9, y - 3); ctx.lineTo(x, y); ctx.closePath(); ctx.fill();
        if (!pr.reduced) { ctx.shadowColor = col; ctx.shadowBlur = 6; ctx.fill(); ctx.shadowBlur = 0; }
        const s0 = ev.sources[0];
        hits.push({ x: x + 3, y: y - 3, r: 9, kind: "event", id: ev.id, html: "<b>" + ev.title + "</b><br>" + (ev.type_label ?? EVENT_AR[ev.type] ?? ev.type) + (ev.date ? " — " + ev.date : "") + (ev.date_basis ? "<br>أساس التاريخ: " + ev.date_basis : "") + (ev.variants && ev.variants.length ? "<br>روايات أخرى في التاريخ: " + ev.variants.length : "") + (s0 ? "<br><i>" + (s0.author ?? "") + "، " + (s0.title ?? "") + (s0.vol ? " ج" + s0.vol : "") + (s0.page ? " ص" + s0.page : "") + "</i>" : "") + "<br><span style='color:#8a4b10'>سياق تاريخي من إضافة المكتبة — ليس من بيانات الرجال</span>" });
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    // ---- interaction: drag pan, wheel / pinch zoom, two-finger rotate, shift-drag tilt ----
    const pts = new Map<number, { x: number; y: number }>(); let last: { x: number; y: number } | null = null; let moved = false; let pinch: { d: number; a: number; z: number; b: number } | null = null;
    const rel = (e: PointerEvent | WheelEvent) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const pan = (dx: number, dy: number) => {
      const C = cam.current; const pr0 = P.current; const bbP = pr0.data.base.bbox; const Wp = size.current.w, Hp = size.current.h; const base = pr0.globe ? Math.min(Wp / 40, Hp / 30) * C.z : Math.max(Wp / ((bbP[2] - bbP[0]) * Math.cos(((bbP[1] + bbP[3]) / 2) * D2R)), Hp / (bbP[3] - bbP[1])) * (pr0.mode3d ? 1.18 : 1.02) * C.z; const sb = Math.sin(C.bearing * D2R), cb = Math.cos(C.bearing * D2R);
      const cp = Math.max(0.35, Math.cos(C.pitch * D2R)); const ux = dx, uy = dy / cp; const x = ux * cb + uy * sb, y = -ux * sb + uy * cb;
      cam.current = { ...C, lon: C.lon - x / (base * Math.cos(C.lat * D2R)), lat: Math.max(5, Math.min(48, C.lat + y / base)) }; anim.current = null;
    };
    const down = (e: PointerEvent) => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, rel(e)); last = rel(e); moved = false; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), z: cam.current.z, b: cam.current.bearing }; } };
    const move = (e: PointerEvent) => {
      const q = rel(e);
      if (!pts.has(e.pointerId)) { const h = hits.find((h) => Math.hypot(h.x - q.x, h.y - q.y) < h.r); P.current.onHover(h ? { x: q.x, y: q.y, html: h.html } : null); cv.style.cursor = h ? "pointer" : "grab"; return; }
      pts.set(e.pointerId, q);
      if (pts.size === 2 && pinch) { const [a, b] = [...pts.values()]; const dd = Math.hypot(a.x - b.x, a.y - b.y); const an = Math.atan2(b.y - a.y, b.x - a.x); cam.current = { ...cam.current, z: Math.max(0.15, Math.min(14, pinch.z * dd / pinch.d)), bearing: pinch.b + (an - pinch.a) / D2R }; moved = true; return; }
      if (last) { const dx = q.x - last.x, dy = q.y - last.y; if (Math.abs(dx) + Math.abs(dy) > 2) moved = true; if (e.shiftKey && P.current.mode3d) cam.current = { ...cam.current, pitch: Math.max(0, Math.min(70, cam.current.pitch - dy * 0.3)), bearing: cam.current.bearing + dx * 0.3 }; else pan(dx, dy); last = q; }
    };
    const up = (e: PointerEvent) => {
      const q = rel(e); pts.delete(e.pointerId); if (pts.size < 2) pinch = null;
      if (!moved && pts.size === 0) { const h = hits.filter((h) => h.kind === "city").find((h) => Math.hypot(h.x - q.x, h.y - q.y) < h.r); P.current.onPlace(h ? h.id : null); }
      if (pts.size === 0) last = null;
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); cam.current = { ...cam.current, z: Math.max(0.15, Math.min(14, cam.current.z * Math.exp(-e.deltaY * 0.0015))) }; anim.current = null; };
    cv.addEventListener("pointerdown", down); cv.addEventListener("pointermove", move); cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    cv.addEventListener("wheel", wheel, { passive: false }); cv.addEventListener("pointerleave", () => P.current.onHover(null));
    return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); cv.removeEventListener("pointerdown", down); cv.removeEventListener("pointermove", move); cv.removeEventListener("pointerup", up); cv.removeEventListener("pointercancel", up); cv.removeEventListener("wheel", wheel); };
  }, []);
  return (
    <div ref={wrap} style={{ position: "absolute", inset: 0 }}>
      <canvas ref={cvRef} data-testid={p.testId ?? "atlas-map"} style={{ width: "100%", height: "100%", display: "block", touchAction: "none", cursor: "grab" }} />
    </div>
  );
}
export { KIND_AR };
