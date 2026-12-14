import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { STATUS_LABELS } from "../NarratorNetwork";
import { Dashboard, type DashGroup } from "./Dashboard";
import { BOOK_BY_ID } from "../../lib/books";
import { loadVizJson } from "../../lib/vizData";
import { EVENT_AR, EVENT_COLOR, type AtlasEvent, type Cam } from "./AtlasMap";
import { GeoScene, type GeoCam, type Tier } from "./GeoScene";
import { TabaqaNet } from "./TabaqaNet";
import { useAppDb } from "../../db/provider";
import { loadJourney, journeyStops, bestPlaceId, loadSkyPartners, type Journey } from "./journey";
import type { SkyGroup, SkyMember, SkyState, SkyThread } from "./GeoScene";
type NSky = { authors?: [number, string, string[], Record<string, [number | null, string, string][]>, string, Record<string, number>, [number, string, string, number][]][]; mash_unowned?: Record<string, number>; all_narrators: number; placed: number; unplaced: number; books: string[]; unstated: number; rows: [number, string, number, number, number, number, number[]][]; prows?: [number, string, number, number, number, number, number[]][]; groups_excluded?: number };
const BANDS: [number, number, string][] = [[1000, 1e9, "ألف حديث فأكثر"], [100, 999, "من 100 إلى 999 حديثًا"], [10, 99, "من 10 إلى 99 حديثًا"], [1, 9, "أقل من 10 أحاديث"], [0, 0, "بلا حديث في الأسانيد المفكّكة"]];
import { CLASS_AR, INK, KIND_AR, layerColor, nrm, type AtlasData, type NetData, type NetNode } from "./tabaqaKit";

/** t742: one explorer for the tabaqa network and the narrators' atlas (/sky, /atlas and the search lab).
 *  view: map | both (network anchored on the map) | net. All data from vizdata (central build of the master rijal DB);
 *  in the lab the visible set is exactly the narrators and pairs of the current results. */
const FONT = "Amiri, 'Noto Naskh Arabic', serif";
const UI = "'IBM Plex Sans Arabic', sans-serif";
export type View3 = "map" | "both" | "net";
export type LabVizData = { hadiths: number; withPairs: number; pairs: [number, number, number, Record<string, number>][]; narrators: number[]; names: Record<number, string>; tab: Record<number, number[]> };
export type ExplorerState = { v: View3; l: number; n: number | null; b: number; vd: number; a3: boolean; g?: boolean; st?: "real" | "toon"; an?: "none" | "flows" | "travels" | "authors"; h?: number | null; dn?: "day" | "night" };
type Layers = { layers: { id: string; name: string; source: string; geometry: string; legend: string }[] };

const JOURNEY_EXAMPLE = 15470; // a real al-Kafi hadith: Imam token, 5 resolved narrators, one with no stated place
const POLITY_AR: Record<string, string> = { "Umayyad Caliphate": "الخلافة الأموية", "Abbasid Caliphate": "الخلافة العباسية", "Sasanian Empire": "الإمبراطورية الساسانية", "Eastern Roman Empire": "الروم الشرقية", "Byzantine Empire": "الروم (بيزنطة)", "Samanid Empire": "السامانيون", "Saffarids": "الصفاريون", "Buwayhid Emirates": "البويهيون", "Buyid Emirate": "البويهيون", "Fatimid Caliphate": "الخلافة الفاطمية", "Ghaznavid Emirate": "الغزنويون", "Khazars": "الخزر", "Bedouins": "البدو", "Oghuz Turks": "الترك الغز", "Makkura": "المقرة", "Alwa": "علوة", "Axum": "أكسوم", "Yemen": "اليمن", "Hadramaut": "حضرموت", "Armenia": "أرمينية", "Kingdom of Sind": "مملكة السند", "Tibetan Empire": "التبت", "Western Gokturk Khaganate": "الترك الغربيون", "Beja people": "البجة", "Cushites": "الكوشيون", "Rajput kingdoms": "ممالك الراجبوت", "Karluks": "القارلوق", "Uyghurs": "الأويغور", "Tuaregs": "الطوارق", "Kimek-Kipchak khaganate": "الكيماك والقفجاق", "Kyivan Rus": "روس كييف", "Tibet": "التبت", "Hindu states": "إمارات الهند", "Cyprus": "قبرص" };
export function Explorer({ initial, lab, onState, compact }: { initial: Partial<ExplorerState>; lab?: LabVizData | null; onState?: (s: ExplorerState) => void; compact?: boolean }) {
  const [net, setNet] = useState<NetData | null>(null);
  const [atlas, setAtlas] = useState<AtlasData | null>(null);
  const [layersReg, setLayersReg] = useState<Layers | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    Promise.all([loadVizJson<NetData>("/vizdata/network.json"), loadVizJson<AtlasData>("/vizdata/atlas.json"), loadVizJson<Layers>("/vizdata/layers.json").catch(() => null)])
      .then(([n, a, l]) => { setNet(n); setAtlas(a); setLayersReg(l); }).catch(() => setErr(true));
  }, []);
  const [view, setView] = useState<View3>(initial.v ?? "net");
  const [layer, setLayer] = useState<number>(initial.l ?? -1);
  const [focus, setFocus] = useState<number | null>(initial.n ?? null);
  const [book, setBook] = useState<number>(initial.b ?? -1);
  const [verdict, setVerdict] = useState<number>(initial.vd ?? -1);
  const [mode3d, setMode3d] = useState<boolean>(initial.a3 ?? true);
  const [globe, setGlobe] = useState<boolean>(initial.g ?? false);
  const [orbit, setOrbit] = useState(false);
  const [journey, setJourney] = useState(false);
  const [show, setShow] = useState({ places: true, travels: true, links: true, events: true });
  const [panel, setPanel] = useState<"none" | "rank" | "compare" | "layers">("none");
  const [cmp, setCmp] = useState<{ a: number | null; b: number | null }>({ a: null, b: null });
  const [q, setQ] = useState(""); const [pickFor, setPickFor] = useState<"focus" | "a" | "b">("focus");
  const [hoverN, setHoverN] = useState<{ x: number; y: number; n: NetNode } | null>(null);
  const [hoverM, setHoverM] = useState<{ x: number; y: number; html: string } | null>(null);
  const [selPlace, setSelPlace] = useState<string | null>(null);
  const [camTarget, setCamTarget] = useState<{ cam: Partial<Cam>; t: number } | null>(null);
  const [glide, setGlide] = useState<{ id: number; t: number } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [rivers, setRivers] = useState<{ name: string; pts: number[][] }[] | null>(null); useEffect(() => { fetch("/geo/rivers.json").then((r) => r.json()).then((d: { rivers: { name: string; pts: number[][] }[] }) => setRivers(d.rivers)).catch(() => {}); }, []);
  const [dashOpen, setDashOpen] = useState(() => { try { return typeof window !== "undefined" && window.innerWidth >= 700; } catch { return false; } });
  const [pop, setPop] = useState<null | "mode" | "era">(null); const [comp, setComp] = useState<number | null>(null); const [ident, setIdent] = useState<null | "i" | "m" | "u">(null); const [moonMenu, setMoonMenu] = useState<"closed" | "open" | "closing">("closed"); const [trail, setTrail] = useState<number[]>([]);
  useEffect(() => { if (focus == null) { setTrail([]); return; } setTrail((t) => (t[t.length - 1] === focus ? t : [...t.filter((x) => x !== focus), focus].slice(-6))); }, [focus]); const [authCity, setAuthCity] = useState<string | null>(null);
  const startJourneyFor = async (nid: number) => { if (!db) return; const row = await db.getFirstAsync<{ h: number }>("SELECT t.hadith_id AS h FROM isnad_tokens t JOIN narrators n ON n.id = t.narrator_id WHERE coalesce(n.canonical_id, n.id) = ? AND t.kind = 'narrator' ORDER BY t.hadith_id LIMIT 1", [nid]); if (!row) { setToast("لا حديث له في الكتب المضمّنة"); setTimeout(() => setToast(null), 2200); return; } setFocus(null); setSkySel(null); setSkyOpen(null); setJPick(false); setAnalytic("none"); if (view === "net") setView("map"); setJh(row.h); };
  const [brOn, setBrOn] = useState(false); const [imamsAH, setImamsAH] = useState<Record<number, number> | null>(null); const [brData, setBrData] = useState<{ year: number; feats: { name: string; label: string; rings: number[][][] }[] } | null>(null);
  const [imamsLife, setImamsLife] = useState<Record<number, [number | null, number | null]> | null>(null);
  const [modOn, setModOn] = useState(false); const [modern, setModern] = useState<number[][][] | null>(null);
  useEffect(() => { if (!modOn || modern) return; fetch("/geo/modern_borders.json").then((r) => r.json()).then((d: { lines: number[][][] }) => setModern(d.lines)).catch(() => {}); }, [modOn, modern]);
  useEffect(() => { if (!brOn || imamsAH) return; fetch("/vizdata/timeline.json").then((r) => r.json()).then((d: { imams: { k: number; died: number | null }[] }) => { const m: Record<number, number> = {}; for (const i of d.imams) if (i.died != null) m[i.k] = i.died; setImamsAH(m); }).catch(() => {}); }, [brOn, imamsAH]);
  // the era (an Imam's death year, AH, from central data) → the nearest open snapshot within 30 years; nothing otherwise
  const brYear = (() => { if (!brOn || !imamsAH || layer < 1 || imamsAH[layer] == null) return null; const ce = 622 + imamsAH[layer] * 0.97; const snaps = [800, 900, 1000]; const b = snaps.reduce((a, x) => (Math.abs(x - ce) < Math.abs(a - ce) ? x : a)); return Math.abs(b - ce) <= 50 ? b : null; })();
  useEffect(() => { if (brYear == null) { setBrData(null); return; } fetch("/geo/polities/world_" + brYear + ".json").then((r) => r.json()).then((d: { year: number; polities: { name: string; rings: number[][][] }[] }) => setBrData({ year: d.year, feats: d.polities.map((p) => ({ name: p.name, label: POLITY_AR[p.name] ?? "", rings: p.rings })) })).catch(() => setBrData(null)); }, [brYear]);
  const [evSel, setEvSel] = useState<AtlasEvent | null>(null);
  const [evOff, setEvOff] = useState<Set<string>>(() => new Set());
  const [evLayers, setEvLayers] = useState<Record<string, boolean>>({ riwaya: true, aimma: true, "سياق": false });
  const [variant, setVariant] = useState<"real" | "toon">(initial.st ?? "toon");
  // ---- mode plugin: isnad journey (see journey.ts and LAYERS.md) ----
  const db = useAppDb();
  const [jh, setJh] = useState<number | null>(initial.h ?? null);
  const [jr, setJr] = useState<Journey | null>(null);
  const [jStep, setJStep] = useState(0);
  const [jPlay, setJPlay] = useState(true);
  const [jIn, setJIn] = useState("");
  const [jPick, setJPick] = useState(false);
  const [authSel, setAuthSel] = useState<number | null>(null);
  const [jHits, setJHits] = useState<{ id: number; book_id: string; volume_label: string; hadith_number: number; isnad: string }[]>([]);
  useEffect(() => { const t = jIn.trim(); if (t.length < 3) { setJHits([]); return; } let c = false; const h = setTimeout(() => { void db.getAllAsync<{ id: number; book_id: string; volume_label: string; hadith_number: number; isnad: string }>("SELECT id, book_id, volume_label, hadith_number, substr(isnad, 1, 110) AS isnad FROM hadiths WHERE isnad LIKE ? OR text LIKE ? LIMIT 8", ["%" + t + "%", "%" + t + "%"]).then((r) => { if (!c) setJHits(r); }).catch(() => db.getAllAsync<{ id: number; book_id: string; volume_label: string; hadith_number: number; isnad: string }>("SELECT id, book_id, volume_label, hadith_number, substr(isnad, 1, 110) AS isnad FROM hadiths WHERE isnad LIKE ? LIMIT 8", ["%" + t + "%"]).then((r) => { if (!c) setJHits(r); }).catch(() => null)); }, 350); return () => { c = true; clearTimeout(h); }; }, [jIn]);
  useEffect(() => { if (jh != null) setJPick(false); }, [jh]);
  const [jErr, setJErr] = useState<string | null>(null);
  const [night, setNight] = useState<boolean>(() => { if (initial.dn) return initial.dn !== "day"; try { return localStorage.getItem("kutub-atlas-dn") !== "day"; } catch { return true; } });
  useEffect(() => { try { localStorage.setItem("kutub-atlas-dn", night ? "night" : "day"); } catch { /* */ } }, [night]);
  // ---- mode plugin: «سماء الرواة» (narrators with no stated place; see LAYERS.md) ----
  const [nsky, setNsky] = useState<NSky | null>(null);
  const [skyOn, setSkyOn] = useState(true);
  const [skyF, setSkyF] = useState("all");
  const [skyOpen, setSkyOpen] = useState<string | null>(null);
  const [skySel, setSkySel] = useState<number | null>(null);
  const [skyP, setSkyP] = useState<{ sh: [number, number][]; st: [number, number][]; names: Record<number, string> } | null>(null);
  useEffect(() => { const id = setTimeout(() => { void loadVizJson<NSky>("/vizdata/nsky.json").then(setNsky).catch(() => null); }, 1200); return () => clearTimeout(id); }, []);
  useEffect(() => { setSkyP(null); if (skySel == null) return; let c = false; void loadSkyPartners(db, skySel).then((r) => { if (!c) setSkyP(r); }).catch(() => null); return () => { c = true; }; }, [skySel]);
  useEffect(() => { if (jh == null) { setJr(null); return; } let c = false; setJErr(null);
    void loadJourney(db, jh).then((j) => { if (c) return; if (!j) { setJErr("لم يُعثر على إسناد مفكَّك لهذا الحديث في القاعدة."); setJr(null); return; } setJr(j); setJStep(0); setJPlay(true); setAnalytic("none"); setFocus(null); setEvSel(null); setSheet("half"); }).catch(() => { if (!c) setJErr("تعذّر تحميل الإسناد."); });
    return () => { c = true; }; }, [jh]);
  useEffect(() => { if (!jr || !jPlay) return; if (jStep >= jr.stops.length - 1) { setJPlay(false); return; } const id = setTimeout(() => setJStep((k) => k + 1), jStep === 0 ? 2200 : 3400); return () => clearTimeout(id); }, [jr, jPlay, jStep]);
  const [analytic, setAnalytic] = useState<"none" | "flows" | "travels" | "authors">(initial.an ?? "none");
  useEffect(() => { if (analytic !== "authors") { setAuthSel(null); setAuthCity(null); } }, [analytic]);
  useEffect(() => { if (analytic !== "authors" || imamsLife) return; fetch("/vizdata/timeline.json").then((r) => r.json()).then((d: { imams: { k: number; born: number | null; died: number | null }[] }) => { const m: Record<number, [number | null, number | null]> = {}; for (const i of d.imams) m[i.k] = [i.born, i.died]; setImamsLife(m); }).catch(() => {}); }, [analytic, imamsLife]);

  const [sheet, setSheet] = useState<"peek" | "half" | "full">("peek");
  const [menu, setMenu] = useState(false);
  const [tier, setTier] = useState<Tier | null>(null);
  const [geoCam, setGeoCam] = useState<GeoCam | null>(null);
  useEffect(() => { if (!jr || !atlas) return; const J2 = journeyStops(jr, atlas); const c = J2.stops[Math.min(jStep, J2.stops.length - 1)]; const at = c?.place ?? c?.star ?? J2.stops.find((x) => x.place)?.place; if (at) setGeoCam({ lon: at.lon, lat: at.lat - (phone ? 2.2 : 0.8), dist: phone ? 50 : 38, tilt: 0.9, t: Date.now() }); }, [jr, jStep, atlas]);
  useEffect(() => { if (analytic !== "none") setGeoCam({ lon: 47.5, lat: 32.5, dist: phone ? 62 : 46, tilt: 0.85, t: Date.now() }); }, [analytic]);
  useEffect(() => { const c = camTarget?.cam; if (c && c.lon != null && c.lat != null) setGeoCam({ lon: c.lon, lat: c.lat, dist: c.z ? Math.max(12, 62 / c.z) : undefined, t: Date.now() }); }, [camTarget]);
  const reduced = typeof window !== "undefined" && (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || (navigator.hardwareConcurrency ?? 8) <= 4);
  const phone = typeof window !== "undefined" && window.innerWidth < 700;
  const [guide, setGuide] = useState(() => { try { return !compact && !localStorage.getItem("kutub-explorer-guide"); } catch { return false; } });
  useEffect(() => { onState?.({ v: view, l: layer, n: focus, b: book, vd: verdict, a3: mode3d, g: globe, st: variant, an: analytic, h: jh, dn: night ? "night" : "day" }); }, [view, layer, focus, book, verdict, mode3d, globe, variant, analytic, jh, night]);

  // ---------- the network the reader sees (global, or exactly the lab results) ----------
  const NL = net?.scheme.layers.length ?? 13;
  const graph = useMemo(() => {
    if (!net) return null;
    if (!lab) return { nodes: net.nodes, edges: net.edges };
    const byId = new Map(net.nodes.map((n) => [n.id, n]));
    const deg = new Map<number, number>();
    for (const [a, b, k] of lab.pairs) { deg.set(a, (deg.get(a) ?? 0) + k); deg.set(b, (deg.get(b) ?? 0) + k); }
    const nodes: NetNode[] = [];
    let i = 0;
    for (const id of lab.narrators) {
      const o = byId.get(id); const t = lab.tab[id] ?? o?.t ?? [];
      const r = t.length ? Math.min(...t) : net.unstated;
      nodes.push(o ? { ...o, n: deg.get(id) ?? 0 } : { id, name: lab.names[id] ?? String(id), n: deg.get(id) ?? 0, c: "narrator", sh: [], v: null, t, r, a: ((id * 2.399963) % (2 * Math.PI)), pl: 0 } as NetNode);
      i++;
    }
    nodes.sort((x, y) => y.n - x.n);
    return { nodes, edges: lab.pairs };
  }, [net, lab]);
  const vis = useMemo(() => {
    if (!graph || !net) return null;
    const nodes = new Set<number>();
    for (const n of graph.nodes) {
      if (layer >= 0 && !(layer === NL ? !n.t.length : n.t.includes(layer))) continue;
      if (verdict >= 0 && (n.c === "author" || (n.v ?? 0) !== verdict)) continue;
      nodes.add(n.id);
    }
    const edges: [number, number, number][] = [];
    for (const [a, b, c, bk] of graph.edges) {
      if (!nodes.has(a) || !nodes.has(b)) continue; const k = book >= 0 ? bk[String(book)] ?? bk[net.books[book]] ?? 0 : c; if (!k) continue; edges.push([a, b, k]);
    }
    if (book >= 0) { const has = new Set<number>(); for (const [a, b] of edges) { has.add(a); has.add(b); } for (const id of [...nodes]) if (!has.has(id)) nodes.delete(id); }
    edges.sort((x, y) => y[2] - x[2]);
    return { nodes, edges, pairs: edges.reduce((s, e) => s + e[2], 0) };
  }, [graph, net, layer, verdict, book, NL]);
  const byId = useMemo(() => new Map((graph?.nodes ?? []).map((n) => [n.id, n])), [graph]);
  const allRows = useMemo(() => (nsky ? [...nsky.rows, ...(nsky.prows ?? [])] : []), [nsky]);
  const placedIds = useMemo(() => new Set((nsky?.prows ?? []).map((r) => r[0])), [nsky]);
  const qRows = useMemo(() => { if (!nsky || !net) return null; if (!(layer >= 0 || verdict >= 0 || book >= 0 || comp != null || ident != null)) return null;
    const bbit = book >= 0 ? nsky.books.indexOf(net.books[book]) : -1; const ca = comp != null ? nsky.authors?.find((a) => a[0] === comp) : null; const cmask = ca ? ca[2].reduce((m, b) => { const i = nsky.books.indexOf(b); return i >= 0 ? m | (1 << i) : m; }, 0) : 0;
    const idk = (r: (number | string | number[])[]) => (r[4] === 0 ? "u" : r[4] === 5 || r[4] === 6 ? "m" : "i"); return allRows.filter((r) => (ident == null || idk(r) === ident) && (layer < 0 || r[3] === (layer >= NL ? nsky.unstated : layer)) && (verdict < 0 || r[4] === verdict) && (book < 0 || (bbit >= 0 && (r[5] & (1 << bbit)) !== 0)) && (comp == null || (r[5] & cmask) !== 0)); }, [nsky, net, allRows, layer, verdict, book, comp, ident, NL]);
  const qSet = useMemo(() => (qRows ? new Set(qRows.map((r) => r[0])) : null), [qRows]);
  const atlasSet = useMemo(() => (lab ? new Set(lab.narrators) : qSet ? qSet : vis && (verdict >= 0 || book >= 0) ? vis.nodes : null), [lab, qSet, vis, verdict, book]);
  const mapCounts = useMemo(() => {
    if (!atlas) return null;
    const inL = (t: number[]) => layer < 0 || (layer === NL ? !t.length : t.includes(layer));
    const placed = atlas.narrators.filter((n) => (!atlasSet || atlasSet.has(n.id)) && inL(n.t));
    const pids = new Set(placed.map((n) => n.id));
    const total = atlasSet ? [...atlasSet].filter((id) => inL(byId.get(id)?.t ?? atlas.narrators.find((x) => x.id === id)?.t ?? [])).length : null;
    const places = new Set<string>(); for (const n of placed) for (const p of Object.keys(n.p)) places.add(p);
    const cov = layer >= 0 && layer < NL ? atlas.layer_cov?.[String(layer)] : null;
    return { placed: placed.length, places: places.size, travels: atlas.travels.filter((t) => pids.has(t.n)).length, total, cov };
  }, [atlas, atlasSet, layer, NL, byId]);

  // ---------- focus / relationships ----------
  const fx = useMemo(() => {
    if (focus == null || !vis || !net) return null;
    const sh: [number, number][] = [], st: [number, number][] = []; const books = new Map<string, number>();
    for (const [a, b, c, bk] of graph?.edges ?? []) {
      if (a !== focus && b !== focus) continue;
      for (const [k, v] of Object.entries(bk)) { const id = net.books[Number(k)] ?? k; books.set(id, (books.get(id) ?? 0) + v); }
    }
    for (const [a, b, k] of vis.edges) { if (a === focus) sh.push([b, k]); if (b === focus) st.push([a, k]); }
    return { sh, st, books: [...books.entries()].sort((x, y) => y[1] - x[1]) };
  }, [focus, vis, graph, net]);
  const ranks = useMemo(() => {
    if (!vis) return null;
    const asSh = new Map<number, number>(), asSt = new Map<number, number>(), bridge = new Map<number, number>();
    for (const [a, b, k] of vis.edges) {
      asSh.set(b, (asSh.get(b) ?? 0) + k); asSt.set(a, (asSt.get(a) ?? 0) + k);
      const ra = byId.get(a)?.r, rb = byId.get(b)?.r;
      if (ra != null && rb != null && ra !== rb && ra < NL && rb < NL) { bridge.set(a, (bridge.get(a) ?? 0) + k); bridge.set(b, (bridge.get(b) ?? 0) + k); }
    }
    const top = (m: Map<number, number>) => [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, 15);
    return { sh: top(asSh), st: top(asSt), br: top(bridge) };
  }, [vis, byId, NL]);
  const compare = useMemo(() => {
    if (!vis || cmp.a == null || cmp.b == null) return null;
    const A = cmp.a, B = cmp.b; const out = new Map<number, Map<number, number>>(), inn = new Map<number, Map<number, number>>();
    for (const [a, b, k] of graph?.edges ?? []) { if (!out.has(a)) out.set(a, new Map()); out.get(a)!.set(b, k); if (!inn.has(b)) inn.set(b, new Map()); inn.get(b)!.set(a, k); }
    const ab = out.get(A)?.get(B) ?? 0, ba = out.get(B)?.get(A) ?? 0;
    const shA = out.get(A) ?? new Map(), shB = out.get(B) ?? new Map(); const stA = inn.get(A) ?? new Map(), stB = inn.get(B) ?? new Map();
    const sharedSh = [...shA.keys()].filter((x) => shB.has(x)).map((x) => [x, shA.get(x)!, shB.get(x)!] as const).sort((x, y) => y[1] + y[2] - x[1] - x[2]);
    const sharedSt = [...stA.keys()].filter((x) => stB.has(x)).map((x) => [x, stA.get(x)!, stB.get(x)!] as const).sort((x, y) => y[1] + y[2] - x[1] - x[2]);
    const via: [number, number, number, string][] = [];
    for (const [x, k1] of shA) { const k2 = out.get(x)?.get(B); if (k2) via.push([x, k1, k2, "A←X←B"]); }
    for (const [x, k1] of shB) { const k2 = out.get(x)?.get(A); if (k2) via.push([x, k1, k2, "B←X←A"]); }
    via.sort((x, y) => Math.min(y[1], y[2]) - Math.min(x[1], x[2]));
    return { ab, ba, sharedSh, sharedSt, via };
  }, [vis, graph, cmp]);

  // era camera journey: centre on the narrators of that tabaqa who have stated places (weighted centroid of their places)
  const flyToLayer = (l: number) => {
    if (!atlas) return; const pl = new Map(atlas.places.map((p) => [p.id, p])); let sx = 0, sy = 0, w = 0;
    for (const n of atlas.narrators) { if (l >= 0 && !n.t.includes(l)) continue; for (const k of Object.keys(n.p)) { const p = pl.get(k); if (p) { sx += p.lon; sy += p.lat; w++; } } }
    if (w) setCamTarget({ cam: { lon: sx / w, lat: sy / w, z: l < 0 ? 1 : 1.3, bearing: l < 0 ? 0 : ((l * 17) % 50) - 25 }, t: Date.now() });
  };
  useEffect(() => { if (atlas && initial.l != null && initial.l >= 0) flyToLayer(initial.l); if (atlas && initial.g) setCamTarget({ cam: { z: 0.3, pitch: 0 }, t: Date.now() }); }, [atlas]);
  useEffect(() => { if (net && initial.n != null) { setFocus(initial.n); setGlide({ id: initial.n, t: Date.now() }); flyToNarrator(initial.n); setSheet("half"); } }, [net, atlas]);
  const flyToNarrator = (id: number) => { if (!atlas) return; const n = atlas.narrators.find((x) => x.id === id); const k = n ? Object.keys(n.p)[0] : null; const p = k ? atlas.places.find((x) => x.id === k) : null; if (p) setCamTarget({ cam: { lon: p.lon, lat: p.lat, z: 1.9 }, t: Date.now() }); };
  useEffect(() => {
    if (!journey || !net) return; let l = -1;
    const id = setInterval(() => { l = l + 1 > 12 ? 0 : l + 1; setLayer(l); flyToLayer(l); }, 3200);
    return () => clearInterval(id);
  }, [journey, net, atlas]);
  const pick = (id: number) => {
    if (pickFor === "a" || pickFor === "b") { setCmp((c) => ({ ...c, [pickFor]: id })); setPickFor("focus"); setQ(""); return; }
    setFocus(id); setGlide({ id, t: Date.now() }); flyToNarrator(id); setQ("");
  };
  const hits = useMemo(() => { const t = nrm(q); if (!graph || t.length < 2) return []; return graph.nodes.filter((n) => nrm(n.name).includes(t)).slice(0, 8); }, [graph, q]);
  const skyHits = useMemo(() => { const t = nrm(q); if (!nsky || t.length < 2) return []; const have = new Set(hits.map((h) => h.id)); return nsky.rows.filter((r) => !have.has(r[0]) && nrm(r[1]).includes(t)).slice(0, 5); }, [nsky, q, hits]);
  const share = async () => {
    const u = new URL(window.location.href); const s = { v: view, l: layer, n: focus, b: book, vd: verdict, st: variant, an: analytic };
    for (const [k, v] of Object.entries(s)) { if (v == null || v === -1) u.searchParams.delete(k); else u.searchParams.set(k, String(typeof v === "boolean" ? (v ? 1 : 0) : v)); }
    const url = u.toString(); const title = "الكتب الأربعة — " + (view === "map" ? "أطلس الرواة" : "شبكة الرواة على الطبقات") + (focus != null ? " — " + (byId.get(focus)?.name ?? "") : "");
    try { if (navigator.share) { await navigator.share({ title, url }); return; } } catch { /* cancelled */ }
    try { await navigator.clipboard.writeText(url); setToast("نُسخ رابط هذه الحالة"); } catch { setToast(url); }
    setTimeout(() => setToast(null), 2500);
  };

  const btn = (on: boolean, col?: string): React.CSSProperties => ({ font: (phone ? "12px " : "13px ") + UI, padding: phone ? "3px 8px" : "4px 10px", borderRadius: 14, border: "1px solid " + (on ? col ?? INK.gold : "rgba(217,180,90,0.3)"), background: on ? "rgba(217,180,90,0.18)" : "rgba(5,7,13,0.4)", color: on ? INK.goldHi : INK.muted, cursor: "pointer", whiteSpace: "nowrap" });
  if (err) return <div style={{ color: INK.parchment, padding: 30, fontFamily: UI }}>تعذّر تحميل بيانات العرض.</div>;
  if (!net || !atlas || !graph || !vis) return <div style={{ color: INK.muted, padding: 30, fontFamily: UI }}>…</div>;
  const fn = focus != null ? byId.get(focus) : null;
  const nm = (id: number) => byId.get(id)?.name ?? atlas.narrators.find((x) => x.id === id)?.name ?? String(id);
  const pairLink = (a: number, b: number) => router.push(("/lab?tab=pairs&a=" + a + "&b=" + b) as never);
  const sel = selPlace ? atlas.places.find((p) => p.id === selPlace) : null;
  const selList = sel ? atlas.narrators.filter((n) => n.p[sel.id] && (!atlasSet || atlasSet.has(n.id)) && (layer < 0 || (layer === NL ? !n.t.length : n.t.includes(layer)))) : [];
  const eventsOn = show.events && view !== "net" && analytic === "none";
  const allEvents = ((atlas as unknown as { events: AtlasEvent[] }).events ?? []);
  const evTypesAll = [...new Map(allEvents.map((ev) => [ev.type, ev.type_label ?? EVENT_AR[ev.type] ?? ev.type])).entries()];
  const eraEvents = allEvents.filter((ev) => (layer < 0 || (layer <= 11 && ev.era === layer)) && !evOff.has(ev.type) && evLayers[ev.layer ?? "riwaya"] !== false);
  const EV_LAYERS: [string, string, string][] = [["riwaya", "أحداث مؤثرة في الرواية", "#E8735A"], ["aimma", "أحداث الأئمة وظروف الصدور", "#5FD39A"], ["سياق", "سياق سياسي — ليس من علم الحديث", "#AEB6C2"]];

  // ---------- t743: unified 3D scene inputs (all from vizdata / central build) ----------
  const inLayer = (t: number[]) => layer < 0 || (layer === NL ? !t.length : t.includes(layer));
  const placeOf = new Map<number, string[]>(); for (const n of atlas.narrators) placeOf.set(n.id, Object.keys(n.p));
  const focusSet = (() => { if (focus == null || !fx) return null; const s2 = new Set<number>([focus]); for (const [id] of fx.sh) s2.add(id); for (const [id] of fx.st) s2.add(id); return s2; })();
  const focusPlaces = new Set<string>(); if (focusSet) for (const id of focusSet) for (const p of placeOf.get(id) ?? []) focusPlaces.add(p);
  const ownPlaces = new Set<string>(focus != null ? placeOf.get(focus) ?? [] : []);
  const cnt = new Map<string, number>();
  for (const n of atlas.narrators) { if (atlasSet && !atlasSet.has(n.id)) continue; if (!inLayer(n.t)) continue; for (const p of Object.keys(n.p)) cnt.set(p, (cnt.get(p) ?? 0) + 1); }
  const flowPlaces = new Set<string>(); if (analytic !== "none" || focus != null) { for (const f2 of (analytic === "travels" ? [] : [])) flowPlaces.add(f2); }
  const beacons0 = atlas.places.map((p) => ({ id: p.id, name: p.name, lat: p.lat, lon: p.lon, count: cnt.get(p.id) ?? 0, dim: focusSet ? !focusPlaces.has(p.id) : sel ? sel.id !== p.id : false, hi: ownPlaces.has(p.id) || sel?.id === p.id }));
  // ---------- the data dashboard: one source (vis / focus / cnt), linked both ways to the world ----------
  const dash = (() => { if (!vis || !net || !nsky) return null;
    const STAT = STATUS_LABELS as Record<number, string>;
    const top = <K,>(m: Map<K, number>, k = 6) => [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, k);
    const chips: { label: string; onClear: () => void }[] = [];
    if (layer >= 0) chips.push({ label: layer === NL ? "لم تُذكر طبقته" : net.scheme.layers[layer]?.short ?? "", onClear: () => { setLayer(-1); flyToLayer(-1); } });
    if (verdict >= 0) chips.push({ label: STAT[verdict] ?? "", onClear: () => setVerdict(-1) });
    if (book >= 0) chips.push({ label: BOOK_BY_ID[net.books[book]]?.title ?? "", onClear: () => setBook(-1) });
    if (ident != null) chips.push({ label: ident === "i" ? "معيَّن بترجمته" : ident === "m" ? "مشترك" : "لم يُربط بترجمته بعد", onClear: () => setIdent(null) });
    if (comp != null) chips.push({ label: "المصنّف: " + (nsky.authors?.find((a) => a[0] === comp)?.[4] ?? ""), onClear: () => setComp(null) });
    if (selPlace) chips.push({ label: atlas.places.find((p) => p.id === selPlace)?.name ?? "", onClear: () => setSelPlace(null) });
    if (focus != null) chips.push({ label: "راوٍ: " + (byId.get(focus)?.name ?? nm(focus)), onClear: () => setFocus(null) });
    // rows = all 13,398 narrators (or the query), or the selected narrator's relations
    const rel = focusSet ? new Set(focusSet) : null;
    const rows = rel ? allRows.filter((r) => rel.has(r[0])) : qRows ?? allRows;
    const vc = new Map<number, number>(), tc = new Map<number, number>(), bc = new Map<number, number>(), idc = new Map<string, number>(), cc = new Map<number, number>(); let ground = 0;
    const cmasks = (nsky.authors ?? []).map((a) => [a[0], a[2].reduce((m, b) => { const k = nsky.books.indexOf(b); return k >= 0 ? m | (1 << k) : m; }, 0)] as const);
    for (const r of rows) { vc.set(r[4], (vc.get(r[4]) ?? 0) + 1); tc.set(r[3], (tc.get(r[3]) ?? 0) + 1); if (placedIds.has(r[0])) ground++;
      for (let k = 0; k < nsky.books.length; k++) if (r[5] & (1 << k)) bc.set(k, (bc.get(k) ?? 0) + 1);
      const idk = r[4] === 0 ? "u" : r[4] === 5 || r[4] === 6 ? "m" : "i"; idc.set(idk, (idc.get(idk) ?? 0) + 1);
      for (const [aid, m] of cmasks) if (r[5] & m) cc.set(aid, (cc.get(aid) ?? 0) + 1); }
    const groups: DashGroup[] = [
      { id: "v", title: "الحكم في قاعدة التطبيق", hint: "اضغط لتصفية العالم", bars: top(vc, 7).map(([v, n]) => ({ key: "v" + v, label: STAT[v] ?? String(v), n, on: verdict === v, onTap: () => setVerdict(verdict === v ? -1 : v) })) },
      { id: "id", title: "التعيين", bars: [["i", "معيَّن بترجمته"], ["m", "مشترك"], ["u", "لم يُربط بترجمته بعد"]].map(([k, l]) => ({ key: "id" + k, label: l, n: idc.get(k) ?? 0, on: ident === k, onTap: () => setIdent(ident === k ? null : (k as "i" | "m" | "u")) })) },
      { id: "t", title: "الطبقة (أول طبقة منصوصة) — لكل راوٍ أول طبقة نُصّت له؛ أمّا تصفية العصر على الخريطة وعدّادها فتعدّ الراوي في كل طبقة نُصّت له، فقد يختلف العددان", hint: "بحسب الطبقة", bars: top(tc, 7).map(([l, n]) => ({ key: "t" + l, label: l >= NL ? "لم تُذكر طبقته" : net.scheme.layers[l]?.short ?? String(l), n, on: layer === l, color: layerColor(l), onTap: () => { const nl = layer === l ? -1 : l; setLayer(nl); flyToLayer(nl); } })) },
      { id: "c2", title: "المصنّفون (رواة في كتبهم)", bars: top(cc, 6).map(([aid, n]) => ({ key: "a" + aid, label: nsky.authors?.find((a) => a[0] === aid)?.[4] ?? String(aid), n, on: comp === aid, onTap: () => setComp(comp === aid ? null : aid) })) },
      { id: "b", title: "الرواة بحسب الكتاب", bars: top(bc, 6).map(([k, n]) => { const bid = nsky.books[k]; const ni = net.books.indexOf(bid); return { key: "b" + k, label: BOOK_BY_ID[bid]?.title ?? bid, n, on: ni >= 0 && book === ni, onTap: ni >= 0 ? () => setBook(book === ni ? -1 : ni) : undefined }; }) },
      { id: "c", title: "أكثر المدن (على الأرض)", bars: [...cnt.entries()].sort((x, y) => y[1] - x[1]).slice(0, 5).map(([id, n]) => ({ key: "c" + id, label: atlas.places.find((p) => p.id === id)?.name ?? id, n, on: selPlace === id, onTap: () => { setSelPlace(selPlace === id ? null : id); setSheet("half"); } })) },
      { id: "p", title: "الأرض والسماء", bars: [{ key: "pl", label: "على الأرض: له بلد منصوص", n: ground, on: false, color: "rgba(233,196,106,.55)" }, { key: "up", label: "في السماء: بلا بلد منصوص", n: rows.length - ground, on: false }] },
    ].filter((g2) => g2.bars.length) as DashGroup[];
    return { groups, chips, kpis: [{ label: "راويًا", value: rows.length.toLocaleString("en-US") }, { label: "على الأرض", value: ground.toLocaleString("en-US") }, { label: "في السماء", value: (rows.length - ground).toLocaleString("en-US") }, { label: "بلدًا", value: String(cnt.size) }], scope: rel ? "علاقات الراوي المختار" : qRows ? "نتيجة الاستعلام" : "كل الرواة الأفراد في القاعدة (عدا مداخل «عدّة» الجماعية: " + (nsky.groups_excluded ?? 0) + ")" }; })();
  const flows0 = (() => {
    const m = new Map<string, number>();
    const add = (a: number, b: number, k: number) => { const pa = placeOf.get(a), pb = placeOf.get(b); if (!pa || !pb) return; for (const x of pb) for (const y of pa) if (x !== y) m.set(x + ">" + y, (m.get(x + ">" + y) ?? 0) + k); };
    if (focus != null && fx) { for (const [id, k] of fx.sh) add(focus, id, k); for (const [id, k] of fx.st) add(id, focus, k); }
    else if (analytic === "flows" && view !== "net") for (const [a, b, k] of vis.edges) add(a, b, k);
    else if (qSet && analytic === "none" && view !== "net" && !jr) for (const [a, b, k] of vis.edges) { if (qSet.has(a) && qSet.has(b)) add(a, b, k); }
    else return [];
    return [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, focus != null ? 16 : 10).map(([k, c]) => { const [from, to] = k.split(">"); return { from, to, count: c, color: focus != null ? (ownPlaces.has(to) ? "#F3DC9A" : "#5FE0B4") : layer >= 0 ? layerColor(layer) : "#F3DC9A" }; });
  })();
  const arcs = (analytic === "travels" || focus != null) && view !== "net" ? atlas.travels.filter((t) => (focus != null ? t.n === focus : (!atlasSet || atlasSet.has(t.n)) && inLayer(atlas.narrators.find((n) => n.id === t.n)?.t ?? []))).map((t) => ({ from: t.frm, to: t.to, color: "#D9C79C", _c: layerColor(Math.min(...(atlas.narrators.find((n) => n.id === t.n)?.t ?? [13]))) })) : [];
  const stars0 = view === "both" ? atlas.narrators.filter((n) => (!atlasSet || atlasSet.has(n.id)) && inLayer(n.t)).slice(0, 2500).flatMap((n) => { const k = Object.keys(n.p)[0]; const p = atlas.places.find((x) => x.id === k); return p ? [{ lat: p.lat, lon: p.lon, color: "#E6D6A8" }] : []; }) : [];
  // journey (mode plugin) overrides the map layers while active; otherwise flows mode lights only the flow endpoints
  const J = jr ? journeyStops(jr, atlas, byId as Map<number, NetNode>) : null;
  const jCur = J ? J.stops[Math.min(jStep, J.stops.length - 1)] : null;
  // ---- compilers layer: marks at every attested city; the mashyakha drawn only for the selected compiler ----
  const eraOfYear = (y: number): number | null => { if (!imamsLife) return null; if (y > 260) return net.scheme.layers.some((l) => l.layer === 12) ? 12 : null; for (const k of Object.keys(imamsLife).map(Number).sort((a, b) => b - a)) { const [bo, di] = imamsLife[k]; if (y >= (bo ?? 0) && di != null && y <= di) return k; } return null; };
  const authRows = analytic === "authors" && view !== "net" && nsky?.authors ? nsky.authors.filter((a) => { if (layer < 0) return true; const dths = a[6] ?? []; if (dths.length && imamsLife) return dths.some(([y]) => eraOfYear(y) === layer); return (byId.get(a[0])?.t ?? []).includes(layer); }) : [];
  const authMarks0 = authRows.flatMap(([id, nm, , , sh]) => Object.keys(atlas.narrators.find((x) => x.id === id)?.p ?? {}).map((pl) => ({ id, name: sh || nm.split(" ").slice(0, 3).join(" "), place: pl, sel: authSel === id })));
  const authCityList = [...new Set(authMarks0.map((m) => m.place))]; const authMarks = authCityList.flatMap((pl, i) => { const ms = authMarks0.filter((m) => m.place === pl); return ms.length > 2 && !ms.some((m) => m.sel) && authCity !== pl ? [{ id: -(i + 1), name: ms.length + " مصنّفين", place: pl, sel: false }] : ms; });
  const authRow = authSel != null ? nsky?.authors?.find((x) => x[0] === authSel) ?? null : null;
  const authHome = authRow ? bestPlaceId(atlas.narrators.find((x) => x.id === authRow[0])?.p ?? {}) : null;
  const mashStats = (() => { if (!authRow) return null; const heads = Object.values(authRow[3]).flat(); const by = new Map<string, number>(); let sky = 0, unres = 0;
    const skyHeads: [number, string][] = []; for (const [nid, nm] of heads) { if (nid == null) { unres++; continue; } const an = atlas.narrators.find((x) => x.id === nid); const pl = an ? bestPlaceId(an.p) : null; if (pl) by.set(pl, (by.get(pl) ?? 0) + 1); else { sky++; if (!skyHeads.some((x) => x[0] === nid)) skyHeads.push([nid, nm]); } }
    return { heads, by, sky, unres, skyHeads }; })();
  const authFlows = authHome && mashStats ? [...mashStats.by.entries()].filter(([pl]) => pl !== authHome).map(([pl, c]) => ({ from: pl, to: authHome, count: c, color: "#E9C46A", unit: "رأس طريق في المشيخة" })) : null;
  const flows = J ? J.segs.filter((sg) => sg.upto <= jStep).map((sg) => ({ from: sg.from, to: sg.to, count: 1, color: "#F3DC9A", hot: sg.upto === jStep, unit: "حلقة في هذا الإسناد", width: 0.14 })) : authFlows ?? (analytic === "authors" ? [] : flows0);
  const fEnds = new Set(flows.flatMap((f) => [f.from, f.to]));
  const jPlaces = new Set(J ? J.stops.slice(0, jStep + 1).flatMap((x) => (x.place ? [x.place.id] : [])) : []);
  const authPlaces = new Set(authMarks.map((m) => m.place)); const authEnds = new Set([...(authFlows ?? []).flatMap((f) => [f.from, f.to])]);
  const beacons = analytic === "authors" && !J ? beacons0.map((b) => ({ ...b, dim: authSel != null ? !authEnds.has(b.id) && b.id !== authHome : !authPlaces.has(b.id) })) : J ? beacons0.map((b) => ({ ...b, dim: !jPlaces.has(b.id), hi: jCur?.place?.id === b.id })) : analytic === "flows" && focus == null && view !== "net" ? beacons0.map((b) => ({ ...b, dim: !fEnds.has(b.id) })) : beacons0;
  const stars = J ? J.stops.slice(0, jStep + 1).flatMap((x) => (x.star ? [{ lat: x.star.lat, lon: x.star.lon, color: "#E6F0FF", size: 2.8 }] : [])) : stars0;
  // ---- sky derivation: one filter dimension at a time; groups → sub-groups → stars ----
  const skyVisible = skyOn && !!nsky && !jr && analytic === "none" && focus == null && view !== "net";
  const skyRows = !nsky ? [] : nsky.rows.filter((r) => { if (qSet && !qSet.has(r[0])) return false; if (skyF === "all") return true; const [d, v] = skyF.split(":"); const k = Number(v);
    return d === "v" ? r[4] === k : d === "b" ? Math.floor(r[5] / Math.pow(2, k)) % 2 === 1 : d === "i" ? r[6].includes(k) : true; });
  const subOf = (r: NSky["rows"][number]) => (r[3] < (nsky?.unstated ?? 13) ? "S:" + r[3] : "U:" + BANDS.findIndex(([lo, hi]) => r[2] >= lo && r[2] <= hi));
  const openSkyFor = (id: number) => { const r = nsky?.rows.find((x) => x[0] === id); if (!r) return; setAnalytic("none"); setFocus(null); setJh(null); setJr(null); setEvSel(null); if (view === "net") setView("map"); setSkyOn(true); setSkyOpen(subOf(r)); setSkySel(id); setSheet("half"); };
  const skyState: SkyState | null = (() => {
    if (!skyVisible || !nsky) return null;
    const top = skyOpen ? skyOpen.split(":")[0] : null; const by = new Map<string, number>(); for (const r of skyRows) { const k = subOf(r); by.set(k, (by.get(k) ?? 0) + 1); }
    const nS = skyRows.filter((r) => r[3] < nsky.unstated).length, nU = skyRows.length - nS;
    const groups: SkyGroup[] = [];
    if (top !== "S") groups.push({ key: "S", label: "✦ بلا بلد · طبقتهم منصوصة", count: nS, color: "#E9D9A6", u: 0.22, tier: 0, dim: skySel != null });
    if (top !== "U") groups.push({ key: "U", label: "✦ بلا بلد ولا طبقة", count: nU, color: "#9DB4E0", u: 0.78, tier: 0, dim: skySel != null });
    if (top) { const subs = [...by.entries()].filter(([k, c]) => k.startsWith(top + ":") && c > 0).sort((a, b) => Number(a[0].split(":")[1]) - Number(b[0].split(":")[1]));
      const cu = top === "S" ? 0.22 : 0.78; subs.forEach(([k, c], i) => { const ix = Number(k.split(":")[1]);
        groups.push({ key: k, label: top === "S" ? net!.scheme.layers[ix]?.label ?? String(ix) : BANDS[ix]?.[2] ?? "", count: c, color: top === "S" ? layerColor(ix) : "#9DB4E0", u: cu + (subs.length > 1 ? (i / (subs.length - 1) - 0.5) * 0.42 : 0), tier: 1, dim: skySel != null && skyOpen !== k }); }); }
    const members: SkyMember[] = skyOpen && skyOpen.includes(":") ? skyRows.filter((r) => subOf(r) === skyOpen).slice(0, 1500).map((r) => ({ id: r[0], name: r[1], n: r[2], group: skyOpen })) : [];
    const threads: SkyThread[] = [];
    if (skySel != null && skyP) { const agg = new Map<string, SkyThread>(); const rowById = new Map(nsky.rows.map((r) => [r[0], r]));
      const add = (pid: number, cnt: number, isSh: boolean) => { const an = atlas.narrators.find((x) => x.id === pid); let key: string, from: SkyThread["from"], label: string;
        if (an) { const c = bestPlaceId(an.p); if (!c) return; key = "c:" + c; from = { city: c }; label = atlas.places.find((x) => x.id === c)?.name ?? c; }
        else { const r = rowById.get(pid); if (!r) return; if (members.some((m) => m.id === pid)) { key = "m:" + pid; from = { star: pid }; label = r[1]; } else { const g = subOf(r); const gk = skyOpen && g.split(":")[0] === skyOpen.split(":")[0] ? g : g.split(":")[0]; key = "g:" + gk; from = { group: gk }; label = groups.find((x) => x.key === gk)?.label ?? ""; } }
        const t = agg.get(key) ?? { from, count: 0, color: from.city ? (isSh ? "#F3DC9A" : "#5FE0B4") : "#BFD7FF", label }; t.count += cnt; agg.set(key, t); };
      for (const [pid, c] of skyP.sh) add(pid, c, true); for (const [pid, c] of skyP.st) add(pid, c, false);
      threads.push(...[...agg.values()].sort((a, b) => b.count - a.count).slice(0, 10)); }
    const selRow = skySel != null ? nsky.rows.find((r) => r[0] === skySel) : null;
    return { groups, members, open: skyOpen, sel: skySel, selGroup: selRow ? subOf(selRow) : null, threads };
  })();
  const skyCities = new Set((skyState?.threads ?? []).flatMap((t) => (t.from.city ? [t.from.city] : [])));
  const beaconsSky = skyState && skySel != null ? beacons.map((b) => ({ ...b, dim: !skyCities.has(b.id), hi: skyCities.has(b.id) })) : skyState && skyOpen ? beacons.map((b) => ({ ...b, dim: true })) : beacons;
  const flowTotal = flows.reduce((s2, f) => s2 + f.count, 0);
  const unplacedN = (mapCounts?.total ?? (mapCounts?.cov ? mapCounts.cov[1] : atlas.coverage.all_narrators)) - (mapCounts?.placed ?? 0);
  const sheetH = sheet === "peek" ? (phone ? 112 : 104) : sheet === "half" ? (phone ? "48dvh" : "52vh") : "86dvh";
  const anyDetail = (fn && fx) || sel || panel !== "none" || evSel || jr || jErr || jPick || (analytic === "authors" && view !== "net") || (skyState && (skyOpen || skySel != null));
  const chip = (on: boolean, col?: string): React.CSSProperties => ({ ...btn(on, col), minHeight: 36, padding: phone ? "6px 12px" : "6px 14px", fontSize: phone ? 14 : 14, borderRadius: 18, backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)", background: on ? "rgba(217,180,90,0.28)" : "rgba(8,12,22,0.62)" });
  const glass: React.CSSProperties = { background: "rgba(8,12,22,0.72)", border: "1px solid rgba(217,180,90,0.35)", borderRadius: 18, backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)", boxShadow: "0 10px 40px rgba(0,0,0,0.45)" };
  const dragStart = (e: React.PointerEvent) => { const y0 = e.clientY; const st0 = sheet; const up = (ev: PointerEvent) => { const dy = ev.clientY - y0; window.removeEventListener("pointerup", up); if (Math.abs(dy) < 6) { setSheet(st0 === "peek" ? "half" : "peek"); return; } if (dy < -40) setSheet(st0 === "peek" ? "half" : "full"); else if (dy > 40) setSheet(st0 === "full" ? "half" : "peek"); }; window.addEventListener("pointerup", up); };
  const examples: [string, () => void][] = [
    ["رحلة الإسناد: حديثٌ من الكافي", () => { setJh(JOURNEY_EXAMPLE); }],
    ["عالم راوٍ: إبراهيم بن هاشم", () => { setAnalytic("none"); pick(1843); setSheet("half"); }],
    ["آلة الزمن: عصر الصادق (ع)", () => { setFocus(null); setLayer(6); flyToLayer(6); setSheet("peek"); }],
    ["خيوط الرواية بين البلدان", () => { setFocus(null); setAnalytic("flows"); setSheet("peek"); }],
    ["الرحلات المنصوصة", () => { setFocus(null); setAnalytic("travels"); setSheet("peek"); }],
  ];

  return (
    <div dir="rtl" style={{ position: compact ? "relative" : "fixed", inset: compact ? undefined : 0, height: compact ? 640 : "100dvh", width: "100%", overflow: "hidden", color: INK.parchment, fontFamily: UI, background: "#060a14" }} data-testid="explorer">
      {/* stage: 3D map and network crossfade */}
      <div style={{ position: "absolute", inset: 0, opacity: view === "net" ? 0 : 1, transform: view === "net" ? "scale(1.06)" : "scale(1)", transition: "opacity .9s ease, transform 1.1s cubic-bezier(.2,.7,.2,1)", pointerEvents: view === "net" ? "none" : "auto" }}>
        {modOn && !brOn ? <div data-testid="modern-note" style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", ...(phone ? { bottom: 170 } : { top: 150 }), zIndex: 6, maxWidth: "92vw", padding: "4px 10px", borderRadius: 12, background: "rgba(12,16,30,.66)", color: "#EADDBE", font: "12.5px " + UI, textAlign: "center", pointerEvents: "none" }}>حدود الدول الحديثة (للمقارنة فقط) · المصدر: Natural Earth</div> : null}
        {brOn ? <div data-testid="borders-note" style={{ position: "absolute", left: "50%", transform: "translateX(-50%)", ...(phone ? { bottom: 170 } : { top: 150 }), zIndex: 6, maxWidth: "92vw", padding: "4px 10px", borderRadius: 12, background: "rgba(12,16,30,.66)", whiteSpace: phone ? "normal" : "nowrap", border: "1px solid rgba(242,223,180,.3)", color: "#EADDBE", font: "12.5px " + UI, textAlign: "center", pointerEvents: "none" }}>{brData && brYear ? <>«حدود تقريبية» · نحو {brYear}م{phone ? "" : " (أقرب لقطة في المصدر لعصر الإمام المختار)"} · المصدر: historical-basemaps (A. Ourednik، GPL-3.0)</> : layer < 1 ? <>اختر عصر إمام من شريط العصور لعرض الحدود التقريبية</> : <>لا تتوفر حدود مفتوحة لهذا العصر</>}</div> : null}
        {dash && net && view !== "net" && !jr && !skyOpen && skySel == null ? <Dashboard phone={phone} open={dashOpen} onToggle={() => setDashOpen((o) => !o)} scope={dash.scope} kpis={dash.kpis} groups={dash.groups} chips={dash.chips} onClearAll={() => { setLayer(-1); flyToLayer(-1); setVerdict(-1); setBook(-1); setComp(null); setIdent(null); setSelPlace(null); setFocus(null); }}
          era={{ value: layer >= NL ? -1 : layer, min: -1, max: NL - 1, label: layer < 0 || layer >= NL ? "كل العصور" : net.scheme.layers[layer]?.label ?? "", onChange: (v) => { setLayer(v); flyToLayer(v); }, playing: journey, onPlay: () => { setJourney((j) => !j); if (journey) { setLayer(-1); flyToLayer(-1); } } }} /> : null}
        {moonMenu !== "closed" && view !== "net" ? (() => { const closing = moonMenu === "closing";
          const host = typeof document !== "undefined" ? document.querySelector('[data-testid=geo-scene]')?.getBoundingClientRect() : null;
          const W = host?.width ?? 390, H = host?.height ?? 844;
          const mr = typeof document !== "undefined" ? document.querySelector('[data-testid=moon]')?.getBoundingClientRect() : null;
          const mmx = mr && host ? mr.left + mr.width / 2 - host.left : W / 2, mmy = mr && host ? mr.top + mr.height / 2 - host.top : H * 0.4;
          const items = ([
              [night ? "النهار" : "الليل", () => setNight(!night), false],
              [journey ? "إيقاف تشغيل العصور" : "تشغيل العصور طبقةً طبقة", () => { setJourney((j) => !j); if (journey) { setLayer(-1); flyToLayer(-1); } }, journey],
              [dashOpen ? "إخفاء لوحة البيانات" : "لوحة البيانات", () => setDashOpen((o) => !o), dashOpen],
              ["رحلة الإسناد", () => { if (focus != null) void startJourneyFor(focus); else setJh(JOURNEY_EXAMPLE); }, false],
              ["الأحداث", () => setEvLayers((m) => ({ ...m, riwaya: !(m.riwaya || m.aimma), aimma: !(m.riwaya || m.aimma) })), !!(evLayers.riwaya || evLayers.aimma)],
              ["الحدود التاريخية", () => setBrOn((b) => !b), brOn],
              ["المصنّفون", () => setAnalytic(analytic === "authors" ? "none" : "authors"), analytic === "authors"],
              ["السماء", () => setSkyOn((x) => !x), skyOn],
              ["إعادة ضبط العرض", () => { setLayer(-1); flyToLayer(-1); setVerdict(-1); setBook(-1); setComp(null); setIdent(null); setSelPlace(null); setFocus(null); setAnalytic("none"); setGeoCam({ lon: 46, lat: 30, dist: phone ? 62 : 46, tilt: 0.85, t: Date.now() }); }, false],
            ] as [string, () => void, boolean][]);
          const ic = ["◐", "▶", "▦", "↝", "✧", "▱", "❖", "✦", "⟲"];
          const labs = [night ? "النهار" : "الليل", "تشغيل العصور", "لوحة البيانات", "رحلة الإسناد", "الأحداث", "الحدود", "المصنّفون", "السماء", "إعادة الضبط"];
          const R = phone ? 100 : 132, ext = R + 30;
          const cx = Math.max(ext + 8, Math.min(W - ext - 8, mmx)), cy = Math.max(ext + (phone ? 120 : 110), Math.min(H - ext - 140, mmy));
          const close = () => { setMoonMenu("closing"); setTimeout(() => setMoonMenu("closed"), 380); };
          return <div data-testid="moon-menu" onClick={close} style={{ position: "absolute", inset: 0, zIndex: 30, background: "radial-gradient(circle at " + mmx + "px " + mmy + "px, rgba(0,2,8,0) 0px, rgba(0,2,8,0) 34px, rgba(0,2,8,.7) 90px, rgba(0,2,8,.86) 100%)", opacity: closing ? 0 : 1, transition: "opacity .36s ease", animation: closing ? undefined : "exIn .36s ease" }}>
            <style>{"@keyframes moonRing{from{opacity:0;transform:translate(-50%,-50%) scale(.35)}to{opacity:1;transform:translate(-50%,-50%) scale(1)}}"}</style>
            <div style={{ position: "absolute", left: cx, top: cy, width: 92, height: 92, transform: "translate(-50%,-50%)", borderRadius: "50%", boxShadow: "0 0 40px 10px rgba(200,215,255,.18)", pointerEvents: "none" }} />
            {items.map(([, fn, on], i) => { const ang = (-90 + i * 40) * Math.PI / 180; const x = cx + Math.cos(ang) * R, y = cy + Math.sin(ang) * R;
              const lx = Math.cos(ang), ly = Math.sin(ang); const side = lx > 0.35 ? "r" : lx < -0.35 ? "l" : "c";
              const labStyle: React.CSSProperties = side === "c" ? { left: "50%", transform: "translateX(-50%)", ...(ly < 0 ? { bottom: 46 } : { top: 46 }) } : side === "r" ? { left: 46, top: "50%", transform: "translateY(-50%)" } : { right: 46, top: "50%", transform: "translateY(-50%)" };
              return <button key={i} data-testid={"moon-item-" + i} onClick={(e) => { e.stopPropagation(); fn(); }} style={{ position: "absolute", left: x, top: y, width: 44, height: 44, padding: 0, background: "none", border: "none", cursor: "pointer", transform: "translate(-50%,-50%)", animation: "moonRing .5s cubic-bezier(.2,.8,.2,1) both", animationDelay: (i * 0.03) + "s" }}>
                <span style={{ width: 42, height: 42, borderRadius: 21, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 19, color: on ? "#fff4d6" : "#e3ebff", background: on ? "radial-gradient(circle,rgba(243,220,154,.45),rgba(243,220,154,.1) 72%)" : "radial-gradient(circle,rgba(170,195,255,.2),rgba(10,16,34,.55) 78%)", border: "1px solid " + (on ? "rgba(243,220,154,.75)" : "rgba(200,216,255,.32)"), boxShadow: on ? "0 0 18px 4px rgba(243,220,154,.45)" : "0 0 12px rgba(150,180,255,.2)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }}>{ic[i]}</span>
                <span style={{ position: "absolute", ...labStyle, font: "500 12.5px 'IBM Plex Sans Arabic',sans-serif", color: "#f1f4ff", textShadow: "0 1px 4px #000,0 0 8px #000", whiteSpace: "nowrap", pointerEvents: "none" }}>{labs[i]}</span>
              </button>; })}
          </div>; })() : null}
        <GeoScene menuOpen={moonMenu !== "closed"} onMoon={() => { if (moonMenu === "open") { setMoonMenu("closing"); setTimeout(() => setMoonMenu("closed"), 380); } else setMoonMenu("open"); }} focusBlur={!phone && (focus != null || skySel != null || authSel != null)} modern={modOn ? modern : null} rivers={rivers} borders={brOn && brData ? brData.feats : null} variant={variant} beacons={beaconsSky} sky={skyState} topInset={phone ? (jr || skyOpen || skySel != null ? 72 : pop ? 340 : 118) : 130} onSkyGroup={(k) => { setSkyOpen(k); setSkySel(null); setSheet("half"); }} onSkyPick={(id) => { setSkySel(id); setSheet("half"); }} flows={flows} arcs={arcs} stars={stars} events={eventsOn && !jr && skySel == null && !skyOpen ? eraEvents : []} onEvent={(ev) => { setEvSel(ev); setSheet("half"); }} authors={authMarks} onAuthor={(id) => { if (id < 0) { const pl = authCityList[-id - 1]; setAuthCity(pl ?? null); setAuthSel(null); setSheet("half"); return; } setAuthSel(id); setSheet("half"); const pl = bestPlaceId(atlas.narrators.find((x) => x.id === id)?.p ?? {}); const pp = atlas.places.find((x) => x.id === pl); if (pp) setGeoCam({ lon: pp.lon, lat: pp.lat - (phone ? 3 : 1), dist: phone ? 70 : 54, tilt: 0.85, t: Date.now() }); }} night={night} onPlace={(id) => { setSelPlace(id); setEvSel(null); setSheet("half"); const pl = atlas.places.find((x) => x.id === id); if (pl) setGeoCam({ lon: pl.lon, lat: pl.lat - (phone ? 2 : 0.6), dist: phone ? 46 : 36, tilt: 0.9, t: Date.now() }); }}
          onEmpty={() => { setPop(null);  if (jr) return; setSelPlace(null); setEvSel(null); setSkySel(null); setSheet("peek"); }}
          cam={geoCam} reduced={reduced} accent={layer >= 0 ? layerColor(layer) : "#F3DC9A"} onTier={setTier} />
      </div>
      <div style={{ position: "absolute", inset: 0, opacity: view === "net" ? 1 : 0, transform: view === "net" ? "scale(1)" : "scale(0.9)", transition: "opacity .9s ease, transform 1.1s cubic-bezier(.2,.7,.2,1)", pointerEvents: view === "net" ? "auto" : "none", background: "radial-gradient(ellipse at center,#121b33,#05070d 70%)" }}>
        <TabaqaNet nodes={graph.nodes} edges={vis.edges} layers={net.scheme.layers} unstated={net.unstated} visible={vis.nodes} focus={focus} onFocus={(id) => { setFocus(id); if (id != null) { flyToNarrator(id); setSheet("half"); } }} onHover={setHoverN} glide={glide} selLayers={new Set(layer >= 0 ? [layer] : [])} reduced={reduced} />
      </div>
      {hoverN && view === "net" ? <div style={{ position: "absolute", left: Math.min(hoverN.x + 12, 9999), top: hoverN.y + 12, ...glass, borderRadius: 10, padding: "8px 10px", pointerEvents: "none", maxWidth: 250 }}>
        <div style={{ font: "17px " + FONT, color: INK.goldHi }}>{hoverN.n.name}</div>
        <div style={{ fontSize: 12, color: INK.muted }}>{CLASS_AR[hoverN.n.c]} · {hoverN.n.n.toLocaleString("en-US")}</div>
        <div style={{ fontSize: 12 }}>{hoverN.n.t.length ? hoverN.n.t.map((t) => net.scheme.layers[t]?.label).join("، ") : "لم تُذكر طبقته"}</div>
      </div> : null}
      {/* floating top bar */}
      <div style={{ position: "absolute", top: "calc(env(safe-area-inset-top) + 10px)", insetInline: 10, display: "flex", flexDirection: "column", gap: 8, pointerEvents: "none" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, pointerEvents: "auto" }}>
          {!compact ? <button onClick={() => router.back()} style={{ ...chip(false), width: 40, padding: 0 }} aria-label="رجوع">→</button> : null}
          {!compact ? <div style={{ font: (phone ? "22px " : "26px ") + FONT, color: "#FBEBC0", textShadow: "0 1px 0 rgba(0,0,0,.6), 0 0 14px rgba(243,220,154,.35)", whiteSpace: "nowrap", background: "linear-gradient(180deg,rgba(10,14,26,.82),rgba(10,14,26,.66))", border: "1px solid rgba(217,180,90,.45)", borderRadius: 20, padding: phone ? "2px 14px 4px" : "2px 18px 5px", backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)", boxShadow: "0 6px 24px rgba(0,0,0,.35)" }}>أطلس الرواة</div> : null}
          <span style={{ flex: 1 }} />
          <span style={{ position: "relative" }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={pickFor === "focus" ? "ابحث عن راوٍ" : "اختر الراوي " + (pickFor === "a" ? "الأول" : "الثاني")} style={{ ...chip(!!q), width: phone ? 100 : 220, outline: "none", color: INK.parchment }} data-testid="explorer-search" />
            {hits.length || skyHits.length ? <div style={{ position: "absolute", top: 42, left: 0, zIndex: 9, ...glass, borderRadius: 12, minWidth: 240, overflow: "hidden" }}>
              {skyHits.map((r) => <div key={"s" + r[0]} onClick={() => { setQ(""); openSkyFor(r[0]); }} style={{ padding: "10px 12px", minHeight: 44, cursor: "pointer", font: "16px " + FONT, borderBottom: "1px solid rgba(217,180,90,.12)", color: "#DCE8FF" }}>✦ {r[1]} <span style={{ color: INK.muted, fontSize: 11 }}>في السماء · {r[2]}</span></div>)}
              {hits.map((n) => <div key={n.id} onClick={() => pick(n.id)} style={{ padding: "10px 12px", minHeight: 44, cursor: "pointer", font: "16px " + FONT, borderBottom: "1px solid rgba(217,180,90,.12)" }}>{n.name} <span style={{ color: INK.muted, fontSize: 11 }}>{n.n}</span></div>)}</div> : null}
          </span>
          <button style={{ ...chip(false), width: 40, padding: 0 }} onClick={() => setNight(!night)} title={night ? "نهار" : "ليل"} aria-label={night ? "النهار" : "الليل"} data-testid="daynight">{night ? "☀" : "☾"}</button>
          <button style={{ ...chip(false), width: 40, padding: 0 }} onClick={share} title="مشاركة هذه الحالة" data-testid="share">⤴</button>
          <button style={{ ...chip(menu), width: 40, padding: 0 }} onClick={() => setMenu((m) => !m)} aria-label="القائمة" data-testid="menu">☰</button>
        </div>
        {!phone ? <>
        <div style={{ display: jr || skyOpen || skySel != null ? "none" : "flex", gap: 8, pointerEvents: "auto", flexWrap: "wrap" }}>
          <span style={{ display: "inline-flex", ...glass, borderRadius: 18, overflow: "hidden", padding: 2 }} data-testid="view-switch">
            {([["map", "الخريطة"], ["both", "الرواة على الخريطة"], ["net", "شبكة الطبقات"]] as const).map(([k, lab2]) => <button key={k} onClick={() => setView(k)} style={{ ...btn(view === k), border: "none", borderRadius: 16, minHeight: 34, fontSize: 13.5, padding: "4px 12px", background: view === k ? "linear-gradient(180deg,#e9c977,#b98d34)" : "transparent", color: view === k ? "#1a1205" : INK.parchment }}>{lab2}</button>)}
          </span>
          {view !== "net" ? <span style={{ display: "flex", gap: 6, maxWidth: "100%", overflowX: "auto", scrollbarWidth: "none", WebkitOverflowScrolling: "touch" } as React.CSSProperties} data-testid="analytic">
            {([["none", "هادئ"], ["flows", "خيوط الرواية"], ["travels", "الرحلات"], ["authors", "المصنّفون"]] as const).map(([k, lab2]) => <button key={k} onClick={() => { setAnalytic(k); if (k !== "none") setFocus(null); }} style={{ ...chip(analytic === k), flex: "0 0 auto" }}>{lab2}</button>)}<button data-testid="borders" onClick={() => setBrOn((v) => !v)} style={{ ...chip(brOn), flex: "0 0 auto" }}>حدود الدول</button><button data-testid="borders-modern" onClick={() => setModOn((v) => !v)} style={{ ...chip(modOn), flex: "0 0 auto" }}>حدود حديثة</button>
          <button style={{ ...chip(jPick, "#9FE6C8"), flex: "0 0 auto" }} onClick={() => { setJPick(!jPick); setSheet("half"); }} data-testid="journey-open">رحلة الإسناد</button>
          </span> : null}
        </div>
        <div style={{ display: jr || skyOpen || skySel != null ? "none" : "flex", gap: 6, overflowX: "auto", pointerEvents: "auto", paddingBottom: 2, scrollbarWidth: "none" }} data-testid="era-bar">
          <button style={{ ...chip(layer < 0), flex: "0 0 auto" }} onClick={() => { setLayer(-1); flyToLayer(-1); }}>كل العصور</button>
          {net.scheme.layers.map((l) => <button key={l.layer} style={chip(layer === l.layer, layerColor(l.layer))} onClick={() => { setLayer(l.layer); flyToLayer(l.layer); }}><span style={{ color: layerColor(l.layer) }}>●</span> {l.short}</button>)}
          <button style={{ ...chip(layer === NL), flex: "0 0 auto" }} onClick={() => setLayer(NL)}>لم تُذكر طبقته</button>
        </div>
        </> : jr || skyOpen || skySel != null ? null : <>
        <div style={{ display: "flex", gap: 8, pointerEvents: "auto", alignItems: "center" }} data-testid="phone-bar">
          <button data-testid="mode-chip" onClick={() => setPop(pop === "mode" ? null : "mode")} style={{ ...chip(pop === "mode"), flex: "0 0 auto" }}>{({ map: "الخريطة", both: "الرواة على الخريطة", net: "شبكة الطبقات" } as Record<string, string>)[view]}{view !== "net" && analytic !== "none" ? " · " + ({ flows: "خيوط الرواية", travels: "الرحلات", authors: "المصنّفون" } as Record<string, string>)[analytic] : ""} ▾</button>
          <button data-testid="era-chip" onClick={() => setPop(pop === "era" ? null : "era")} style={{ ...chip(pop === "era" || layer >= 0), flex: "0 0 auto" }}>{layer < 0 ? "كل العصور" : layer === NL ? "لم تُذكر طبقته" : <><span style={{ color: layerColor(layer) }}>●</span> {net.scheme.layers.find((l) => l.layer === layer)?.short ?? ""}</>} ▾</button>
          {brOn ? <button onClick={() => setBrOn(false)} style={{ ...chip(true), flex: "0 0 auto" }}>الحدود ✕</button> : null}
        </div>
        {pop ? <div data-testid="phone-pop" style={{ ...glass, pointerEvents: "auto", display: "flex", flexWrap: "wrap", gap: 6, padding: 8, borderRadius: 14, maxHeight: "46vh", overflowY: "auto" }}>
          {pop === "mode" ? <>
            {([["map", "الخريطة"], ["both", "الرواة على الخريطة"], ["net", "شبكة الطبقات"]] as const).map(([k, lab2]) => <button key={k} onClick={() => { setView(k); setPop(null); }} style={chip(view === k)}>{lab2}</button>)}
            {view !== "net" ? <>
              <div style={{ flexBasis: "100%", height: 1, background: "rgba(217,180,90,.18)" }} />
              {([["none", "هادئ"], ["flows", "خيوط الرواية"], ["travels", "الرحلات"], ["authors", "المصنّفون"]] as const).map(([k, lab2]) => <button key={k} onClick={() => { setAnalytic(k); if (k !== "none") setFocus(null); setPop(null); }} style={chip(analytic === k)}>{lab2}</button>)}
              <button data-testid="borders" onClick={() => { setBrOn((v) => !v); setPop(null); }} style={chip(brOn)}>حدود الدول</button>
              <button data-testid="borders-modern" onClick={() => { setModOn((v) => !v); setPop(null); }} style={chip(modOn)}>حدود حديثة</button>
              <button style={chip(jPick, "#9FE6C8")} onClick={() => { setJPick(!jPick); setSheet("half"); setPop(null); }} data-testid="journey-open">رحلة الإسناد</button>
            </> : null}
          </> : <>
            <button style={chip(layer < 0)} onClick={() => { setLayer(-1); flyToLayer(-1); setPop(null); }}>كل العصور</button>
            {net.scheme.layers.map((l) => <button key={l.layer} style={chip(layer === l.layer, layerColor(l.layer))} onClick={() => { setLayer(l.layer); flyToLayer(l.layer); setPop(null); }}><span style={{ color: layerColor(l.layer) }}>●</span> {l.short}</button>)}
            <button style={chip(layer === NL)} onClick={() => { setLayer(NL); setPop(null); }}>لم تُذكر طبقته</button>
          </>}
        </div> : null}
        </>}
      </div>
      {toast ? <div style={{ position: "absolute", top: "40%", left: "50%", transform: "translateX(-50%)", ...glass, padding: "10px 16px", fontSize: 15 }}>{toast}</div> : null}

      {menu ? <div style={{ position: "absolute", top: "calc(env(safe-area-inset-top) + 58px)", left: 10, width: phone ? "calc(100% - 20px)" : 320, ...glass, padding: 10, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, zIndex: 20, animation: "exIn .25s ease" }} data-testid="menu-sheet">
        {([["rank", "الترتيب"], ["compare", "قارن راويين"], ["layers", "الطبقات المعروضة"]] as const).map(([k, lab2]) => <button key={k} style={{ ...chip(panel === k), flex: "0 0 auto" }} onClick={() => { setPanel((p2) => (p2 === k ? "none" : k)); setSheet("half"); setMenu(false); }}>{lab2}</button>)}
        <button style={{ ...chip(journey), flex: "0 0 auto" }} onClick={() => { setJourney((j) => !j); if (journey) { setLayer(-1); flyToLayer(-1); } setMenu(false); }}>{journey ? "❚❚ إيقاف آلة الزمن" : "▶ آلة الزمن عبر الطبقات"}</button>
        <div style={{ gridColumn: "1 / -1", display: "flex", flexDirection: "column", gap: 6 }} data-testid="event-layers"><span style={{ fontSize: 13, color: INK.muted }}>طبقات الأحداث (إضافة تحريرية من المكتبة، ليست من بيانات الرجال):</span>{EV_LAYERS.map(([k, lab2, col]) => <button key={k} style={{ ...chip(evLayers[k], col), textAlign: "right" }} onClick={() => setEvLayers((o) => ({ ...o, [k]: !o[k] }))}><span style={{ color: col }}>⚑</span> {lab2} · {allEvents.filter((x) => (x.layer ?? "riwaya") === k).length}</button>)}</div>
        <button style={{ ...chip(false), flex: "0 0 auto" }} onClick={() => { setGuide(true); setMenu(false); }}>كيف أقرأ هذا؟</button>
        <span style={{ gridColumn: "1 / -1", display: "flex", gap: 8, alignItems: "center" }} data-testid="variant"><span style={{ fontSize: 13, color: INK.muted }}>أسلوب الخريطة:</span><button style={{ ...chip(variant === "real"), flex: "0 0 auto" }} onClick={() => setVariant("real")}>واقعي</button><button style={{ ...chip(variant === "toon"), flex: "0 0 auto" }} onClick={() => setVariant("toon")}>مجسّم</button></span>
        {view !== "map" ? <select value={book} onChange={(e) => setBook(Number(e.target.value))} style={{ ...chip(book >= 0), gridColumn: "1 / -1" }}><option value={-1}>كل الكتب</option>{net.books.map((b, i) => <option key={b} value={i}>{BOOK_BY_ID[b]?.title ?? b}</option>)}</select> : null}
        {view !== "map" ? <select value={verdict} onChange={(e) => setVerdict(Number(e.target.value))} style={{ ...chip(verdict >= 0), gridColumn: "1 / -1" }}><option value={-1}>الحكم في قاعدة التطبيق: الكل</option>{Object.entries(STATUS_LABELS).map(([k, l2]) => <option key={k} value={k}>{String(l2)}</option>)}</select> : null}
        {eventsOn && allEvents.length ? <div style={{ gridColumn: "1 / -1", display: "flex", gap: 6, flexWrap: "wrap" }}>{evTypesAll.map(([ty, lab]) => <button key={"t-" + ty} data-testid="event-type" onClick={() => setEvOff((o) => { const n2 = new Set(o); if (n2.has(ty)) n2.delete(ty); else n2.add(ty); return n2; })} style={{ ...chip(!evOff.has(ty), EVENT_COLOR[ty]), fontSize: 13 }}><span style={{ color: EVENT_COLOR[ty] }}>●</span> {lab}</button>)}</div> : null}
        <div style={{ gridColumn: "1 / -1", fontSize: 11.5, color: INK.muted, lineHeight: "17px" }}>الخريطة: Natural Earth (ملك عام) · التضاريس: Terrain Tiles من Mapzen/AWS (SRTM وGMTED2010 وETOPO1) · البيانات: القاعدة المركزية للتطبيق.</div>
      </div> : null}
      {/* bottom sheet: stats (peek) → details on demand; iOS safe-area aware */}
      <div style={{ position: "absolute", left: phone ? 0 : "auto", right: phone ? 0 : 14, bottom: phone ? 0 : 14, width: phone ? "auto" : 400, height: sheetH, maxHeight: phone ? "86dvh" : "calc(100% - 150px)", ...glass, borderRadius: phone ? "22px 22px 0 0" : 20, borderBottom: phone ? "none" : glass.border, display: "flex", flexDirection: "column", transition: "height .38s cubic-bezier(.2,.8,.2,1)", paddingBottom: phone ? "calc(env(safe-area-inset-bottom) + 10px)" : 10, zIndex: 15 }} data-testid="sheet" data-state={sheet}>
        <div onPointerDown={dragStart} style={{ padding: "8px 16px 4px", cursor: "grab", touchAction: "none" }}>
          <div style={{ width: 44, height: 5, borderRadius: 3, background: "rgba(243,220,154,.55)", margin: "0 auto 8px" }} />
          <div data-testid="explorer-stats">
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
              <span style={{ font: (phone ? "20px " : "21px ") + FONT, color: INK.goldHi }}>{layer < 0 ? "كل العصور" : layer === NL ? "لم تُذكر طبقته" : net.scheme.layers[layer]?.label}{lab ? " · نتائج البحث" : ""}</span>
            </div>
            <div style={{ fontSize: 15, lineHeight: "24px", marginTop: 2 }}>
              <b data-testid="viz-placed" style={{ color: INK.goldHi, fontSize: 18 }}>{(qRows ? qRows.filter((r) => placedIds.has(r[0])).length : mapCounts?.placed ?? 0).toLocaleString("en-US")}</b> راويًا لهم بلد منصوص · <b style={{ fontSize: 18 }}>{(qRows ? qRows.filter((r) => !placedIds.has(r[0])).length : unplacedN).toLocaleString("en-US")}</b> بلا بلد منصوص
            </div>
          </div>
        </div>
        <div style={{ flex: 1, overflowY: "auto", padding: "4px 16px 8px", WebkitOverflowScrolling: "touch", visibility: sheet === "peek" ? "hidden" : "visible" }} data-testid="explorer-panel">
          {!anyDetail ? <div style={{ fontSize: 14.5, lineHeight: "24px" }}>
            {lab ? <div data-testid="lab-viz-hadiths">أحاديث النتائج: <b>{lab.hadiths.toLocaleString("en-US")}</b> · منها في أسانيدها زوج راويين: <b>{lab.withPairs.toLocaleString("en-US")}</b></div> : null}
            <div>الرواة في الشبكة: <b data-testid="viz-nodes">{vis.nodes.size.toLocaleString("en-US")}</b> · الروابط: <b>{vis.edges.length.toLocaleString("en-US")}</b> · مواضع الرواية: <b data-testid="viz-pairs">{vis.pairs.toLocaleString("en-US")}</b></div>
            <div>المواضع على الخريطة: {mapCounts?.places} · الرحلات المنصوصة: {mapCounts?.travels}{mapCounts?.total != null ? " · من " + mapCounts.total + " راويًا في النتائج" : mapCounts?.cov ? " · من " + mapCounts.cov[1] + " راويًا في هذه الطبقة" : " · من " + atlas.coverage.all_narrators.toLocaleString("en-US") + " راويًا"}</div>
            {flows.length ? <div style={{ color: INK.goldHi }}>خيوط الرواية المعروضة: أقوى {flows.length} مسارات بين البلدان ({flowTotal.toLocaleString("en-US")} زوج رواية)، وسُمك الخيط بعدد الأزواج.</div> : null}
            {nsky ? <div data-testid="sky-summary" style={{ color: "#DCE8FF" }}>✦ في السماء: <b>{nsky.unplaced.toLocaleString("en-US")}</b> راويًا لم يُنصّ على بلدهم (من {nsky.all_narrators.toLocaleString("en-US")})، لا يوضعون على مدينة. اضغط إحدى السحابتين لتفتحها، أو ابحث عن راوٍ.</div> : null}
            <div style={{ marginTop: 8, color: INK.gold }}>كيف تقرأ الخريطة؟</div>
            <div style={{ color: INK.parchment }}>كل منارة ذهبية بلدٌ نصّ علماء الرجال على صلة رواةٍ به، وحجمها بعدد الرواة. الرايات أحداث سياق تاريخي من إضافة المكتبة (ليست من علم الرجال)؛ اضغطها لترى مصدرها. اختر عصر إمام من الشريط أعلاه.</div>
            <div style={{ marginTop: 8, color: INK.gold }}>جرّب:</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 4 }}>{examples.map(([t, f]) => <button key={t} style={{ ...chip(false), flex: "0 0 auto" }} onClick={f} data-testid="example">{t}</button>)}</div>
          </div> : null}
            {skyState && (skyOpen || skySel != null) ? (() => {
              const row = skySel != null ? nsky!.rows.find((r) => r[0] === skySel) : null; const NS = nsky!;
              const grp = skyOpen ? skyState.groups.find((g) => g.key === skyOpen) : null;
              const openLabel = skyOpen ? (skyOpen.includes(":") ? (skyOpen.startsWith("S") ? net.scheme.layers[Number(skyOpen.split(":")[1])]?.label : BANDS[Number(skyOpen.split(":")[1])]?.[2]) : skyOpen === "S" ? "بلا بلد منصوص · طبقتهم منصوصة" : "بلا بلد ولا طبقة منصوصين") : "";
              const openCount = skyOpen ? skyRows.filter((r) => (skyOpen.includes(":") ? subOf(r) === skyOpen : subOf(r).startsWith(skyOpen + ":"))).length : 0;
              return <div data-testid="sky-card" style={{ animation: "exIn .35s ease" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                  <span style={{ font: "21px " + FONT, color: "#DCE8FF" }}>سماء الرواة</span>
                  <span style={{ display: "flex", gap: 6 }}>
                    {skySel != null ? <button style={{ ...chip(false), flex: "0 0 auto" }} onClick={() => setSkySel(null)}>رجوع</button> : skyOpen && skyOpen.includes(":") ? <button style={{ ...chip(false), flex: "0 0 auto" }} onClick={() => setSkyOpen(skyOpen.split(":")[0])}>رجوع</button> : null}
                    <button style={{ ...chip(false), flex: "0 0 auto" }} onClick={() => { setSkySel(null); setSkyOpen(null); setGeoCam({ lon: 47.5, lat: 32.5, dist: phone ? 62 : 46, tilt: 0.85, t: Date.now() }); }}>إغلاق</button></span></div>
                <div style={{ fontSize: 13.5, color: INK.muted }}>رواةٌ لم ينصّ علماء الرجال على بلدٍ لهم، فهم في السماء لا على الأرض، ولا يُنسب أحدٌ منهم إلى مدينة.</div>
                {row ? <div key={row[0]} style={{ ...glass, padding: "12px 14px", borderRadius: 14, marginTop: 8, animation: "exIn .45s cubic-bezier(.2,.8,.2,1)" }}>
                  <div style={{ font: "24px " + FONT, color: "#FFE6A8" }}>{row[1]}</div>
                  <div style={{ fontSize: 14.5 }}>الطبقة: {row[3] < NS.unstated ? net.scheme.layers[row[3]]?.label : "لم تُنصّ طبقته في تقسيم الطوسي"} · الحكم في القاعدة: {STATUS_LABELS[row[4]] ?? ""}</div>
                  {row[6].length ? <div style={{ fontSize: 14.5 }}>عدّه علماء الرجال في: {row[6].map((k) => net.scheme.layers[k]?.label ?? k).join("، ")}</div> : null}
                  <div style={{ fontSize: 14.5 }}>أحاديثه في الأسانيد المفكّكة (عدٌّ محسوب): <b>{row[2].toLocaleString("en-US")}</b></div>
                  <div style={{ fontSize: 13.5, color: INK.muted }}>ورد في: {NS.books.filter((_, i) => Math.floor(row[5] / Math.pow(2, i)) % 2 === 1).map((b) => BOOK_BY_ID[b]?.title ?? b).join("، ") || "—"}</div>
                  {skyP ? ([["شيوخه (روى عنهم)", skyP.sh, INK.goldHi], ["تلامذته (رووا عنه)", skyP.st, "#5FE0B4"]] as const).map(([t, L, col]) => L.length ? <div key={t} style={{ marginTop: 6 }}><div style={{ color: col, fontSize: 13 }}>{t} — بعدد أزواج الإسناد:</div>
                    <div style={{ fontSize: 14.5, lineHeight: "23px" }}>{L.slice(0, 8).map(([pid, c]) => { const placed = atlas.narrators.find((x) => x.id === pid); return <span key={pid} style={{ cursor: "pointer", marginInlineEnd: 10, whiteSpace: "nowrap" }} onClick={() => { if (placed) { setSkySel(null); setSkyOpen(null); pick(pid); } else openSkyFor(pid); }}>{placed ? "◆" : "✦"} {skyP.names[pid] ?? pid} <span style={{ color: INK.muted, fontSize: 12 }}>{c}</span></span>; })}</div></div> : null) : <div style={{ fontSize: 13, color: INK.muted, marginTop: 6 }}>جارٍ جمع شيوخه وتلامذته من الأسانيد…</div>}
                  <div style={{ fontSize: 12.5, color: INK.muted, marginTop: 6 }}>الخيوط: ◆ إلى بلدٍ منصوص على الأرض، و✦ إلى رواةٍ في السماء (مجمّعةً بحسب سحابتهم). سُمك الخيط بعدد الأزواج.</div>
                  <button style={{ ...chip(false), marginTop: 8 }} onClick={() => router.push(("/narrator/" + row[0]) as never)}>ترجمته كاملة ←</button> <button data-testid="sky-journey" style={{ ...chip(false, "#9FE6C8"), marginTop: 8 }} onClick={() => void startJourneyFor(row[0])}>رحلة إسناد عبر أحد أحاديثه</button>
                </div> : <div style={{ marginTop: 8 }}>
                  <div style={{ font: "19px " + FONT, color: "#DCE8FF" }}>{openLabel} <span style={{ fontSize: 14, color: INK.muted }}>{openCount.toLocaleString("en-US")} راويًا</span></div>
                  {skyOpen && !skyOpen.includes(":") ? <div style={{ fontSize: 14, color: INK.parchment }}>{skyOpen === "S" ? "مجمّعون بحسب طبقتهم المنصوصة (أبواب رجال الطوسي)." : "لم تُنصّ طبقتهم في هذا التقسيم؛ فجُمّعوا بعدد أحاديثهم في الأسانيد (عدٌّ محسوب لا حكم)."} اضغط سحابةً صغيرة لتفتحها.</div> : null}
                  {skyOpen && skyOpen.includes(":") ? <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>{skyRows.filter((r) => subOf(r) === skyOpen).slice(0, 10).map((r) => <button key={r[0]} style={{ ...chip(false), font: "15px " + FONT }} onClick={() => setSkySel(r[0])}>✦ {r[1]}</button>)}</div> : null}
                  {grp ? null : null}
                </div>}
                <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 10 }}><span style={{ fontSize: 13, color: INK.muted }}>تصفية السماء:</span>
                  <select value={skyF} onChange={(e) => { setSkyF(e.target.value); setSkySel(null); }} style={{ ...chip(skyF !== "all"), color: INK.parchment }} data-testid="sky-filter">
                    <option value="all">الكل</option>
                    <optgroup label="الحكم في القاعدة">{Object.entries(STATUS_LABELS).map(([k, l]) => <option key={k} value={"v:" + k}>{l}</option>)}</optgroup>
                    <optgroup label="من عدّه العلماء من أصحاب إمام">{net.scheme.layers.slice(1, 12).map((l) => <option key={l.layer} value={"i:" + l.layer}>{l.label}</option>)}</optgroup>
                    <optgroup label="ورد في كتاب">{NS.books.map((b, i) => BOOK_BY_ID[b] ? <option key={b} value={"b:" + i}>{BOOK_BY_ID[b]?.title}</option> : null)}</optgroup>
                  </select></div>
              </div>; })() : null}
            {jPick && !jr ? <div data-testid="journey-picker" style={{ animation: "exIn .35s ease" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span style={{ font: "21px " + FONT, color: "#9FE6C8" }}>رحلة الإسناد</span><button style={{ ...chip(false), flex: "0 0 auto" }} onClick={() => setJPick(false)}>إغلاق</button></div>
              <div style={{ fontSize: 14, color: INK.muted }}>اختر حديثًا تسافر الكاميرا مع إسناده من المعصوم (ع) إلى المصنِّف، محطّةً محطّة.</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>{([[JOURNEY_EXAMPLE, "الكافي ٧/٢ — الصادق (ع) ← الكوفة ← … ← قم"], [7517, "الكافي ٤/١ — محمد بن مسلم ← … ← قم"]] as const).map(([id, t]) => <button key={id} style={{ ...chip(false), font: "15px " + FONT }} onClick={() => setJh(id)}>{t}</button>)}</div>
              <input value={jIn} onChange={(e) => setJIn(e.target.value)} placeholder="ابحث بكلمة من الإسناد أو المتن" style={{ ...chip(!!jIn), width: "100%", marginTop: 10, outline: "none", color: INK.parchment, boxSizing: "border-box" }} data-testid="journey-search" />
              {jHits.map((h) => <div key={h.id} onClick={() => setJh(h.id)} style={{ padding: "9px 4px", minHeight: 44, cursor: "pointer", borderBottom: "1px solid rgba(217,180,90,.12)" }}><span style={{ color: INK.gold, fontSize: 13 }}>{(BOOK_BY_ID[h.book_id]?.title ?? h.book_id) + " · " + h.volume_label + " · " + h.hadith_number}</span><div style={{ font: "15px " + FONT }}>{h.isnad.replace(/[\u064B-\u065F\u0670]/g, "")}…</div></div>)}
            </div> : null}
            {analytic === "authors" && view !== "net" && !jr ? <div data-testid="authors-card" style={{ animation: "exIn .35s ease" }}>
              <div style={{ font: "21px " + FONT, color: "#F6E7C1" }}>✒ المصنّفون</div>
              {!authRow ? <div style={{ fontSize: 14.5 }}>
                <div style={{ color: INK.muted }}>أصحاب الكتب في القاعدة، كلٌّ في البلد أو البلدان التي نصّ عليها علماء الرجال. اضغط مصنِّفًا لترى كتبه ومشيخته.{layer >= 0 ? " (يُعرض من نُصّت طبقته في هذا العصر فقط.)" : ""}</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>{authCity ? <div style={{ flexBasis: "100%", fontSize: 13.5, color: INK.gold }}>مصنّفو {atlas.places.find((x) => x.id === authCity)?.name ?? authCity} <button style={{ ...chip(false), minHeight: 28, fontSize: 12 }} onClick={() => setAuthCity(null)}>الكل</button></div> : null}{authRows.filter(([id]) => !authCity || authMarks0.some((m) => m.id === id && m.place === authCity)).map(([id, nm]) => <button key={id} style={{ ...chip(false), font: "15px " + FONT }} onClick={() => setAuthSel(id)}>✒ {nm.split(" ").slice(0, 6).join(" ")}</button>)}</div>
                {authRows.length === 0 ? <div style={{ color: INK.muted }}>لا مصنِّف نُصّت طبقته في هذا العصر.</div> : null}
                {nsky?.mash_unowned && Object.keys(nsky.mash_unowned).length ? <div style={{ fontSize: 12.5, color: INK.muted, marginTop: 6 }}>مشيخة الطوسي ({nsky.mash_unowned.tusi} رأسًا) موجودة في البيانات، لكن الطوسي ليس في جدول المصنّفين المركزي بعد، فلم يوضع على الخريطة.</div> : null}
              </div> : (() => { const an = atlas.narrators.find((x) => x.id === authRow[0]); return <div key={authRow[0]} style={{ ...glass, padding: "12px 14px", borderRadius: 14, marginTop: 8, animation: "exIn .45s cubic-bezier(.2,.8,.2,1)" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ font: "22px " + FONT, color: "#FFE6A8" }}>{authRow[1]}</span><button style={{ ...chip(false), flex: "0 0 auto" }} onClick={() => setAuthSel(null)}>رجوع</button></div>
                <div style={{ fontSize: 14.5, marginTop: 4 }}><span style={{ color: INK.gold }}>كتبه في التطبيق ({authRow[2].length}):</span>{authRow[2].map((b) => <div key={b} style={{ display: "flex", justifyContent: "space-between", gap: 8, borderBottom: "1px solid rgba(217,180,90,.1)", padding: "2px 0" }}><span>{BOOK_BY_ID[b]?.title ?? b}</span><span style={{ color: INK.muted }}>{(authRow[5]?.[b] ?? 0).toLocaleString("en-US")} حديثًا</span></div>)}</div>
                {authRow[6]?.length ? <div style={{ fontSize: 14, marginTop: 6 }}><span style={{ color: INK.gold }}>الوفاة المنصوصة:</span> {authRow[6].map(([y, src, q]) => <div key={y + src} style={{ marginTop: 2 }}><b>{y}هـ</b> — «{q}» — {atlas.sources[src] ?? src}</div>)}<div style={{ fontSize: 12.5, color: INK.muted }}>يُنسب إلى عصر الإمام الذي وقعت سنة وفاته في حياته، بحسب هذه النصوص.</div></div> : <div style={{ fontSize: 13, color: INK.muted, marginTop: 6 }}>لا وفاة منصوصة له في التراجم المضمّنة؛ يُنسب إلى عصره بطبقته المنصوصة فقط.</div>}
                {an ? Object.entries(an.p).map(([pl, st]) => <div key={pl} style={{ fontSize: 14, marginTop: 4 }}><span style={{ color: INK.gold }}>{atlas.places.find((x) => x.id === pl)?.name ?? pl}:</span> {st.slice(0, 2).map(([, src, q]) => "«" + q.replace(/\s+/g, " ") + "» — " + (atlas.sources[src] ?? src)).join(" · ")}</div>) : null}
                {mashStats && mashStats.heads.length ? <div style={{ fontSize: 14.5, marginTop: 8 }}><span style={{ color: "#E9C46A" }}>المشيخة: {mashStats.heads.length} طريقًا</span> — الخيوط من بلدان أصحاب الكتب إلى بلده ({[...mashStats.by.values()].reduce((x, y) => x + y, 0)} رأسًا له بلد منصوص)، و{mashStats.sky} رأسًا بلا بلد منصوص (في السماء)، و{mashStats.unres} لم يُربط برأويه بعد.
                  {mashStats.skyHeads.length ? <div style={{ fontSize: 13.5, marginTop: 6 }}><span style={{ color: "#AFC4F0" }}>رؤوس بلا بلد منصوص — نجومٌ في السماء:</span> <span style={{ display: "inline-flex", flexWrap: "wrap", gap: 4 }}>{mashStats.skyHeads.slice(0, 12).map(([nid, nm]) => <button key={nid} style={{ ...chip(false, "#AFC4F0"), minHeight: 30, fontSize: 12.5 }} onClick={() => openSkyFor(nid)}>✦ {nm}</button>)}{mashStats.skyHeads.length > 12 ? <span style={{ color: INK.muted }}>و{mashStats.skyHeads.length - 12} غيرهم</span> : null}</span></div> : null}
                  <div style={{ fontSize: 13.5, color: INK.muted, marginTop: 4 }}>رؤوس الطرق رواةٌ عاديون، لا من مشايخ المصنِّف: {mashStats.heads.slice(0, 14).map((h) => h[1]).join("، ")}…</div></div> : <div style={{ fontSize: 13.5, color: INK.muted, marginTop: 6 }}>لا مشيخة مفكّكة له في البيانات المركزية.</div>}
                <button style={{ ...chip(false), marginTop: 8 }} onClick={() => router.push(("/narrator/" + authRow[0]) as never)}>صفحته ←</button>
              </div>; })()}
            </div> : null}
            {jErr ? <div style={{ color: "#E8A07A" }}>{jErr} <button style={btn(false)} onClick={() => { setJErr(null); setJh(null); }}>إغلاق</button></div> : null}
            {J && jr && jCur ? <div data-testid="journey-card" style={{ animation: "exIn .35s ease" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <span style={{ font: "21px " + FONT, color: INK.goldHi }}>رحلة الإسناد</span>
                <span style={{ display: "flex", gap: 6 }}>
                  <button style={{ ...chip(jPlay), flex: "0 0 auto" }} onClick={() => { if (jStep >= J.stops.length - 1) setJStep(0); setJPlay(!jPlay); }} data-testid="journey-play">{jPlay ? "إيقاف" : "تابع الرحلة"}</button>
                  <button style={{ ...chip(false), flex: "0 0 auto" }} onClick={() => { setJh(null); setJr(null); }}>خروج</button></span></div>
              <div style={{ fontSize: 13.5, color: INK.muted }}>{(BOOK_BY_ID[jr.book]?.title ?? jr.book) + " · " + jr.vol + " · الحديث " + jr.num} — من المعصوم (ع) إلى المصنِّف، محطّةً محطّة.</div>
              <div style={{ display: "flex", gap: 4, margin: "10px 0 6px", direction: "rtl" }}>{J.stops.map((x, i) => <span key={i} onClick={() => { setJStep(i); setJPlay(false); }} title={x.name} style={{ flex: 1, height: 6, borderRadius: 3, cursor: "pointer", background: i <= jStep ? (x.place ? "#F3DC9A" : x.masum ? "#9FE6C8" : "#CFE0FF") : "rgba(255,255,255,.14)", boxShadow: i === jStep ? "0 0 10px #F3DC9A" : "none", transition: "background .5s" }} />)}</div>
              <div key={jStep} style={{ ...glass, padding: "12px 14px", borderRadius: 14, animation: "exIn .45s cubic-bezier(.2,.8,.2,1)" }} data-testid="journey-station">
                <div style={{ fontSize: 12.5, color: INK.muted }}>المحطّة {jStep + 1} من {J.stops.length}{jCur.masum ? " · المعصوم" : jStep === J.stops.length - 1 ? " · أقرب الرواة إلى المصنِّف" : ""}</div>
                <div style={{ font: "24px " + FONT, color: jCur.masum ? "#9FE6C8" : INK.goldHi, margin: "2px 0" }}>{jCur.name}{jCur.masum ? " (ع)" : ""}</div>
                {jCur.amb ? <div style={{ fontSize: 14.5, color: "#E8C27A" }}>اسم مشترك لم يُميَّز في القاعدة، فلا يُنسب إلى راوٍ بعينه.</div> : null}
                {jCur.group ? <div style={{ fontSize: 14.5, color: "#E8C27A" }}>جماعةٌ لم تُسمَّ في هذا الموضع من السند، فلا يُنسب إليها بلد.</div> : null}
                {jCur.node ? <div style={{ fontSize: 14.5 }}>{CLASS_AR[jCur.node.c]}{jCur.node.v != null ? " · الحكم في القاعدة: " + (STATUS_LABELS[jCur.node.v] ?? "") : ""}{jCur.node.t.length ? " · " + jCur.node.t.map((t) => net.scheme.layers[t]?.label).join("، ") : ""}</div> : null}
                {jCur.place ? <div style={{ fontSize: 15, marginTop: 6 }}><span style={{ color: INK.gold }}>البلد: {jCur.place.name}</span> — «<span style={{ font: "17px " + FONT }}>{jCur.place.quote}</span>» — {atlas.sources[jCur.place.src] ?? jCur.place.src}{jCur.place.more ? <div style={{ fontSize: 13, color: INK.muted }}>ونُصّ له على بلدٍ آخر أيضًا: {jCur.place.more}</div> : null}</div>
                  : !jCur.masum && !jCur.amb && !jCur.group ? <div style={{ fontSize: 15, marginTop: 6, color: "#CFE0FF" }}>✦ لم ينصّ علماء الرجال على بلده؛ يظهر نجمةً معلّقة فوق الطريق، لا على مدينة.</div> : null}
                {jCur.id != null && !jCur.masum && !jCur.group ? <button style={{ ...chip(false), marginTop: 8 }} onClick={() => router.push(("/narrator/" + jCur.id) as never)}>ترجمته كاملة ←</button> : null}
              </div>
              <div style={{ fontSize: 13, color: INK.muted, marginTop: 8 }}>حلقات هذا الإسناد بين الرواة: {J.hops}، منها {J.hopsBoth} بين بلدين منصوصين · ومن مجموع الأسانيد في القاعدة: 46.9٪ من الحلقات بين بلدين منصوصين (92,227 من 196,759).</div>
              <div style={{ fontSize: 12.5, color: INK.muted }}>البلد المعروض لكل راوٍ ممّا نصّ عليه علماء الرجال، ويُقدَّم الانتقال والإقامة على الأصل والنسبة عند تعدّدها.</div>
            </div> : null}
            {evSel ? <div style={{ borderBottom: "1px solid rgba(224,83,63,0.3)", paddingBottom: 8, marginBottom: 8 }} data-testid="event-card">
              <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ font: "20px " + FONT, color: EVENT_COLOR[evSel.type] }}>⚑ {evSel.title}</span><button style={btn(false)} onClick={() => setEvSel(null)}>إغلاق</button></div>
              <div style={{ fontSize: 14, color: "#E8A05A" }}>سياق تاريخي من إضافة المكتبة، وليس من بيانات علم الرجال · {evSel.type_label ?? EVENT_AR[evSel.type] ?? evSel.type} · حالة المراجعة: {({ verified_quote: "النصّ مُتحقَّق من مصدره", verified_reference: "الإحالة مُتحقَّقة", approved: "معتمد بعد مراجعة المستخدم", draft: "مسودة" } as Record<string, string>)[evSel.status] ?? "قيد المراجعة"}{evSel.label ? " · " + evSel.label : ""}</div>
              {evSel.layer_label ? <div style={{ fontSize: 13.5, color: evSel.layer === "aimma" ? "#5FD39A" : evSel.layer === "riwaya" ? "#E8735A" : "#AEB6C2", marginTop: 2 }} data-testid="event-layer">طبقة: {evSel.layer_label}</div> : null}
              {evSel.imam_role ? <div style={{ margin: "8px 0", padding: "8px 10px", borderRadius: 10, background: "rgba(217,180,90,0.12)", border: "1px solid rgba(217,180,90,0.45)" }} data-testid="imam-role"><div style={{ color: INK.goldHi, fontSize: 14 }}>دور الإمام (ع)</div><div style={{ font: "17px " + FONT, lineHeight: "28px" }}>{evSel.imam_role}</div>{(evSel.imam_role_sources ?? []).map((x, i) => <div key={i} style={{ fontSize: 13, color: INK.muted }}>— {x}</div>)}</div> : null}
              {evSel.layer === "riwaya" ? <div style={{ margin: "8px 0", padding: "8px 10px", borderRadius: 10, background: "rgba(232,115,90,0.1)", border: "1px solid rgba(232,115,90,0.45)" }} data-testid="riwaya-impact"><div style={{ color: "#F2A48E", fontSize: 14 }}>أثره في الرواية</div>{evSel.riwaya_impact ? <div style={{ font: "17px " + FONT, lineHeight: "28px" }}>{evSel.riwaya_impact}</div> : <div style={{ fontSize: 14, color: INK.muted }}>{evSel.riwaya_impact_note || "لم يُذكر نص في أثره في الرواية."}</div>}{(evSel.riwaya_impact_sources ?? []).map((x, i) => <div key={i} style={{ fontSize: 13, color: INK.muted }}>— {x}</div>)}</div> : null}
              {evSel.date ? <div style={{ fontSize: 15 }}>التاريخ: {evSel.date}{evSel.date_basis ? <span style={{ color: INK.muted }}> — أساس التاريخ: {evSel.date_basis}{evSel.date_source ? " (" + evSel.date_source + ")" : ""}</span> : null}</div> : null}
              {evSel.variants && evSel.variants.length ? <div style={{ fontSize: 15, marginTop: 4 }} data-testid="event-variants"><div style={{ color: INK.gold }}>روايات أخرى في التاريخ (تُعرض دون ترجيح):</div>{evSel.variants.map((v, i) => <div key={"v" + i}>• {v.date}{v.source ? " — " + (v.source.author ?? "") + "، " + (v.source.title ?? "") + (v.source.vol ? "، ج " + v.source.vol : "") + (v.source.page ? "، ص " + v.source.page : "") : ""}</div>)}</div> : null}
              {evSel.place ? <div style={{ fontSize: 15 }}>الموضع: {evSel.place}</div> : null}
              {evSel.sources.map((s2, i) => <div key={i} style={{ fontSize: 15, marginTop: 4 }}>«<span style={{ font: "17px " + FONT }}>{s2.quote}</span>» — {s2.author}، {s2.title}{s2.vol ? "، ج " + s2.vol : ""}{s2.page ? "، ص " + s2.page : ""}{s2.edition_named === false ? " (طبعة غير مسمّاة)" : ""}</div>)}
            </div> : null}
            {panel === "layers" ? <div>
              <div style={{ font: "20px " + FONT, color: INK.goldHi }}>الطبقات المعروضة</div>
              {(layersReg?.layers ?? []).map((L) => { const key = L.id as keyof typeof show; const has = key in show; return (
                <div key={L.id} style={{ borderTop: "1px solid rgba(217,180,90,0.15)", padding: "6px 0", fontSize: 15 }}>
                  {has ? <label><input type="checkbox" checked={show[key]} onChange={() => setShow((s) => ({ ...s, [key]: !s[key] }))} /> </label> : null}<b>{L.name}</b> — {L.legend}<div style={{ color: INK.muted }}>{L.source}</div>
                  {L.id === "events" ? <div style={{ color: "#E8A05A" }}>طبقة سياق تاريخي من إضافة المكتبة، وليست من بيانات علم الرجال. {allEvents.length ? allEvents.length + " حدثًا، لكلٍّ مصدره" : "لا أحداث مُدرجة بعد."}</div> : null}
                  {L.id === "sects" ? <div style={{ color: INK.muted }} data-testid="sects-empty">{atlas?.sects?.sects?.length ? atlas.sects.sects.length + " فرقة/مدرسة (قيد المراجعة)" : "لا محتوى مُدرج بعد — ستُبنى من كتب الفرق والمقالات بمصادرها، ويُربط بها الرواة المنصوص على مذهبهم في تراجمهم."}</div> : null}
                </div>); })}
            </div> : null}
            {panel === "rank" && ranks ? <div>
              <div style={{ font: "20px " + FONT, color: INK.goldHi }}>الترتيب في المعروض الآن</div>
              {([["أكثر المشايخ رواية عنهم", ranks.sh], ["أكثر التلامذة رواية", ranks.st], ["جسور بين الطبقات (روايات بين راويين من طبقتين مختلفتين)", ranks.br]] as const).map(([t, L]) => (
                <div key={t} style={{ marginTop: 8 }}><div style={{ color: INK.gold, fontSize: 13 }}>{t}</div>
                  {L.map(([id, k], i) => <div key={id} style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}><span style={{ cursor: "pointer", font: "17px " + FONT }} onClick={() => pick(id)}>{i + 1}. {nm(id)}</span><span>{k.toLocaleString("en-US")}</span></div>)}</div>))}
            </div> : null}
            {panel === "compare" ? <div>
              <div style={{ font: "20px " + FONT, color: INK.goldHi }}>العلاقة بين راويين</div>
              <div style={{ display: "flex", gap: 6, margin: "6px 0" }}>
                <button style={btn(pickFor === "a")} onClick={() => setPickFor("a")}>أ: {cmp.a != null ? nm(cmp.a) : "اختر"}</button>
                <button style={btn(pickFor === "b")} onClick={() => setPickFor("b")}>ب: {cmp.b != null ? nm(cmp.b) : "اختر"}</button>
              </div>
              {compare ? <div style={{ fontSize: 13, lineHeight: "21px" }} data-testid="compare">
                <div>أ عن ب مباشرة: <a style={{ color: INK.gold, cursor: "pointer" }} onClick={() => pairLink(cmp.a!, cmp.b!)}>{compare.ab}</a> · ب عن أ: <a style={{ color: INK.gold, cursor: "pointer" }} onClick={() => pairLink(cmp.b!, cmp.a!)}>{compare.ba}</a></div>
                <div style={{ color: INK.gold, marginTop: 6 }}>بواسطة راوٍ واحد: {compare.via.length}</div>
                {compare.via.slice(0, 12).map(([x, k1, k2, d]) => <div key={x + d}>{d === "A←X←B" ? "أ ← " + nm(x) + " ← ب" : "ب ← " + nm(x) + " ← أ"} ({k1} / {k2})</div>)}
                <div style={{ color: INK.gold, marginTop: 6 }}>مشايخ مشتركون: {compare.sharedSh.length}</div>
                {compare.sharedSh.slice(0, 12).map(([x, k1, k2]) => <div key={x}>{nm(x)} ({k1} / {k2})</div>)}
                <div style={{ color: INK.gold, marginTop: 6 }}>تلامذة مشتركون: {compare.sharedSt.length}</div>
                {compare.sharedSt.slice(0, 12).map(([x, k1, k2]) => <div key={x}>{nm(x)} ({k1} / {k2})</div>)}
                <div style={{ color: INK.muted, fontSize: 11.5, marginTop: 6 }}>الأعداد من أزواج الأسانيد (فلان عن فلان) فقط، دون أي حكم.</div>
              </div> : <div style={{ fontSize: 15, color: INK.muted }}>اختر الراويين من البحث.</div>}
            </div> : null}
            {fn && fx && panel === "none" ? <div>
              {trail.length > 1 ? <div data-testid="breadcrumbs" style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 4 }}>{trail.slice(0, -1).map((id) => <button key={id} style={{ ...chip(false), minHeight: 26, fontSize: 12, padding: "1px 8px" }} onClick={() => setFocus(id)}>‹ {nm(id)}</button>)}</div> : null}
              <div style={{ font: "22px " + FONT, color: INK.goldHi }} data-testid="focus-name">{fn.name}</div>
              <div style={{ fontSize: 15, color: INK.muted }}>{CLASS_AR[fn.c]}{fn.v != null && fn.c !== "author" ? " · الحكم في قاعدة التطبيق: " + (STATUS_LABELS as Record<number, string>)[fn.v] : ""}</div>
              <div style={{ fontSize: 15, margin: "4px 0" }}>{fn.t.length ? fn.t.map((t) => net.scheme.layers[t]?.label).join("، ") : "لم تُذكر طبقته"} · {fn.pl ? "له بلد منصوص" : "بلا بلد منصوص"}</div>
              <div style={{ display: "flex", gap: 6, margin: "6px 0", flexWrap: "wrap" }}>
                <button style={btn(false)} onClick={() => router.push(("/narrator/" + fn.id) as never)}>ترجمته</button><button data-testid="focus-journey" style={btn(false)} onClick={() => void startJourneyFor(fn.id)}>رحلة إسناد</button>
                <button style={btn(false)} onClick={() => { setCmp({ a: fn.id, b: null }); setPickFor("b"); setPanel("compare"); }}>قارنه براوٍ</button>
                <button style={btn(false)} onClick={() => setFocus(null)}>إغلاق</button>
              </div>
              {fx.books.length ? <div style={{ fontSize: 15 }}><span style={{ color: INK.gold }}>رواياته في الأزواج بحسب الكتاب: </span>{fx.books.slice(0, 8).map(([b, k]) => (BOOK_BY_ID[b]?.title ?? b) + " " + k).join(" · ")}</div> : null}
              {([["شيوخه (روى عنهم)", fx.sh, INK.goldHi, true], ["تلامذته (رووا عنه)", fx.st, "#5FE0B4", false]] as const).map(([title, list, col, isSh]) => (
                <div key={title} style={{ marginTop: 8 }}><div style={{ color: col, fontSize: 13 }}>{title}: {list.length}</div>
                  {list.slice(0, 50).map(([id, k]) => <div key={id} style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                    <span style={{ font: "17px " + FONT, cursor: "pointer" }} onClick={() => pick(id)}>{nm(id)}</span>
                    <a style={{ color: INK.gold, fontSize: 12, cursor: "pointer" }} onClick={() => (isSh ? pairLink(fn.id, id) : pairLink(id, fn.id))}>{k.toLocaleString("en-US")} ↗</a></div>)}
                </div>))}
            </div> : null}
            {sel && panel === "none" && !(fn && fx) ? <div data-testid="atlas-place">
              <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ font: "24px " + FONT, color: INK.goldHi }}>{sel.name}</span><button style={btn(false)} onClick={() => setSelPlace(null)}>إغلاق</button></div>
              <div style={{ fontSize: 15, color: INK.muted }}>{selList.length} راويًا نصّ العلماء على صلتهم بها</div>
              {selList.slice(0, 150).map((n) => <div key={n.id} style={{ borderTop: "1px solid rgba(217,180,90,0.15)", padding: "5px 0" }}>
                <a style={{ font: "16px " + FONT, color: layerColor(n.t.length ? Math.min(...n.t) : 13), cursor: "pointer" }} onClick={() => pick(n.id)}>{n.name}</a>
                {n.p[sel.id].map(([k, src, qt], i) => <div key={i} style={{ fontSize: 15 }}>{KIND_AR[k]}: «<span style={{ font: "17px " + FONT }}>{qt}</span>» — {atlas.sources[src] ?? src}</div>)}</div>)}
            </div> : null}
        </div>
      </div>
      <style>{"@keyframes exIn{from{opacity:0;transform:translateY(-6px)}to{opacity:1}} [data-testid=era-bar]::-webkit-scrollbar{display:none}"}</style>
      {guide ? <div onClick={() => { setGuide(false); try { localStorage.setItem("kutub-explorer-guide", "1"); } catch { /* */ } }} style={{ position: "absolute", inset: 0, background: "rgba(3,5,10,0.72)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 30 }}>
        <div style={{ maxWidth: 460, margin: 16, ...glass, padding: 20, lineHeight: "27px", fontSize: 15.5 }} data-testid="explorer-guide">
          <div style={{ font: "26px " + FONT, color: INK.goldHi, marginBottom: 6 }}>أطلس الرواة</div>
          <div>• المنارات الذهبية: البلدان التي نصّ علماء الرجال على صلة الرواة بها (كوفي، قمي، سكن بغداد…)، وحجمها بعدد الرواة.</div>
          <div>• اختر عصر إمام لترى كيف ينتقل مركز الرواية بين البلدان.</div>
          <div>• اضغط بلدًا أو راويًا لترى نصوص العلماء ومصادرها، وشيوخه وتلامذته.</div>
          <div>• «خيوط الرواية» و«الرحلات» طبقتان اختياريتان، تظهر واحدة فقط في كل مرة.</div>
          <div style={{ color: INK.gold, marginTop: 8 }}>اضغط في أي مكان للبدء</div>
        </div></div> : null}
    </div>
  );
}
