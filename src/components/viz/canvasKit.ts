import { useEffect, useRef, useState, type RefObject } from "react";

export type View = { k: number; x: number; y: number };

/** Size of a wrapping div, kept in state. */
export function useElementSize(ref: RefObject<HTMLDivElement | null>) {
  const [size, setSize] = useState({ w: 600, h: 520 });
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setSize({ w: Math.round(r.width), h: Math.round(r.height) });
    });
    ro.observe(el);
    const r = el.getBoundingClientRect();
    if (r.width > 0) setSize({ w: Math.round(r.width), h: Math.round(r.height) });
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

/** Fit a canvas backing store to devicePixelRatio. Returns the 2D context scaled to CSS pixels. */
export function prepCanvas(cv: HTMLCanvasElement, w: number, h: number) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
  }
  const ctx = cv.getContext("2d");
  if (!ctx) return null;
  const g = ctx as CanvasRenderingContext2D & { __safe?: boolean };
  if (!g.__safe) {
    // points behind the 3D camera can project to negative radii; clamp instead of throwing mid-frame
    const arc0 = ctx.arc.bind(ctx);
    ctx.arc = (x0: number, y0: number, r: number, a0: number, a1: number, ccw?: boolean) => arc0(x0, y0, Math.max(0, r || 0), a0, a1, ccw);
    const rg0 = ctx.createRadialGradient.bind(ctx);
    ctx.createRadialGradient = (x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) => rg0(x0, y0, Math.max(0, r0 || 0), x1, y1, Math.max(0, r1 || 0));
    g.__safe = true;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

/** Pan (drag / one finger) + zoom (wheel / pinch) on a canvas. Tap = pointer released without moving. */
export function attachPanZoom(
  cv: HTMLCanvasElement,
  view: { current: View },
  opts: {
    onTap?: (x: number, y: number) => void;
  onDragNode?: boolean;
    onHover?: (x: number, y: number) => void;
    onLeave?: () => void;
    onChange?: () => void;
    minK?: number;
    maxK?: number;
    /** allow panning? */
    enabled?: () => boolean;
  },
) {
  const pts = new Map<number, { x: number; y: number }>();
  let drag: { sx: number; sy: number; vx: number; vy: number; moved: boolean } | null = null;
  let pinch: { d: number; k: number; cx: number; cy: number } | null = null;
  const rel = (e: { clientX: number; clientY: number }) => {
    const r = cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const zoomAt = (px: number, py: number, f: number) => {
    const v = view.current;
    const k = Math.max(opts.minK ?? 0.4, Math.min(opts.maxK ?? 8, v.k * f));
    const real = k / v.k;
    v.x = px - (px - v.x) * real;
    v.y = py - (py - v.y) * real;
    v.k = k;
    opts.onChange?.();
  };
  const down = (e: PointerEvent) => {
    cv.setPointerCapture?.(e.pointerId);
    const p = rel(e);
    pts.set(e.pointerId, p);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pinch = { d: Math.hypot(a!.x - b!.x, a!.y - b!.y), k: view.current.k, cx: (a!.x + b!.x) / 2, cy: (a!.y + b!.y) / 2 };
      drag = null;
      return;
    }
    drag = { sx: p.x, sy: p.y, vx: view.current.x, vy: view.current.y, moved: false };
  };
  const move = (e: PointerEvent) => {
    const p = rel(e);
    if (pts.has(e.pointerId)) pts.set(e.pointerId, p);
    if (pinch && pts.size === 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a!.x - b!.x, a!.y - b!.y);
      const cx = (a!.x + b!.x) / 2;
      const cy = (a!.y + b!.y) / 2;
      const target = (pinch.k * d) / pinch.d;
      zoomAt(cx, cy, target / view.current.k);
      return;
    }
    if (drag) {
      if (Math.hypot(p.x - drag.sx, p.y - drag.sy) > 5) drag.moved = true;
      if (drag.moved && (opts.enabled?.() ?? true)) {
        view.current.x = drag.vx + (p.x - drag.sx);
        view.current.y = drag.vy + (p.y - drag.sy);
        opts.onChange?.();
      }
      return;
    }
    if (e.pointerType === "mouse") opts.onHover?.(p.x, p.y);
  };
  const up = (e: PointerEvent) => {
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    if (!drag) return;
    const d = drag;
    drag = null;
    if (!d.moved) {
      const p = rel(e);
      opts.onTap?.(p.x, p.y);
    }
  };
  const leave = () => opts.onLeave?.();
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    const p = rel(e);
    zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0015));
  };
  cv.addEventListener("pointerdown", down);
  cv.addEventListener("pointermove", move);
  cv.addEventListener("pointerup", up);
  cv.addEventListener("pointercancel", up);
  cv.addEventListener("pointerleave", leave);
  cv.addEventListener("wheel", wheel, { passive: false });
  return () => {
    cv.removeEventListener("pointerdown", down);
    cv.removeEventListener("pointermove", move);
    cv.removeEventListener("pointerup", up);
    cv.removeEventListener("pointercancel", up);
    cv.removeEventListener("pointerleave", leave);
    cv.removeEventListener("wheel", wheel);
  };
}

export function useStableRef<T>(v: T) {
  const r = useRef(v);
  r.current = v;
  return r;
}
