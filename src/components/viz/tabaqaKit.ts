/** t742: shared look and types for the tabaqa network (/sky) and the narrators' atlas (/atlas).
 *  All data comes from public/vizdata/network.json and atlas.json (← central DB tables central_tabaqa,
 *  central_narrator_places, central_narrator_travels, isnad_pairs). Nothing here is computed from separate data. */
export type Layer = { layer: number; label: string; short: string };
export type Scheme = { scheme: string; title: string; basis: string; layers: Layer[] };
export type NetNode = { id: number; name: string; n: number; c: "author" | "shaykh" | "narrator"; sh: string[]; v: number | null; t: number[]; r: number; a: number; pl?: number };
export type NetData = { scheme: Scheme; unstated: number; books: string[]; limit: number; min_edge: number; total_narrators: number; nodes: NetNode[]; edges: [number, number, number, Record<string, number>][] };
export type PlaceStmt = [string, string, string]; // kind, source id, quoted words
export type AtlasNarr = { id: number; name: string; t: number[]; p: Record<string, PlaceStmt[]> };
export type AtlasData = {
  base: { bbox: [number, number, number, number]; land: number[][]; lakes: number[][]; rivers: number[][]; regions: [string, number, number][]; seas: [string, number, number][]; credit: string };
  scheme: Scheme; sources: Record<string, string>;
  places: { id: string; name: string; lat: number; lon: number; type: string }[];
  narrators: AtlasNarr[];
  travels: { n: number; frm: string; to: string; k: string; src: string; q: string; fq: string }[];
  links: [string, string, number][];
  events: unknown[];
  sects?: { sects: { id: string; name: string; kind?: string; color?: string; areas: unknown[]; narrators: number[]; review_status: string }[]; status: string };
  layer_cov?: Record<string, [number, number]>;
  coverage: { placed: number; all_narrators: number; places: number; travels: number; travel_narrators: number };
};
/** one glowing colour per tabaqa layer (0 = النبي ﷺ … 11 = العسكري، 12 = من لم يرو عنهم، 13 = لم تُذكر طبقته) */
export const LAYER_COLORS = ["#FFE9A8", "#F5C45E", "#F29B6B", "#EF7A8C", "#D88BE0", "#A99CF5", "#7FB4FF", "#5FD3E8", "#5FE0B4", "#9BE37A", "#D8E86A", "#F0D07A", "#C9B79A", "#6E7C86"];
export const layerColor = (l: number) => LAYER_COLORS[Math.max(0, Math.min(LAYER_COLORS.length - 1, l))];
export const CLASS_AR: Record<string, string> = { author: "المصنِّفون", shaykh: "مشايخ المصنِّفين", narrator: "الرواة" };
export const KIND_AR: Record<string, string> = { nisba: "نسبة", residence: "سكن", origin: "أصل", birth: "مولد", move: "انتقال", visit: "ورود", death: "وفاة", settle: "أصلٌ ثم سكن" };
export const INK = { navy0: "#05070d", navy1: "#0a1020", navy2: "#111a2e", gold: "#D9B45A", goldHi: "#F3DC9A", ink: "#2a1d0e", parchment: "#EFE3C4", sea: "#A9C7CC", seaDeep: "#8FB3BA", land: "#EADBB4", muted: "#A9B3C2" };
export const nrm = (s: string) => s.replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").trim();
/** gilded double frame with corner rosettes, drawn on a 2D canvas */
export function drawFrame(ctx: CanvasRenderingContext2D, w: number, h: number, pad = 8) {
  ctx.save();
  ctx.strokeStyle = "rgba(217,180,90,0.75)"; ctx.lineWidth = 1.4; ctx.strokeRect(pad, pad, w - 2 * pad, h - 2 * pad);
  ctx.strokeStyle = "rgba(217,180,90,0.35)"; ctx.lineWidth = 0.8; ctx.strokeRect(pad + 5, pad + 5, w - 2 * pad - 10, h - 2 * pad - 10);
  for (const [x, y] of [[pad, pad], [w - pad, pad], [pad, h - pad], [w - pad, h - pad]]) {
    ctx.beginPath(); ctx.fillStyle = "#D9B45A";
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; ctx.moveTo(x, y); ctx.arc(x + Math.cos(a) * 6, y + Math.sin(a) * 6, 2.2, 0, Math.PI * 2); }
    ctx.fill(); ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fillStyle = "#05070d"; ctx.fill();
  }
  ctx.restore();
}
