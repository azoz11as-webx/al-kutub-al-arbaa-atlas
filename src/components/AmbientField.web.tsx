import { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { useTheme } from "../theme/theme";

type Pointer = { x: number; y: number };

function reducedMotion(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

function lowPower(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean };
    deviceMemory?: number;
    hardwareConcurrency?: number;
  };
  if (nav.connection?.saveData) return true;
  if (typeof nav.deviceMemory === "number" && nav.deviceMemory > 0 && nav.deviceMemory <= 2) return true;
  if (typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency > 0 && nav.hardwareConcurrency <= 2) return true;
  return false;
}

const VERT = `
attribute vec3 aPos;
attribute float aSize;
attribute float aPhase;
attribute float aTint;
uniform float uTime;
uniform vec2 uPointer;
uniform float uDpr;
uniform float uTwinkle;
varying float vTint;
varying float vGlow;
void main() {
  vec2 par = uPointer * (0.07 + aPos.z * 0.28);
  gl_Position = vec4(aPos.xy + par, 0.0, 1.0);
  float tw = 1.0 - uTwinkle * 0.4 + uTwinkle * 0.4 * sin(uTime * 0.55 + aPhase);
  gl_PointSize = max(1.0, aSize * tw * uDpr);
  vTint = aTint;
  vGlow = aSize > 3.0 ? 1.0 : 0.0;
}
`;

const FRAG = `
precision mediump float;
uniform vec3 uColor;
uniform vec3 uGlow;
varying float vTint;
varying float vGlow;
void main() {
  vec2 c = gl_PointCoord - vec2(0.5);
  float d = length(c);
  float alpha = smoothstep(0.5, 0.12, d);
  float core = smoothstep(0.22, 0.0, d);
  float haze = smoothstep(0.5, 0.0, d) * vGlow * 0.55;
  vec3 col = mix(uColor, uGlow, vTint);
  gl_FragColor = vec4(col, alpha * 0.55 + core * 0.45 + haze);
}
`;

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

function drawStatic(canvas: HTMLCanvasElement, isDark: boolean, pointer: Pointer) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
  const w = Math.max(1, canvas.clientWidth);
  const h = Math.max(1, canvas.clientHeight);
  canvas.width = Math.max(1, Math.floor(w * dpr));
  canvas.height = Math.max(1, Math.floor(h * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const n = Math.round((w * h) / 14000);
  for (let i = 0; i < n; i++) {
    const z = (i * 17 % 100) / 100;
    const x = ((i * 73) % 1000) / 1000 * w + pointer.x * (8 + z * 18);
    const y = ((i * 47) % 1000) / 1000 * h + pointer.y * (8 + z * 18);
    const r = 0.4 + z * 1.3;
    const jade = i % 3 !== 0;
    const color = isDark ? (jade ? "110,217,168" : "242,247,244") : (jade ? "14,107,76" : "15,20,25");
    ctx.fillStyle = `rgba(${color},${(0.16 + z * 0.4).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function startWebGL(canvas: HTMLCanvasElement, isDark: boolean, pointer: { current: Pointer }, mobile: boolean) {
  const gl = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: true,
    powerPreference: "low-power",
  });
  if (!gl) return null;
  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE);

  const count = mobile ? 420 : 900;
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const phase = new Float32Array(count);
  const tint = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = Math.random() * 2 - 1;
    pos[i * 3 + 1] = Math.random() * 2 - 1;
    pos[i * 3 + 2] = Math.random();
    size[i] = 1.1 + Math.random() * 2.4 + (i % 17 === 0 ? 2.8 : 0);
    phase[i] = Math.random() * Math.PI * 2;
    tint[i] = Math.random() * 0.85 + (i % 4 === 0 ? 0.35 : 0);
  }
  const buf = (data: Float32Array, locName: string, n: number) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, locName);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 0, 0);
  };
  buf(pos, "aPos", 3);
  buf(size, "aSize", 1);
  buf(phase, "aPhase", 1);
  buf(tint, "aTint", 1);

  const uTime = gl.getUniformLocation(prog, "uTime");
  const uPointer = gl.getUniformLocation(prog, "uPointer");
  const uDpr = gl.getUniformLocation(prog, "uDpr");
  const uTwinkle = gl.getUniformLocation(prog, "uTwinkle");
  const uColor = gl.getUniformLocation(prog, "uColor");
  const uGlow = gl.getUniformLocation(prog, "uGlow");
  if (isDark) {
    gl.uniform3f(uColor, 0.95, 0.97, 0.96);
    gl.uniform3f(uGlow, 0.43, 0.85, 0.66);
  } else {
    gl.uniform3f(uColor, 0.08, 0.12, 0.10);
    gl.uniform3f(uGlow, 0.05, 0.42, 0.30);
  }

  const smooth: Pointer = { x: 0, y: 0 };
  let raf = 0;
  let running = false;
  const cap = mobile ? 1.25 : 1.5;

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, cap);
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform1f(uDpr, dpr);
  };

  const frame = (t: number) => {
    if (!running) return;
    smooth.x += (pointer.current.x - smooth.x) * 0.06;
    smooth.y += (pointer.current.y - smooth.y) * 0.06;
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(uTime, t * 0.001);
    gl.uniform2f(uPointer, smooth.x, smooth.y);
    gl.uniform1f(uTwinkle, 1);
    gl.drawArrays(gl.POINTS, 0, count);
    raf = requestAnimationFrame(frame);
  };

  const start = () => {
    if (running) return;
    running = true;
    raf = requestAnimationFrame(frame);
  };
  const stop = () => {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  };

  resize();
  return { start, stop, resize, gl };
}

export function AmbientField() {
  const { isDark, ambient } = useTheme();
  const hostRef = useRef<unknown>(null);
  const pointer = useRef<Pointer>({ x: 0, y: 0 });

  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    const host = hostRef.current as unknown as HTMLElement | null;
    if (!host) return;
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.display = "block";
    host.appendChild(canvas);

    const motionOff = reducedMotion();
    const wantOff = ambient === "off" || motionOff || (ambient === "auto" && lowPower());
    const mobile = window.matchMedia?.("(pointer: coarse)").matches || window.innerWidth <= 768;

    const onPointer = (ev: Event) => {
      const e = ev as PointerEvent & { touches?: ArrayLike<{ clientX: number; clientY: number }> };
      const t = e.touches && e.touches.length ? e.touches[0] : e;
      if (!t || t.clientX == null) return;
      pointer.current = {
        x: (t.clientX / window.innerWidth) * 2 - 1,
        y: -((t.clientY / window.innerHeight) * 2 - 1),
      };
    };
    const onOrient = (ev: DeviceOrientationEvent) => {
      const g = ev.gamma ?? 0;
      const b = ev.beta ?? 0;
      pointer.current = {
        x: Math.max(-1, Math.min(1, g / 28)),
        y: Math.max(-1, Math.min(1, -b / 40)),
      };
    };

    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("touchmove", onPointer, { passive: true });
    window.addEventListener("deviceorientation", onOrient);

    let handle: ReturnType<typeof startWebGL> | null = null;
    let onVis: (() => void) | null = null;
    let cancelled = false;
    let idleId = 0;
    const usedIdle = typeof (window as Window & { requestIdleCallback?: unknown }).requestIdleCallback === "function";

    const tearDown = () => {
      cancelled = true;
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("touchmove", onPointer);
      window.removeEventListener("deviceorientation", onOrient);
      if (idleId) {
        if (usedIdle) (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(idleId);
        else clearTimeout(idleId);
      }
      if (onVis) document.removeEventListener("visibilitychange", onVis);
      if (handle) {
        window.removeEventListener("resize", handle.resize);
        handle.stop();
        handle.gl.getExtension("WEBGL_lose_context")?.loseContext();
      }
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
    };

    if (wantOff) {
      drawStatic(canvas, isDark, pointer.current);
      const onResize = () => drawStatic(canvas, isDark, pointer.current);
      window.addEventListener("resize", onResize);
      return () => {
        window.removeEventListener("resize", onResize);
        tearDown();
      };
    }

    const boot = () => {
      if (cancelled) return;
      handle = startWebGL(canvas, isDark, pointer, mobile);
      if (!handle) {
        drawStatic(canvas, isDark, pointer.current);
        return;
      }
      onVis = () => {
        if (document.hidden) handle?.stop();
        else handle?.start();
      };
      document.addEventListener("visibilitychange", onVis);
      window.addEventListener("resize", handle.resize);
      if (!document.hidden) handle.start();
    };

    const ric = (window as Window & { requestIdleCallback?: (fn: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
    idleId = ric ? ric(boot, { timeout: 800 }) : window.setTimeout(boot, 280);

    return tearDown;
  }, [isDark, ambient]);

  return (
    <View
      ref={hostRef as never}
      pointerEvents="none"
      style={styles.wrap}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 0,
    backgroundImage:
      "radial-gradient(ellipse 80% 55% at 50% 0%, rgba(18,122,86,0.28), transparent 62%), radial-gradient(ellipse 50% 40% at 80% 90%, rgba(110,217,168,0.12), transparent 70%)",
  } as object,
});
