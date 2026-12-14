import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { Explorer, type View3 } from "../components/viz/Explorer";

/** t743: one immersive full-screen explorer; /atlas and /sky are deep links to its modes. State lives in the URL. */
export default function Page() {
  const p = useLocalSearchParams<{ v?: string; l?: string; n?: string; b?: string; vd?: string; a3?: string; g?: string; st?: string; an?: string; h?: string; dn?: string }>();
  const num = (s?: string) => (s != null && s !== "" && !Number.isNaN(Number(s)) ? Number(s) : undefined);
  return (
    <View style={{ flex: 1, backgroundColor: "#060a14" }}>
      <Explorer initial={{ v: (p.v as View3) ?? "map", l: num(p.l), n: num(p.n) ?? null, b: num(p.b), vd: num(p.vd), a3: true, st: p.st === "real" ? "real" : "toon", an: p.an === "flows" || p.an === "travels" || p.an === "authors" ? p.an : "none", h: num(p.h) ?? null, dn: p.dn === "day" ? "day" : p.dn === "night" ? "night" : undefined }}
        onState={(s) => { try { const u = new URL(window.location.href); for (const [k, v] of Object.entries(s)) { if (v == null || v === -1 || k === "a3" || k === "g" || (k === "st" && v === "toon") || (k === "an" && v === "none")) u.searchParams.delete(k); else u.searchParams.set(k, String(v)); } window.history.replaceState(null, "", u.toString()); } catch { /* */ } }} />
    </View>
  );
}
