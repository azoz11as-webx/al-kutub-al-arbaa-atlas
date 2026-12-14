import { createElement, useEffect, useState, type CSSProperties, type ReactNode, type Ref } from "react";
import { FONT_UI, LUXE } from "./common";

/** Dock the info card below the canvas on narrow or touch screens, so it never covers the drawing. */
export function useDockVizCard(width: number) {
  const [coarse, setCoarse] = useState(false);
  const [winW, setWinW] = useState(() => (typeof window === "undefined" ? 1200 : window.innerWidth));
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onResize = () => setWinW(window.innerWidth);
    window.addEventListener("resize", onResize);
    onResize();
    const mq = window.matchMedia?.("(pointer: coarse)");
    if (!mq) return () => window.removeEventListener("resize", onResize);
    const onCoarse = () => setCoarse(mq.matches);
    onCoarse();
    mq.addEventListener?.("change", onCoarse);
    return () => {
      window.removeEventListener("resize", onResize);
      mq.removeEventListener?.("change", onCoarse);
    };
  }, []);
  const w = width > 0 ? width : winW;
  return w <= 768 || coarse;
}

/** Scroll just enough to reveal the start of a docked card, never pushing the canvas off-screen. */
export function revealDockedCard(canvasEl: Element | null, cardEl: Element | null) {
  if (!canvasEl || !cardEl || typeof window === "undefined") return;
  const canvas = canvasEl.getBoundingClientRect();
  const card = cardEl.getBoundingClientRect();
  const vh = window.innerHeight;
  const margin = 8;
  const minShow = Math.min(card.height + 12, 132);
  const visible = Math.min(card.bottom, vh) - Math.max(card.top, 0);
  if (visible >= Math.min(minShow, card.height * 0.5)) return;
  const want = card.top + minShow - (vh - 12);
  if (want <= 0) return;
  const maxScroll = Math.max(0, canvas.top - margin);
  const delta = Math.min(want, maxScroll);
  if (delta > 1) window.scrollBy({ top: delta, behavior: "smooth" });
}

/** Place an overlay card in the corner opposite a point, so it stays off the focused marks and lines. */
export function cardCornerStyle(ax: number | null, ay: number | null, w: number, h: number): CSSProperties {
  const placeTop = ay != null && ay >= h * 0.5;
  const placeLeft = ax != null && ax >= w * 0.5;
  return {
    position: "absolute",
    ...(placeTop ? { top: 10 } : { bottom: 10 }),
    ...(placeLeft ? { left: 10 } : { right: 10 }),
  };
}

export function vizCloseButton(onClose: () => void) {
  return createElement(
    "button",
    {
      type: "button",
      "aria-label": "إغلاق",
      onClick: (e: { stopPropagation: () => void }) => {
        e.stopPropagation();
        onClose();
      },
      style: {
        position: "absolute",
        top: 4,
        left: 4,
        width: 36,
        height: 36,
        border: "none",
        background: "transparent",
        color: LUXE.goldSoft,
        fontSize: 24,
        lineHeight: "36px",
        cursor: "pointer",
        padding: 0,
        fontFamily: FONT_UI,
      },
    },
    "×",
  );
}

export const vizCardBaseStyle: CSSProperties = {
  background: LUXE.card,
  border: `1px solid ${LUXE.line}`,
  borderRadius: 12,
  padding: "10px 14px",
  color: LUXE.parchment,
  fontFamily: FONT_UI,
  backdropFilter: "blur(6px)",
  boxShadow: "0 8px 30px rgba(0,0,0,0.5)",
};

export function vizInfoCard(opts: {
  dock: boolean;
  showClose: boolean;
  onClose?: () => void;
  cardRef?: Ref<HTMLDivElement>;
  overlayStyle?: CSSProperties;
  extraStyle?: CSSProperties;
  children: ReactNode;
}) {
  const padLeft = opts.showClose ? 40 : 14;
  const style: CSSProperties = opts.dock
    ? { ...vizCardBaseStyle, position: "relative", width: "100%", maxWidth: "100%", boxSizing: "border-box", paddingLeft: padLeft }
    : { ...vizCardBaseStyle, paddingLeft: padLeft, ...opts.overlayStyle };
  return createElement(
    "div",
    { dir: "rtl", ref: opts.cardRef, style: { ...style, ...opts.extraStyle } },
    opts.showClose && opts.onClose ? vizCloseButton(opts.onClose) : null,
    opts.children,
  );
}
