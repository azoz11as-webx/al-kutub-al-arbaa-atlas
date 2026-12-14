import React from "react";

export type DashBar = { key: string; label: string; n: number; on: boolean; color?: string; onTap?: () => void };
export type DashGroup = { id: string; title: string; bars: DashBar[]; hint?: string };
export type DashProps = {
  phone: boolean; open: boolean; onToggle: () => void; scope: string;
  kpis: { label: string; value: string }[]; groups: DashGroup[]; chips: { label: string; onClear: () => void }[]; onClearAll: () => void;
  era: { value: number; min: number; max: number; label: string; onChange: (v: number) => void; playing: boolean; onPlay: () => void };
};
const F = "'IBM Plex Sans Arabic', sans-serif";

export function Dashboard(p: DashProps) {
  const glass: React.CSSProperties = { background: "linear-gradient(180deg,rgba(14,22,44,.86),rgba(8,12,28,.88))", border: "1px solid rgba(233,196,106,.38)", borderRadius: 14, boxShadow: "0 8px 28px rgba(0,0,0,.5), inset 0 1px 0 rgba(255,235,180,.12)", backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)", color: "#EFE6CF", font: "13px " + F };
  const pos: React.CSSProperties = p.phone ? { position: "absolute", top: 108, left: 10, right: p.open ? 10 : "auto", zIndex: 7 } : { position: "absolute", top: 176, left: 12, width: 312, zIndex: 7 };
  if (!p.open) return <div data-testid="dash" style={{ ...pos, pointerEvents: "auto" }}>
    <button onClick={p.onToggle} data-testid="dash-toggle" style={{ ...glass, display: "flex", alignItems: "center", gap: 10, padding: "5px 11px", cursor: "pointer", minHeight: 34 }}>
      <span style={{ color: "#E9C46A" }}>▦</span>{p.kpis.slice(0, 3).map((k) => <span key={k.label}><b style={{ font: "600 14px " + F, color: "#FFE6A8" }}>{k.value}</b> <span style={{ color: "#AFC4F0", fontSize: 11.5 }}>{k.label}</span></span>)}<span style={{ color: "#AFC4F0" }}>▾</span>
    </button></div>;
  return <div data-testid="dash" style={{ ...pos, pointerEvents: "auto" }}>
    <div style={{ ...glass, padding: "8px 10px 10px", maxHeight: p.phone ? "58vh" : "70vh", overflowY: "auto", WebkitOverflowScrolling: "touch" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <span style={{ font: "17px Amiri,serif", color: "#FFE6A8" }}>لوحة البيانات <span style={{ font: "11.5px " + F, color: "#9FB0D8" }}>{p.scope}</span></span>
        <button onClick={p.onToggle} data-testid="dash-toggle" style={{ background: "none", border: "none", color: "#AFC4F0", fontSize: 16, minWidth: 34, minHeight: 30, cursor: "pointer" }}>▴</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 6, margin: "6px 0" }}>
        {p.kpis.map((k) => <div key={k.label} style={{ textAlign: "center", padding: "4px 2px", borderRadius: 9, background: "rgba(255,255,255,.04)" }}><div style={{ font: "600 16px " + F, color: "#FFE6A8" }}>{k.value}</div><div style={{ fontSize: 10.5, color: "#9FB0D8" }}>{k.label}</div></div>)}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "4px 0 8px" }}>
        <button onClick={p.era.onPlay} data-testid="dash-play" style={{ width: 34, height: 34, borderRadius: 17, border: "1px solid rgba(233,196,106,.6)", background: p.era.playing ? "rgba(233,196,106,.25)" : "rgba(255,255,255,.05)", color: "#FFE6A8", cursor: "pointer", fontSize: 13 }}>{p.era.playing ? "❚❚" : "▶"}</button>
        <div style={{ flex: 1 }}>
          <input type="range" min={p.era.min} max={p.era.max} value={p.era.value} onChange={(e) => p.era.onChange(Number(e.target.value))} data-testid="dash-time" style={{ width: "100%", accentColor: "#E9C46A" }} />
          <div style={{ fontSize: 11.5, color: "#C9D6F5", textAlign: "center" }}>{p.era.label} <span style={{ color: "#8FA0C8" }}>· بحسب الطبقة</span></div>
        </div>
      </div>
      {p.chips.length ? <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginBottom: 6 }}>
        {p.chips.map((c) => <button key={c.label} onClick={c.onClear} style={{ padding: "2px 8px", borderRadius: 11, border: "1px solid rgba(233,196,106,.6)", background: "rgba(233,196,106,.16)", color: "#FFE6A8", font: "12px " + F, cursor: "pointer", minHeight: 26 }}>{c.label} ✕</button>)}
        <button onClick={p.onClearAll} style={{ padding: "2px 8px", borderRadius: 11, border: "1px solid rgba(160,180,230,.4)", background: "none", color: "#AFC4F0", font: "12px " + F, cursor: "pointer", minHeight: 26 }}>مسح الكل</button>
      </div> : null}
      {p.groups.map((g) => { const mx = Math.max(1, ...g.bars.map((b) => b.n)); return <div key={g.id} style={{ marginTop: 8 }}>
        <div style={{ fontSize: 11.5, color: "#E9C46A", marginBottom: 2 }}>{g.title}{g.hint ? <span style={{ color: "#8FA0C8" }}> · {g.hint}</span> : null}</div>
        {g.bars.map((b) => <div key={b.key} onClick={b.onTap} style={{ position: "relative", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "3px 7px", margin: "2px 0", minHeight: 26, borderRadius: 7, cursor: b.onTap ? "pointer" : "default", overflow: "hidden", outline: b.on ? "1px solid rgba(233,196,106,.85)" : "none" }}>
          <i style={{ position: "absolute", insetInlineStart: 0, top: 0, bottom: 0, width: Math.max(3, (b.n / mx) * 100) + "%", background: b.on ? "linear-gradient(90deg,rgba(233,196,106,.5),rgba(233,196,106,.18))" : "linear-gradient(90deg," + (b.color ?? "rgba(110,150,230,.55)") + ",rgba(110,150,230,.08))", transition: "width .5s cubic-bezier(.2,.8,.2,1)" }} />
          <span style={{ position: "relative", fontSize: 12.5 }}>{b.label}</span><span style={{ position: "relative", font: "600 12px " + F, color: "#FFE6A8" }}>{b.n.toLocaleString("en-US")}</span>
        </div>)}
      </div>; })}
    </div></div>;
}
