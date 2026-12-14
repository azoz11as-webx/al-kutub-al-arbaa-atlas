import { useEffect, useRef } from "react";
import type { AtlasEvent } from "./AtlasMap";

/** t743: real-time 3D atlas (three.js, lazy-loaded). Geography: Natural Earth I raster (public domain) shaded with
 *  Mapzen/AWS terrain tiles; every datum drawn on it (beacons, flows, travels, events) is passed in from the central build. */
export type Beacon = { id: string; name: string; lat: number; lon: number; count: number; dim?: boolean; hi?: boolean; color?: string };
export type SkyGroup = { key: string; label: string; count: number; color: string; u: number; tier: 0 | 1; dim?: boolean };
export type SkyMember = { id: number; name: string; n: number; group: string };
export type SkyThread = { from: { city?: string; star?: number; group?: string }; count: number; color: string; label: string };
export type SkyState = { groups: SkyGroup[]; members: SkyMember[]; open: string | null; sel: number | null; selGroup: string | null; threads: SkyThread[] };
export type Flow = { from: string; to: string; count: number; color?: string; hot?: boolean; unit?: string; width?: number };
export type Arc = { from: string; to: string; color?: string };
export type Star = { lat: number; lon: number; color: string; size?: number };
export type GeoCam = { lon: number; lat: number; dist?: number; tilt?: number; t: number };
export type Tier = "high" | "medium" | "low";
export type GeoProps = {
  variant: "real" | "toon"; beacons: Beacon[]; flows: Flow[]; arcs: Arc[]; stars: Star[]; events: AtlasEvent[];
  onMoon?: () => void; menuOpen?: boolean; onEvent: (ev: AtlasEvent) => void; onPlace: (id: string) => void; cam: GeoCam | null; reduced: boolean; accent: string;
  onTier?: (t: Tier) => void; testId?: string;
  sky?: SkyState | null; topInset?: number; onEmpty?: () => void; night?: boolean; authors?: { id: number; name: string; place: string; sel?: boolean }[]; borders?: { name: string; label: string; rings: number[][][] }[] | null; rivers?: { name: string; pts: number[][] }[] | null; modern?: number[][][] | null; focusBlur?: boolean; onAuthor?: (id: number) => void; onSkyGroup?: (key: string) => void; onSkyPick?: (id: number) => void;
};
type Geo = { lon0: number; lon1: number; lat0: number; lat1: number; w: number; h: number; hmax: number; credit: string };
const WD = 100;

export function GeoScene(p: GeoProps) {
  const wrap = useRef<HTMLDivElement | null>(null);
  const ov = useRef<HTMLDivElement | null>(null);
  const P = useRef(p); P.current = p;
  const api = useRef<{ update: () => void; fly: (c: GeoCam) => void; variant: (v: string) => void } | null>(null);
  useEffect(() => {
    let alive = true; let cleanup = () => {};
    (async () => {
      const THREE: any = await import("three");
      const { OrbitControls }: any = await import("three/examples/jsm/controls/OrbitControls.js");
      const { EffectComposer }: any = await import("three/examples/jsm/postprocessing/EffectComposer.js");
      const { RenderPass }: any = await import("three/examples/jsm/postprocessing/RenderPass.js");
      const { UnrealBloomPass }: any = await import("three/examples/jsm/postprocessing/UnrealBloomPass.js");
      const { OutputPass }: any = await import("three/examples/jsm/postprocessing/OutputPass.js");
      const { RoomEnvironment }: any = await import("three/examples/jsm/environments/RoomEnvironment.js");
      const geo: Geo = await (await fetch("/geo/geo.json")).json();
      if (!alive || !wrap.current) return;
      const el = wrap.current;
      const HD = WD * geo.h / geo.w;
      const merc = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
      const m0 = merc(geo.lat1), m1 = merc(geo.lat0);
      const XY = (lon: number, lat: number) => ({ x: ((lon - geo.lon0) / (geo.lon1 - geo.lon0) - 0.5) * WD, z: ((m0 - merc(lat)) / (m0 - m1) - 0.5) * HD });
      // ---- quality tier ----
      const ua = navigator.userAgent; const mobile = /iPhone|iPad|Android/i.test(ua) || window.innerWidth < 700;
      const cores = navigator.hardwareConcurrency ?? 4;
      let tier: "high" | "medium" | "low" = P.current.reduced ? "low" : mobile ? "medium" : cores >= 8 ? "high" : "medium";
      const renderer = new THREE.WebGLRenderer({ antialias: tier !== "low", alpha: false, powerPreference: "high-performance" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tier === "high" ? 2 : tier === "medium" ? 1.5 : 1));
      renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = tier === "high"; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      el.appendChild(renderer.domElement); renderer.domElement.style.display = "block"; renderer.domElement.style.touchAction = "none";
      const scene = new THREE.Scene();
      const sky = new THREE.Color("#0a1426"); scene.background = sky;
      scene.fog = new THREE.FogExp2(new THREE.Color("#1b2a44"), 0.0026);
      const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 600);
      const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55;
      // ---- light: sun + sky ----
      const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x3a2c18, 0.5); scene.add(hemi);
      const sun = new THREE.DirectionalLight(0xfff0d6, 1.55); sun.position.set(-40, 60, -25); scene.add(sun);
      if (tier === "high") { sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); const s = sun.shadow.camera; s.left = -60; s.right = 60; s.top = 50; s.bottom = -50; s.near = 1; s.far = 200; sun.shadow.bias = -0.0005; sun.shadow.radius = 4; }
      // ---- terrain ----
      const loadImg = (u: string) => new Promise<HTMLImageElement>((res, rej) => { const im = new Image(); im.crossOrigin = "anonymous"; im.onload = () => res(im); im.onerror = rej; im.src = u; });
      const him = await loadImg("/geo/height.png");
      const hc = document.createElement("canvas"); hc.width = him.width; hc.height = him.height; const hx = hc.getContext("2d")!; hx.drawImage(him, 0, 0);
      const hd = hx.getImageData(0, 0, hc.width, hc.height).data;
      const VS = 4.1;
      const HW = hc.width, HH = hc.height; const sm = new Float32Array(HW * HH); { const tmp = new Float32Array(HW * HH); const R = 3;
        for (let y = 0; y < HH; y++) { let acc = 0; for (let x = -R; x <= R; x++) acc += hd[(y * HW + Math.max(0, Math.min(HW - 1, x))) * 4]; for (let x = 0; x < HW; x++) { tmp[y * HW + x] = acc / (2 * R + 1); acc += hd[(y * HW + Math.min(HW - 1, x + R + 1)) * 4] - hd[(y * HW + Math.max(0, x - R)) * 4]; } }
        for (let x = 0; x < HW; x++) { let acc = 0; for (let y = -R; y <= R; y++) acc += tmp[Math.max(0, Math.min(HH - 1, y)) * HW + x]; for (let y = 0; y < HH; y++) { sm[y * HW + x] = acc / (2 * R + 1); acc += tmp[Math.min(HH - 1, y + R + 1) * HW + x] - tmp[Math.max(0, y - R) * HW + x]; } } }
      const px = (x: number, y: number, c: number) => { const i = Math.max(0, Math.min(HH - 1, y)) * HW + Math.max(0, Math.min(HW - 1, x)); return c === 0 ? sm[i] : hd[i * 4 + c]; };
      const bil = (u: number, v: number, c: number) => { const fx = u * (hc.width - 1), fy = v * (hc.height - 1); const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
        return ((px(x0, y0, c) * (1 - tx) + px(x0 + 1, y0, c) * tx) * (1 - ty) + (px(x0, y0 + 1, c) * (1 - tx) + px(x0 + 1, y0 + 1, c) * tx) * ty) / 255; };
      const hAt = (u: number, v: number) => { const land = Math.max(0, Math.min(1, (bil(u, v, 1) - 0.35) / 0.3)); const h = bil(u, v, 0); const land2 = land * land * (3 - 2 * land); return land2 * (h * h * VS + 0.03) + (1 - land2) * -0.25; };
      const seg = tier === "low" ? [220, 190] : tier === "medium" ? [360, 310] : [520, 446];
      const tg = new THREE.PlaneGeometry(WD, HD, seg[0], seg[1]); tg.rotateX(-Math.PI / 2);
      const pos = tg.attributes.position;
      for (let i = 0; i < pos.count; i++) { const u = pos.getX(i) / WD + 0.5, v = pos.getZ(i) / HD + 0.5; pos.setY(i, hAt(u, v)); }
      tg.computeVertexNormals();
      const tl = new THREE.TextureLoader();
      const tex: Record<string, any> = {};
      const getTex = async (v: string) => { if (!tex[v]) { const t = await tl.loadAsync("/geo/relief-" + v + ".jpg"); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); tex[v] = t; } return tex[v]; };
      const tmat = new THREE.MeshStandardMaterial({ map: await getTex(P.current.variant), roughness: 0.95, metalness: 0, envMapIntensity: 0, color: 0xe2ddd2 });
      const grad = (() => { const d = new Uint8Array([70, 140, 200, 255]); const t = new THREE.DataTexture(d, 4, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
      const toonMat = new THREE.MeshToonMaterial({ map: tmat.map, gradientMap: grad });
      // moonlit ridges + altitude contrast (one shared uniform set for both terrain materials)
      const terrU = { uRim: { value: 0.5 }, uRimCol: { value: new THREE.Color("#9fc0ff") }, uRimDir: { value: new THREE.Vector3(0.5, 0.6, -0.4).normalize() }, uLo: { value: 0.8 }, uHi: { value: 1.16 }, uSat: { value: 1.3 }, uMist: { value: new THREE.Color("#3a5a9a") }, uMistK: { value: 0.18 }, uSeaY: { value: -0.05 }, uCoast: { value: new THREE.Color(0x000000) }, uMoonP: { value: new THREE.Vector3(0, 0, 0) }, uPool: { value: 0 }, uTm: { value: 0 } };
      const liven = (m: any) => { m.onBeforeCompile = (sh: any) => { Object.assign(sh.uniforms, terrU);
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vWY; varying vec3 vWN; varying vec3 vWP;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvWY = (modelMatrix * vec4(transformed, 1.0)).y; vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);");
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vWY; varying vec3 vWN; uniform float uRim; uniform vec3 uRimCol; uniform vec3 uRimDir; uniform float uLo; uniform float uHi; uniform float uSat; uniform vec3 uMist; uniform float uMistK; varying vec3 vWP; uniform float uSeaY; uniform vec3 uCoast; uniform vec3 uMoonP; uniform float uPool; uniform float uTm;")
          .replace("#include <dithering_fragment>", "float hk = smoothstep(-0.1, 4.2, vWY); gl_FragColor.rgb *= mix(uLo, uHi, hk); vec3 wn = normalize(vWN); float slope = 1.0 - clamp(wn.y, 0.0, 1.0); float facing = dot(wn, uRimDir); gl_FragColor.rgb *= 1.0 - slope * (facing < 0.0 ? 0.55 : 0.15); gl_FragColor.rgb = mix(gl_FragColor.rgb, uMist, (1.0 - smoothstep(0.05, 0.9, vWY)) * uMistK); float coast = 1.0 - smoothstep(0.0, 0.22, vWY - uSeaY); gl_FragColor.rgb += uCoast * coast * coast; if (uPool > 0.0) { float md = length(vWP.xz - uMoonP.xz); float pool = 1.0 - smoothstep(4.0, 40.0, md); float flow = 0.82 + 0.18 * sin(md * 0.55 - uTm * 1.1 + vWP.x * 0.35 + vWP.z * 0.25); float pf = pool * flow; gl_FragColor.rgb *= mix(0.5, 1.75, pf); gl_FragColor.rgb += vec3(0.66,0.72,0.95) * pf * pf * 0.14; } gl_FragColor.rgb *= 0.965 + 0.035 * sin(vWP.x * 7.0 + vWP.z * 5.0) * sin(vWP.z * 9.0 - vWP.x * 4.0); float rim = pow(clamp(dot(normalize(vWN), uRimDir), 0.0, 1.0), 6.0) * smoothstep(0.2, 2.0, vWY); gl_FragColor.rgb += uRimCol * rim * uRim; float lu = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114)); gl_FragColor.rgb = max(mix(vec3(lu), gl_FragColor.rgb, uSat), 0.0);\n#include <dithering_fragment>"); }; m.needsUpdate = true; };
      liven(tmat); liven(toonMat);
      const terrain = new THREE.Mesh(tg, P.current.variant === "toon" ? toonMat : tmat); terrain.receiveShadow = tier === "high"; terrain.castShadow = tier === "high"; scene.add(terrain);
      const hAtLL = (lon: number, lat: number) => { const q = XY(lon, lat); return Math.max(0, hAt(q.x / WD + 0.5, q.z / HD + 0.5)); };

      // ---- animated water (stylised ripples + sun glint), sits over the sea floor ----
      const wmat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { uT: { value: 0 }, uDeep: { value: new THREE.Color("#0d3550") }, uShal: { value: new THREE.Color("#2f7f98") }, uAmp: { value: tier === "low" ? 0.4 : 1 }, uToon: { value: 0 }, uNight: { value: 0 }, uL: { value: new THREE.Vector3(-0.5, 0.8, -0.3) }, uFogC: { value: new THREE.Color("#16305f") }, uMP: { value: new THREE.Vector3() } },
        vertexShader: "varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }",
        fragmentShader: "uniform float uT; uniform vec3 uDeep; uniform vec3 uShal; uniform float uAmp; uniform float uToon; uniform float uNight; uniform vec3 uL; uniform vec3 uFogC; uniform vec3 uMP; varying vec2 vUv; varying vec3 vW;" +
          "float h(vec2 p){ return sin(p.x*1.7+uT*0.9)*0.5+sin(p.y*2.3-uT*0.7)*0.5+sin((p.x+p.y)*3.1+uT*1.3)*0.25; }" +
          "void main(){ vec2 p=vW.xz*0.45; float a=h(p); float b=h(p+vec2(0.15,0.0)); float c=h(p+vec2(0.0,0.15)); vec3 n=normalize(vec3((a-b)*0.22*uAmp,1.0,(a-c)*0.22*uAmp));" +
          "vec3 v=normalize(cameraPosition-vW); vec3 l=normalize(uL); float rr=max(dot(reflect(-l,n),v),0.0); float spec=pow(rr,60.0); float path=pow(rr,10.0); float fr=pow(1.0-max(dot(n,v),0.0),3.0);" +
          "float sweep=smoothstep(0.0,1.0,1.0-abs(fract(vW.x*0.01-uT*0.02)-0.5)*6.0)*0.08*uAmp;" +
          "vec3 col=mix(uDeep,uShal,0.38+0.05*a*uAmp)+vec3(1.0,0.92,0.75)*spec*0.9+vec3(0.55,0.7,0.85)*fr*0.35+sweep; if(uToon>0.5){ float bands=step(0.82,fract(a*1.6+0.5)); col=mix(uDeep,uShal,0.55)+bands*0.018*uAmp+step(0.6,spec)*0.35; } col+=uNight*(spec*exp(-length(cameraPosition-vW)*0.012)*vec3(0.85,0.92,1.0)*1.8+pow(rr,160.0)*vec3(1.0,0.95,0.8)*2.2+(pow(rr,9.0)*vec3(0.82,0.88,1.0)*2.3+path*vec3(0.20,0.28,0.5)*0.2)*exp(-max(length(cameraPosition-vW)-95.0,0.0)*0.035)+fr*vec3(0.14,0.26,0.62)*0.55*exp(-max(length(cameraPosition-vW)-80.0,0.0)*0.03)+vec3(0.01,0.025,0.07))+(1.0-uNight)*(step(0.72,spec)*vec3(1.0,0.98,0.9)*0.3+fr*vec3(0.2,0.45,0.6)*0.25); if (uNight > 0.5) { vec2 dm = vW.xz - uMP.xz; vec2 vc = normalize(cameraPosition.xz - uMP.xz + vec2(0.0001)); float along = dot(dm, vc); float perp = abs(dm.x * vc.y - dm.y * vc.x); float lane = exp(-perp * perp / 1.1) * smoothstep(-2.0, 1.5, along) * exp(-max(along, 0.0) * 0.02); float g1 = sin(vW.x * 23.0 + vW.z * 17.0 + uT * 2.1) * sin(vW.x * 13.0 - vW.z * 29.0 - uT * 1.3); float sparkle = smoothstep(0.25, 0.85, g1 * 0.5 + 0.5); float lane2 = exp(-perp * perp / 7.0) * smoothstep(-4.0, 2.0, along) * exp(-max(along, 0.0) * 0.008); float g2 = sin(vW.x * 9.0 + uT * 1.2 + along * 0.6) * sin(vW.z * 11.0 - uT * 0.9); col += vec3(0.9, 0.94, 1.0) * lane * (0.12 + 0.88 * sparkle) * 3.4 + vec3(0.55, 0.68, 0.95) * lane2 * (0.5 + 0.5 * g2) * 0.34; } float dd=length(cameraPosition-vW); float hz=smoothstep(85.0,150.0,dd)*uNight; col=mix(col,uDeep*0.9,clamp(dd*0.006,0.0,0.6)*uNight); col=mix(col,uDeep*0.35,hz); col=mix(col,uFogC,(1.0-exp(-dd*0.0042))*0.85); gl_FragColor=vec4(col,uToon>0.5?0.985:0.93); }",
      });
      const water = new THREE.Mesh(new THREE.PlaneGeometry(WD * 3, HD * 3, 1, 1), wmat); water.rotation.x = -Math.PI / 2; water.position.y = -0.05; scene.add(water);
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(WD * 3, HD * 3), new THREE.MeshBasicMaterial({ color: 0x08263a })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.3; scene.add(floor);
      // ---- city beacons: gilded plinth + light spire + breathing halo ----
      const gold = new THREE.MeshStandardMaterial({ color: 0xd8c08a, metalness: 0.65, roughness: 0.42, emissive: 0x4a3212, emissiveIntensity: 0.2 });
      const plinthG = new THREE.CylinderGeometry(0.42, 0.5, 0.18, 24); const domeG = new THREE.SphereGeometry(0.26, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
      const spireG = new THREE.CylinderGeometry(0.02, 0.06, 1, 8); spireG.translate(0, 0.5, 0);
      const haloTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!; const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,240,200,1)"); g.addColorStop(0.25, "rgba(255,214,130,0.55)"); g.addColorStop(1, "rgba(255,200,100,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
      const ringTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!; x.strokeStyle = "rgba(255,226,160,1)"; x.lineWidth = 5; x.beginPath(); x.arc(64, 64, 56, 0, Math.PI * 2); x.stroke(); return new THREE.CanvasTexture(c); })();
      const bGroup = new THREE.Group(); scene.add(bGroup);
      type BObj = { g: any; halo: any; ring: any; spire: any; col?: any; pool?: any; target: number; cur: number; dim: number; dimT: number; b: Beacon; y: number };
      const bmap = new Map<string, BObj>();
      const syncBeacons = () => {
        const seen = new Set<string>();
        for (const b of P.current.beacons) {
          seen.add(b.id); let o = bmap.get(b.id);
          if (!o) {
            const q = XY(b.lon, b.lat); const y = hAtLL(b.lon, b.lat);
            const g = new THREE.Group(); g.position.set(q.x, y, q.z);
            const pl = new THREE.Mesh(plinthG, gold); pl.visible = false; g.add(pl);
            const dm = new THREE.Mesh(domeG, gold); dm.visible = false; g.add(dm);
            const col = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1, 24, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(0xffd890) }, uO: { value: 0.8 } }, vertexShader: "varying float vH; varying vec3 vNr; varying vec3 vVr; void main(){ vH = position.y + 0.5; vec4 mv = modelViewMatrix * vec4(position,1.0); vNr = normalMatrix * normal; vVr = -mv.xyz; gl_Position = projectionMatrix * mv; }", fragmentShader: "uniform vec3 uC; uniform float uO; varying float vH; varying vec3 vNr; varying vec3 vVr; void main(){ float edge = pow(abs(dot(normalize(vNr), normalize(vVr))), 1.5); gl_FragColor = vec4(uC, uO * pow(1.0 - vH, 1.8) * pow(edge, 1.6) * 0.5); }" }));
            col.geometry.translate(0, 0.5, 0); g.add(col);
            const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xffcf80, opacity: 0.5 })); pool.rotation.x = -Math.PI / 2; pool.position.y = 0.04; g.add(pool);
            const sp = new THREE.Mesh(spireG, new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })); sp.position.y = 0.2; sp.visible = false; g.add(sp);
            const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xffd88a })); halo.position.y = 0.35; g.add(halo);
            const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.6 })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.visible = false; g.add(ring);
            g.scale.setScalar(0.001); bGroup.add(g);
            o = { g, halo, ring, spire: sp, col, pool, target: 1, cur: 0.001, dim: 1, dimT: 1, b, y }; bmap.set(b.id, o);
          }
          o.b = b; o.target = b.count > 0 ? Math.min(1.5, 0.5 + Math.sqrt(b.count) * 0.045) : 0.001; o.dimT = b.dim ? 0.18 : 1;
        }
        for (const [id, o] of bmap) if (!seen.has(id)) o.target = 0.001;
      };

      // ---- bundled flows: a few ribbons (thickness = count) + GPU light particles in the direction of transmission ----
      const fGroup = new THREE.Group(); scene.add(fGroup);
      type FObj = { cv: any; core: any; tube: any; f: Flow; heat: number; base: any; pulses?: any[]; spd?: number }; const flowObjs: FObj[] = []; let hotFlow: FObj | null = null;
      const pVS = "attribute vec3 aA; attribute vec3 aB; attribute vec3 aC; attribute float aOff; attribute float aSpd; attribute vec3 aCol; uniform float uT; uniform float uPx; varying vec3 vCol; varying float vA;" +
        "void main(){ float t=fract(aOff+uT*aSpd); vec3 p=mix(mix(aA,aC,t),mix(aC,aB,t),t); vCol=aCol; vA=sin(t*3.14159); vec4 mv=modelViewMatrix*vec4(p,1.0); gl_PointSize=uPx*(1.0+vA)*(150.0/-mv.z); gl_Position=projectionMatrix*mv; }";
      const pFS = "varying vec3 vCol; varying float vA; void main(){ vec2 d=gl_PointCoord-0.5; float r=length(d); if(r>0.5) discard; float g=smoothstep(0.5,0.0,r); gl_FragColor=vec4(mix(vCol,vec3(1.0,0.98,0.9),g*0.7)*1.4, g*vA); }";
      const pmat = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uPx: { value: tier === "low" ? 3.5 : 5 } }, vertexShader: pVS, fragmentShader: pFS, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
      const placeXYZ = (id: string, lift = 0.3) => { const b = P.current.beacons.find((x) => x.id === id) ?? null; if (!b) return null; const q = XY(b.lon, b.lat); return new THREE.Vector3(q.x, hAtLL(b.lon, b.lat) + lift, q.z); };
      const curve = (a: any, b: any, k = 0.28) => { const mid = a.clone().add(b).multiplyScalar(0.5); mid.y += a.distanceTo(b) * k + 0.6; return new THREE.QuadraticBezierCurve3(a, mid, b); };
      const syncFlows = () => {
        for (const c of [...fGroup.children]) { fGroup.remove(c); c.geometry?.dispose?.(); } flowObjs.length = 0;
        const fl = P.current.flows; if (!fl.length) return;
        const maxC = Math.max(...fl.map((f) => f.count));
        const A: number[] = [], B: number[] = [], C: number[] = [], O: number[] = [], S: number[] = [], K: number[] = [];
        for (const f of fl) {
          const a = placeXYZ(f.from), b = placeXYZ(f.to); if (!a || !b) continue; const cv = curve(a, b);
          const col = new THREE.Color(f.color ?? P.current.accent);
          const tube = new THREE.Mesh(new THREE.TubeGeometry(cv, 64, f.width ?? 0.035 + 0.09 * Math.sqrt(f.count / maxC), 10, false), new THREE.MeshStandardMaterial({ color: col.clone().multiplyScalar(0.55), emissive: col.clone().multiplyScalar(0.25), metalness: 0.6, roughness: 0.35, transparent: true, opacity: 0.88, depthWrite: false }));
          tube.visible = false; fGroup.add(tube);
          const rr = f.width ?? 0.035 + 0.09 * Math.sqrt(f.count / maxC);
          const casing = new THREE.Mesh(new THREE.TubeGeometry(cv, 64, rr * 1.35, 10, false), new THREE.MeshBasicMaterial({ color: 0x1a1206, transparent: true, opacity: 0.28, depthWrite: false })); 
          const core = new THREE.Mesh(new THREE.TubeGeometry(cv, 64, rr, 8, false), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(f.hot ? 1.0 : 0.85), transparent: true, opacity: 0.92 })); fGroup.add(core);
          const np = flowObjs.length < 6 ? 3 : flowObjs.length < 12 ? 2 : 1; const pulses: any[] = [];
          if (!P.current.reduced) for (let k = 0; k < np; k++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: col.clone().lerp(new THREE.Color(0xffffff), 0.7), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.95 })); const sc = 0.8 + Math.min(0.7, f.count / maxC * 0.7); sp.scale.setScalar(sc); sp.userData.ph = k / np; fGroup.add(sp); pulses.push(sp); }
          flowObjs.push({ cv, core, tube, f, heat: f.hot ? 1 : 0, base: col.clone().multiplyScalar(f.hot ? 1.0 : 0.85), pulses, spd: 0.07 + Math.random() * 0.03 });
          const n = Math.round((tier === "low" ? 6 : 14) + (tier === "low" ? 18 : 70) * Math.sqrt(f.count / maxC));
          for (let i = 0; i < n; i++) { A.push(a.x, a.y, a.z); B.push(b.x, b.y, b.z); C.push(cv.v1.x, cv.v1.y, cv.v1.z); O.push(Math.random()); S.push(0.08 + Math.random() * 0.05); K.push(col.r, col.g, col.b); }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(A, 3)); g.setAttribute("aA", new THREE.Float32BufferAttribute(A, 3)); g.setAttribute("aB", new THREE.Float32BufferAttribute(B, 3)); g.setAttribute("aC", new THREE.Float32BufferAttribute(C, 3));
        g.setAttribute("aOff", new THREE.Float32BufferAttribute(O, 1)); g.setAttribute("aSpd", new THREE.Float32BufferAttribute(S, 1)); g.setAttribute("aCol", new THREE.Float32BufferAttribute(K, 3));
        void pmat; void g; // no decorative particles: every light carries data
      };
      // ---- travels: arcs drawn as journeys (a comet runs along each, the path fills behind it) ----
      const aGroup = new THREE.Group(); scene.add(aGroup); let arcObjs: { cv: any; comet: any; line: any; len: number; ph: number }[] = [];
      const syncArcs = () => {
        for (const c of [...aGroup.children]) aGroup.remove(c); arcObjs = [];
        P.current.arcs.forEach((r, i) => {
          const a = placeXYZ(r.from, 0.4), b = placeXYZ(r.to, 0.4); if (!a || !b) return; const cv = curve(a, b, 0.4);
          const pts = cv.getPoints(80); const g = new THREE.BufferGeometry().setFromPoints(pts); g.setDrawRange(0, 0);
          const line = new THREE.Mesh(new THREE.TubeGeometry(cv, 80, 0.045, 8, false), new THREE.MeshStandardMaterial({ color: new THREE.Color(r.color ?? "#9fe3ff").multiplyScalar(0.7), emissive: new THREE.Color(r.color ?? "#9fe3ff").multiplyScalar(0.35), roughness: 0.4 })); line.geometry.setDrawRange(0, 0);
          const comet = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: new THREE.Color(r.color ?? "#bff0ff"), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); comet.scale.setScalar(1.3);
          aGroup.add(line); aGroup.add(comet); arcObjs.push({ cv, comet, line, len: pts.length, ph: i * 0.37 });
        });
      };
      // ---- stars (narrators of the selection floating over their city) ----
      const sGroup = new THREE.Group(); scene.add(sGroup);
      const syncStars = () => {
        for (const c of [...sGroup.children]) { sGroup.remove(c); c.geometry?.dispose?.(); }
        const st = P.current.stars; if (!st.length) return; const A: number[] = [], K: number[] = [];
        st.forEach((s, i) => { const q = XY(s.lon, s.lat); const r = 0.25 + Math.sqrt(i % 400) * 0.09, a = i * 2.39996; A.push(q.x + Math.cos(a) * r, hAtLL(s.lon, s.lat) + 1.2 + (i % 7) * 0.12, q.z + Math.sin(a) * r); const c = new THREE.Color(s.color); K.push(c.r, c.g, c.b); });
        const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(A, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(K, 3));
        sGroup.add(new THREE.Points(g, new THREE.PointsMaterial({ size: Math.max(0.32, ...st.map((x) => x.size ?? 0)), vertexColors: true, map: haloTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
      };

      // ---- camera: orbit with inertia, cinematic flyTo ----
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true; controls.dampingFactor = 0.07; controls.screenSpacePanning = false;
      controls.minDistance = 6; controls.maxDistance = 140; controls.maxPolarAngle = 1.22; controls.minPolarAngle = 0.15;
      controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }; controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
      const home = XY(46, 30);
      controls.target.set(home.x, 0, home.z + 4); camera.position.set(home.x - 10, 120, home.z + 110);
      let flight: { t0: number; dur: number; fT: any; tT: any; fP: any; tP: any } | null = null;
      const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
      const fly = (c: GeoCam) => {
        const q = XY(c.lon, c.lat); const tT = new THREE.Vector3(q.x, 0, q.z);
        const off = camera.position.clone().sub(controls.target); const sph = new THREE.Spherical().setFromVector3(off);
        sph.radius = c.dist ?? sph.radius; sph.phi = c.tilt ?? Math.min(sph.phi, 0.95);
        const tP = tT.clone().add(new THREE.Vector3().setFromSpherical(sph));
        flight = { t0: performance.now(), dur: P.current.reduced ? 1 : 1900, fT: controls.target.clone(), tT, fP: camera.position.clone(), tP };
      };
      fly({ lon: 47, lat: 29.5, dist: mobile ? 118 : 66, tilt: 0.72, t: 0 });
      if (flight) (flight as { dur: number }).dur = P.current.reduced ? 1 : 3400;
      // ---- post: bloom on gold and beacons, ACES tone mapping ----
      let composer: any = null;
      const setupPost = () => {
        composer = null; if (tier === "low") return;
        composer = new EffectComposer(renderer); composer.addPass(new RenderPass(scene, camera));
        const bloom = new UnrealBloomPass(new THREE.Vector2(el.clientWidth, el.clientHeight), tier === "high" ? 0.55 : 0.42, 0.45, 0.97); composer.addPass(bloom);
        composer.addPass(new OutputPass());
      };
      setupPost();
      const resize = () => { const w = Math.max(100, el.clientWidth), h = Math.max(100, el.clientHeight); renderer.setSize(w, h, false); renderer.domElement.style.width = w + "px"; renderer.domElement.style.height = h + "px"; camera.aspect = w / h; camera.updateProjectionMatrix(); composer?.setSize(w, h); };
      const ro = new ResizeObserver(resize); ro.observe(el); resize();
      // ---- DOM overlay: collision-free labels + clustered, tappable event flags (44px targets) ----
      const layer = ov.current!; layer.innerHTML = "";
      const tip = document.createElement("div"); tip.className = "gs-tip"; layer.appendChild(tip);
      const labels = new Map<string, HTMLDivElement>(); const flags: HTMLDivElement[] = [];
      const v3 = new THREE.Vector3();
      const proj = (x: number, y: number, z: number) => { v3.set(x, y, z).project(camera); const w = el.clientWidth, h = el.clientHeight; return { x: (v3.x * 0.5 + 0.5) * w, y: (-v3.y * 0.5 + 0.5) * h, ok: v3.z < 1 && v3.z > -1 }; };
      let listOpen: HTMLDivElement | null = null;
      const closeList = () => { listOpen?.remove(); listOpen = null; };
      const overlay = () => {
        const w = el.clientWidth, h = el.clientHeight; const placed: { x0: number; y0: number; x1: number; y1: number }[] = [];
        const hit = (r: { x0: number; y0: number; x1: number; y1: number }) => placed.some((o) => r.x0 < o.x1 && r.x1 > o.x0 && r.y0 < o.y1 && r.y1 > o.y0);
        layer.classList.toggle("gs-night", !!P.current.night);
        // nebulae as soft DOM clouds of night sky (crisp on every GPU; taps go through nearGroup)
        for (const o of sgs.values()) { let d = nebs.get(o.gr.key); if (!d) { d = document.createElement("div"); d.className = "gs-neb"; layer.insertBefore(d, layer.firstChild); nebs.set(o.gr.key, d); }
          const s = proj(o.pos.x, o.pos.y, o.pos.z), e = proj(o.pos.x + o.sc * 0.5, o.pos.y, o.pos.z); const rad = Math.max(w < 600 ? 30 : 36, Math.abs(e.x - s.x));
          if (!s.ok || o.op < 0.02) { d.style.opacity = "0"; continue; } d.style.opacity = String(Math.min(1, o.op)); d.style.width = d.style.height = (rad * 2).toFixed(0) + "px"; d.style.transform = "translate(" + (s.x - rad).toFixed(1) + "px," + (s.y - rad).toFixed(1) + "px)";
          d.style.setProperty("--c", o.gr.color); }
        { const seen = new Set<string>(); for (const b of brLab) { const s = proj(b.p.x, b.p.y, b.p.z); let d = brEls.get(b.label); if (!d) { d = document.createElement("div"); d.className = "gs-br"; d.textContent = b.label; layer.insertBefore(d, layer.firstChild); brEls.set(b.label, d); }
            seen.add(b.label); const lw = b.label.length * 7 + 16; const r = { x0: s.x - lw / 2, y0: s.y - 9, x1: s.x + lw / 2, y1: s.y + 9 };
            const hit = !s.ok || s.y < (P.current.topInset ?? 0) || placed.some((o) => !(r.x1 < o.x0 || r.x0 > o.x1 || r.y1 < o.y0 || r.y0 > o.y1)); if (seen.has(b.label + "#")) continue; seen.add(b.label + "#");
            d.style.opacity = hit ? "0" : "1"; if (!hit) { placed.push(r); d.style.transform = "translate(" + r.x0 + "px," + r.y0 + "px)"; } }
          for (const [k, d] of brEls) if (!seen.has(k)) d.style.opacity = "0"; }
        { const used3 = new Set<number>(); const per = new Map<string, number>();
          for (const a of P.current.authors ?? []) { const o = bmap.get(a.place); if (!o) continue; const k = per.get(a.place) ?? 0; per.set(a.place, k + 1); const s = proj(o.g.position.x, o.y + 0.5, o.g.position.z); if (!s.ok) continue;
            let d = authEls.get(a.id); if (!d) { d = document.createElement("div"); d.className = "gs-auth"; layer.appendChild(d); authEls.set(a.id, d); const id = a.id; d.onclick = (e) => { e.stopPropagation(); P.current.onAuthor?.(id); }; }
            const html = "<i>✒</i>" + a.name; if (d.dataset.t !== html) { d.dataset.t = html; d.innerHTML = html; } d.classList.toggle("sel", !!a.sel);
            const lw = Math.min(230, a.name.length * 8 + 40); let r = { x0: s.x - lw / 2, y0: s.y - 64 - k * 34, x1: s.x + lw / 2, y1: s.y - 34 - k * 34 }; let tries = 0; while (hit(r) && tries < 5) { r = { x0: r.x0, y0: r.y0 - 34, x1: r.x1, y1: r.y1 - 34 }; tries++; } if (hit(r) && !a.sel) { d.style.opacity = "0"; d.style.pointerEvents = "none"; continue; } placed.push(r); used3.add(a.id);
            { let ld = leadEls.get(a.id); if (!ld) { ld = document.createElement("div"); ld.className = "gs-lead"; layer.insertBefore(ld, layer.firstChild); leadEls.set(a.id, ld); }
              const bx = (r.x0 + r.x1) / 2, by = r.y1, dx = s.x - bx, dy = s.y - by, len = Math.hypot(dx, dy); ld.style.opacity = len > 6 ? "1" : "0"; ld.style.width = len.toFixed(1) + "px"; ld.style.transform = "translate(" + bx.toFixed(1) + "px," + by.toFixed(1) + "px) rotate(" + Math.atan2(dy, dx).toFixed(4) + "rad)"; }
            d.style.opacity = "1"; d.style.pointerEvents = "auto"; d.style.transform = "translate(" + r.x0 + "px," + r.y0 + "px)"; }
          for (const [id, d] of authEls) if (!used3.has(id)) { d.style.opacity = "0"; d.style.pointerEvents = "none"; const ld = leadEls.get(id); if (ld) ld.style.opacity = "0"; } }
        { const S = P.current.sky; const used2 = new Set<string>();
          const put = (key: string, html: string, x: number, y: number, cls: string, onTap?: () => void) => { let d = skyLabels.get(key); if (!d) { d = document.createElement("div"); d.className = cls; layer.appendChild(d); skyLabels.set(key, d); } if (d.dataset.t !== html) { d.dataset.t = html; d.innerHTML = html; } d.onclick = onTap ? (e) => { e.stopPropagation(); onTap(); } : null;
            const lw = Math.min(260, html.replace(/<[^>]+>/g, "").length * 7.2 + 26), lh = 26; x = Math.max(6 + lw / 2, Math.min(w - 6 - lw / 2, x)); const top0 = P.current.topInset ?? (w < 600 ? 250 : 130); const out = (q: { x0: number; y0: number; x1: number; y1: number }) => q.x0 < 4 || q.x1 > w - 4 || q.y0 < top0 || q.y1 > h - 120;
            let r = { x0: x - lw / 2, y0: y - lh / 2, x1: x + lw / 2, y1: y + lh / 2 }; for (const dy of [0, -30, 30, -60]) { const q = { x0: r.x0, y0: y - lh / 2 + dy, x1: r.x1, y1: y + lh / 2 + dy }; if (!out(q) && !hit(q)) { r = q; break; } if (dy === -60) r = { x0: -1, y0: -1, x1: -1, y1: -1 }; }
            d.classList.remove("gs-sky-dot");
            if (r.x0 < 0) { if (!onTap || y < top0 || y > h - 120 || x < 8 || x > w - 8) { d.style.opacity = "0"; d.style.pointerEvents = "none"; return; }
              d.classList.add("gs-sky-dot"); used2.add(key); d.style.opacity = "1"; d.style.pointerEvents = "auto"; d.style.transform = "translate(" + (x - 22) + "px," + (y - 22) + "px)"; return; }
            placed.push(r); used2.add(key); d.style.opacity = "1"; d.style.pointerEvents = onTap ? "auto" : "none"; d.style.transform = "translate(" + r.x0 + "px," + r.y0 + "px)"; };
          if (S) { if (S.sel != null) { const v = starPos(S.sel, S.selGroup); const m = memList.find((x) => x.id === S.sel); if (v && m) { const s = proj(v.x, v.y, v.z); if (s.ok) put("sel", "✦ " + m.name, s.x, s.y - 18, "gs-sky gs-sky-sel"); } }
            for (const o of sgs.values()) { if (S.sel != null || o.opT < 0.15 || S.open === o.gr.key) continue; const s = proj(o.pos.x, o.pos.y, o.pos.z); if (!s.ok) continue; const dist = camera.position.distanceTo(o.pos); if (o.gr.tier === 1 && dist > 40) continue;
              put("g" + o.gr.key, o.gr.label + " <span>" + o.gr.count.toLocaleString("en-US") + "</span>", s.x, s.y + 4, "gs-sky", () => P.current.onSkyGroup?.(o.gr.key)); }
            if (memList.length && S.sel == null) { const near = camera.position.distanceTo(memPos.get(memList[0].id) ?? camera.position) < 22; if (near) for (const m of memList.slice(0, 5)) { const v = memPos.get(m.id)!; const s = proj(v.x, v.y, v.z); if (s.ok) put("m" + m.id, m.name, s.x, s.y - 14, "gs-sky gs-sky-m", () => P.current.onSkyPick?.(m.id)); } } }
          for (const [k, d] of skyLabels) if (!used2.has(k)) { d.style.opacity = "0"; d.style.pointerEvents = "none"; } }
        // city labels, biggest first, never overlapping (and never over a flow)
        const bs = [...P.current.beacons].filter((b) => b.count > 0).sort((a, b) => (b.hi ? 1e6 : 0) + b.count - ((a.hi ? 1e6 : 0) + a.count));
        const used = new Set<string>();
        for (const b of bs) {
          const o = bmap.get(b.id); if (!o) continue; const s = proj(o.g.position.x, o.y + 0.2 + o.cur * 0.6, o.g.position.z);
          let d = labels.get(b.id); if (!d) { d = document.createElement("div"); d.className = "gs-label"; d.onclick = (e) => { e.stopPropagation(); P.current.onPlace(b.id); }; layer.appendChild(d); labels.set(b.id, d); }
          const dd2 = d as any; if (dd2._c == null) dd2._c = b.count; dd2._c += (b.count - dd2._c) * (P.current.reduced ? 1 : 0.12); if (Math.abs(b.count - dd2._c) < 0.6) dd2._c = b.count; const txt = b.name + " <span>" + Math.round(dd2._c).toLocaleString("en-US") + "</span>"; if (d.dataset.t !== txt) { d.dataset.t = txt; d.innerHTML = txt; }
          const lw = b.name.length * 9 + 44, lh = 30; const r = { x0: s.x - lw / 2, y0: s.y - lh - 6, x1: s.x + lw / 2, y1: s.y - 6 };
          const ovD = camera.position.distanceTo(controls.target); const minor = ovD > 38 && !b.hi && used.size >= (w < 600 ? 5 : 9);
          const showLbl = ovD <= 38 || b.hi || minor === false && used.size < (w < 600 ? 5 : 9) || o === hovB;
          if (!showLbl || !s.ok || minor || r.x1 < 0 || r.x0 > w || r.y1 < 0 || r.y0 > h || hit(r) || b.dim) { d.style.opacity = "0"; d.style.pointerEvents = "none"; continue; }
          placed.push(r); used.add(b.id); d.style.opacity = "1"; d.style.pointerEvents = "auto"; d.style.transform = "translate(" + r.x0 + "px," + r.y0 + "px)";
        }
        for (const [id, d] of labels) if (!used.has(id) && !bs.find((b) => b.id === id)) { d.style.opacity = "0"; d.style.pointerEvents = "none"; }
        // event flags first (they are interactive), clustered on a 48px grid
        const evs = P.current.events.filter((e) => e.lat != null && e.lon != null);
        const cl: { x: number; y: number; evs: AtlasEvent[] }[] = [];
        for (const e of evs) { const q = XY(e.lon!, e.lat!); const s = proj(q.x, hAtLL(e.lon!, e.lat!) + 0.5, q.z); if (!s.ok || s.x < -20 || s.y < -20 || s.x > w + 20 || s.y > h + 20) continue; const c = cl.find((c) => Math.abs(c.x - s.x) < (w < 600 ? 86 : 52) && Math.abs(c.y - s.y) < (w < 600 ? 86 : 52)); if (c) c.evs.push(e); else cl.push({ x: s.x, y: s.y, evs: [e] }); }
        while (flags.length < cl.length) { const d = document.createElement("div"); d.className = "gs-flag"; d.setAttribute("data-testid", "map-event"); layer.appendChild(d); flags.push(d); }
        flags.forEach((d, i) => {
          const c = cl[i]; if (!c) { d.style.display = "none"; return; }
          let fy = c.y - 40; for (let k = 0; k < 4 && hit({ x0: c.x - 18, y0: fy + 4, x1: c.x + 18, y1: fy + 40 }); k++) fy += 30;
          d.style.display = "flex"; d.style.transform = "translate(" + (c.x - 22) + "px," + fy + "px)"; d.classList.toggle("near", camera.position.distanceTo(controls.target) < (w < 600 ? 52 : 44));
          const n = c.evs.length; const key = c.evs.map((e) => e.id).join(",");
          if (d.dataset.key !== key) {
            d.dataset.key = key; d.dataset.layer = c.evs.some((e) => e.layer === "riwaya") ? "riwaya" : c.evs.some((e) => e.layer === "aimma") ? "aimma" : "ctx"; d.innerHTML = "<span class='gs-rip'></span><span class='gs-rip gs-rip2'></span><span class='gs-glyph'></span>" + (n > 1 ? "<span class='gs-n'>" + n + "</span>" : "<span class='gs-t'>" + c.evs[0].title + (c.evs[0].date ? " <b>" + c.evs[0].date + "</b>" : "") + "</span>");
            d.title = ""; d.dataset.count = String(n);
            d.onclick = (ev) => { ev.stopPropagation(); closeList();
              if (n === 1) { P.current.onEvent(c.evs[0]); return; }
              const dist = camera.position.distanceTo(controls.target);
              if (n > 6 && dist > 16) { const e0 = c.evs[0]; fly({ lon: e0.lon!, lat: e0.lat!, dist: Math.max(10, dist * 0.45), t: Date.now() }); return; }
              const L = document.createElement("div"); L.className = "gs-list"; L.style.transform = "translate(" + Math.min(w - 260, Math.max(8, c.x - 120)) + "px," + Math.max(8, c.y + 8) + "px)";
              for (const e of c.evs) { const b = document.createElement("button"); b.textContent = e.title; b.onclick = (x) => { x.stopPropagation(); closeList(); P.current.onEvent(e); }; L.appendChild(b); }
              layer.appendChild(L); listOpen = L; };
            d.onmouseenter = () => { tip.style.display = "block"; tip.innerHTML = n === 1 ? "<b>" + c.evs[0].title + "</b><br>" + (c.evs[0].type_label ?? "") + (c.evs[0].date ? " — " + c.evs[0].date : "") + "<br><i>سياق تاريخي من إضافة المكتبة</i>" : n + " أحداث هنا — اضغط للتكبير"; tip.style.transform = "translate(" + Math.min(w - 280, c.x + 16) + "px," + (c.y - 10) + "px)"; };
            d.onmouseleave = () => { tip.style.display = "none"; };
          }
          placed.push({ x0: c.x - 20, y0: fy + 4, x1: c.x + 20, y1: fy + 42 });
        });
      };
      renderer.domElement.addEventListener("pointerdown", closeList);
      // ---- «سماء الرواة»: narrators with no stated place; groups (nebulae) → sub-groups → stars; never on the ground ----
      const skyG = new THREE.Group(); scene.add(skyG);
      const nebTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!; const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, "rgba(14,22,46,0.92)"); gr.addColorStop(0.55, "rgba(14,22,46,0.6)"); gr.addColorStop(1, "rgba(14,22,46,0)"); x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
        for (let i = 0; i < 90; i++) { const a = Math.random() * 6.283, r = Math.pow(Math.random(), 0.8) * 44; x.fillStyle = "rgba(225,235,255," + (0.35 + Math.random() * 0.6) + ")"; x.beginPath(); x.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 0.6 + Math.random() * 1.2, 0, 6.283); x.fill(); } return new THREE.CanvasTexture(c); })();
      const skyBase = XY(46.5, 36.5); const gpos = (gr: SkyGroup) => new THREE.Vector3(skyBase.x + (gr.u - 0.5) * 34, (gr.tier ? 5.2 : 6.4) + Math.sin(Math.PI * gr.u) * 0.8, skyBase.z + (gr.tier ? 2.5 : 0));
      type SG = { gr: SkyGroup; spr: any; pos: any; op: number; opT: number; sc: number };
      const sgs = new Map<string, SG>(); let memPts: any = null; let memPos: Map<number, any> = new Map(); let memList: SkyMember[] = [];
      const rvG = new THREE.Group(); scene.add(rvG); let lastRv: unknown = undefined;
      const rvMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uNight: { value: 1 } },
        vertexShader: "attribute float aD; varying float vD; void main(){ vD = aD; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
        fragmentShader: "uniform float uT; uniform float uNight; varying float vD; void main(){ float f = 0.5 + 0.5 * sin(vD * 2.2 - uT * 1.6); vec3 day = mix(vec3(0.16,0.55,0.66), vec3(0.62,0.9,0.92), f * 0.6); vec3 nig = mix(vec3(0.20,0.36,0.62), vec3(0.78,0.86,1.0), pow(f, 6.0) * 0.8); gl_FragColor = vec4(mix(day, nig, uNight), 0.88); }" });
      const syncRivers = () => { rvMat.uniforms.uNight.value = P.current.night ? 1 : 0; rvMat.uniforms.uT.value = P.current.reduced ? 0 : performance.now() / 1000; const R0 = P.current.rivers ?? null; if (R0 === lastRv) return; lastRv = R0;
        for (const c of [...rvG.children]) { rvG.remove(c); (c as any).geometry?.dispose(); }
        for (const rv of R0 ?? []) { const pts = rv.pts.map(([lo, la]) => { const q = XY(lo, la); return new THREE.Vector3(q.x, hAtLL(lo, la) + 0.06, q.z); }); if (pts.length < 2) continue;
          const cv = new THREE.CatmullRomCurve3(pts); const segs = Math.min(600, pts.length * 4); const geo = new THREE.TubeGeometry(cv, segs, 0.045, 4, false);
          const len = cv.getLength(); const uv = geo.attributes.uv; const aD = new Float32Array(uv.count); for (let i = 0; i < uv.count; i++) aD[i] = uv.getX(i) * len; geo.setAttribute("aD", new THREE.BufferAttribute(aD, 1));
          const m = new THREE.Mesh(geo, rvMat); m.renderOrder = 1; rvG.add(m); } };
      const mdG = new THREE.Group(); scene.add(mdG); let lastMd: unknown = undefined; const mdMat = new THREE.LineBasicMaterial({ color: 0xcfd8ee, transparent: true, opacity: 0.38, depthWrite: false });
      const syncModern = () => { const M0 = P.current.modern ?? null; mdMat.color.set(P.current.night !== false ? 0xcfd8ee : 0x4a3a2a); if (M0 === lastMd) return; lastMd = M0; for (const c of [...mdG.children]) { mdG.remove(c); (c as any).geometry?.dispose(); }
        for (const l of M0 ?? []) { const pts = l.map(([lo, la]) => { const q = XY(lo, la); return new THREE.Vector3(q.x, hAtLL(lo, la) + 0.07, q.z); }); if (pts.length < 2) continue; const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mdMat); ln.renderOrder = 2; mdG.add(ln); } };
      const brG = new THREE.Group(); scene.add(brG); let lastBr: unknown = undefined; let brLab: { label: string; p: any }[] = []; const brEls = new Map<string, HTMLDivElement>();
      const brMat = new THREE.LineDashedMaterial({ color: 0xf2dfb4, transparent: true, opacity: 0.55, dashSize: 0.5, gapSize: 0.35, depthWrite: false });
      const syncBorders = () => { const nt = !!P.current.night; brMat.color.set(nt ? 0xf2dfb4 : 0x6b3f1c); brMat.opacity = nt ? 0.6 : 0.85; syncRivers(); syncModern(); const B = P.current.borders ?? null; if (B === lastBr) return; lastBr = B; for (const c of [...brG.children]) { brG.remove(c); (c as any).geometry?.dispose(); } brLab = [];
        for (const f of B ?? []) { let best: { a: number; c: any } | null = null;
          for (const r of f.rings) { const pts: any[] = []; for (let i = 0; i < r.length; i++) { const [lo, la] = r[i]; const q = XY(lo, la); pts.push(new THREE.Vector3(q.x, hAtLL(lo, la) + 0.08, q.z)); }
            if (pts.length < 3) continue; pts.push(pts[0].clone()); const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), brMat); ln.computeLineDistances(); ln.renderOrder = 2; brG.add(ln);
            let a = 0, cx = 0, cz = 0; for (const [lo, la] of r) { cx += lo; cz += la; } cx /= r.length; cz /= r.length; for (let i = 0; i < r.length; i++) { const p = r[i], o = r[(i + 1) % r.length]; a += p[0] * o[1] - o[0] * p[1]; }
            a = Math.abs(a); if (!best || a > best.a) { const q = XY(cx, cz); best = { a, c: new THREE.Vector3(q.x, hAtLL(cx, cz) + 0.4, q.z) }; } }
          if (best && best.a > 20 && f.label) brLab.push({ label: f.label, p: best.c }); } };
      const thG = new THREE.Group(); scene.add(thG); let lightFns: { a: () => void; m: (t: number) => void } | null = null;
      const starPos = (id: number | null | undefined, grp?: string | null) => { if (id != null && memPos.has(id)) return memPos.get(id); const s = grp ? sgs.get(grp) : null; return s ? s.pos : null; };
      let lastOpen: string | null = null, lastSel: number | null = null;
      const syncSky = () => {
        const S = P.current.sky; const want = new Set<string>();
        for (const gr of S?.groups ?? []) { want.add(gr.key); let o = sgs.get(gr.key);
          if (!o) { const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: nebTex, transparent: true, depthWrite: false, depthTest: false, opacity: 0 })); spr.visible = false; skyG.add(spr); o = { gr, spr, pos: gpos(gr), op: 0, opT: 0, sc: 1 }; sgs.set(gr.key, o); }
          o.gr = gr; o.pos = gpos(gr); o.spr.position.copy(o.pos); o.spr.material.color.set("#ffffff").lerp(new THREE.Color(gr.color), 0.35);
          o.sc = Math.min(gr.tier ? 4.2 : 6.2, (gr.tier ? 1.4 : 2.2) + Math.sqrt(gr.count) * (gr.tier ? 0.05 : 0.045)); o.opT = gr.dim ? 0.18 : S?.open === gr.key ? 0.12 : gr.tier ? 0.85 : 0.75; } 
        for (const [k, o] of sgs) if (!want.has(k)) o.opT = 0;
        // members of the open group: one Points draw call (instanced on the GPU), sized by isnad count
        if (memPts) { skyG.remove(memPts); memPts.geometry.dispose(); memPts = null; } memPos = new Map(); memList = S?.members ?? [];
        if (memList.length) { const c0 = sgs.get(memList[0].group)?.pos ?? new THREE.Vector3(0, 9, -HD * 0.2); const A: number[] = [], Z: number[] = [], K: number[] = [];
          const sel = S?.sel; memList.forEach((m, i) => { const r = 0.2 * Math.sqrt(i + 1), a = i * 2.39996; const v = new THREE.Vector3(c0.x + Math.cos(a) * r, c0.y + Math.sin(a) * r * 0.62, c0.z + Math.sin(a) * r * 0.3); memPos.set(m.id, v); A.push(v.x, v.y, v.z);
            Z.push((m.id === sel ? 2.4 : 1) * (5 + Math.min(16, Math.log10(1 + m.n) * 4.2))); const cc = new THREE.Color(m.id === sel ? "#FFE6A8" : "#DCE8FF"); K.push(cc.r, cc.g, cc.b); });
          const geo2 = new THREE.BufferGeometry(); geo2.setAttribute("position", new THREE.Float32BufferAttribute(A, 3)); geo2.setAttribute("size", new THREE.Float32BufferAttribute(Z, 1)); geo2.setAttribute("color", new THREE.Float32BufferAttribute(K, 3));
          memPts = new THREE.Points(geo2, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uDim: { value: sel != null ? 0.45 : 1 } },
            vertexShader: "attribute float size; attribute vec3 color; varying vec3 vC; varying float vS; void main(){ vC=color; vS=size; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=size*(13.0/-mv.z)*" + (Math.min(window.devicePixelRatio || 1, 2)).toFixed(1) + "; gl_Position=projectionMatrix*mv; }",
            fragmentShader: "uniform float uDim; varying vec3 vC; varying float vS; void main(){ float d=length(gl_PointCoord-0.5); float a=smoothstep(0.5,0.0,d); a=a*a; float hi=step(20.0,vS); gl_FragColor=vec4(vC*(0.7+hi*0.4),a*(hi>0.5?0.9:0.35*uDim)); }" }));
          memPts.frustumCulled = false; skyG.add(memPts); }
        // threads of the selected narrator: ground→sky (city) or sky→sky (star / bundled group); few and bundled
        for (const c of [...thG.children]) { thG.remove(c); c.geometry?.dispose?.(); }
        const to = starPos(S?.sel, S?.selGroup); const th = S?.threads ?? [];
        if (to && th.length) { const mx = Math.max(...th.map((t) => t.count));
          for (const t of th) { let from: any = null; if (t.from.city) { const b = bmap.get(t.from.city); if (b) from = b.g.position.clone().setY(b.y + 0.3); } else from = starPos(t.from.star, t.from.group); if (!from) continue;
            const mid = from.clone().lerp(to, 0.5); mid.y = Math.max(from.y, to.y) + 1.5; const cv = new THREE.QuadraticBezierCurve3(from, mid, to.clone()); const rr = 0.04 + 0.12 * Math.sqrt(t.count / mx);
            thG.add(new THREE.Mesh(new THREE.TubeGeometry(cv, 48, rr * 1.6, 8, false), new THREE.MeshBasicMaterial({ color: 0x0c1422, transparent: true, opacity: 0.3, depthWrite: false })));
            thG.add(new THREE.Mesh(new THREE.TubeGeometry(cv, 48, rr * 0.6, 8, false), new THREE.MeshBasicMaterial({ color: new THREE.Color(t.color), toneMapped: false, transparent: true, opacity: 0.95 }))); } }
        if ((S?.open ?? null) !== lastOpen) { lastOpen = S?.open ?? null; const o = lastOpen ? sgs.get(lastOpen) : null; if (o) flyTo3(o.pos, (P.current.sky?.groups.find((x) => x.key === lastOpen)?.tier ? 16 : 30)); }
        if ((S?.sel ?? null) !== lastSel) { lastSel = S?.sel ?? null; if (to && lastSel != null) flyTo3(to.clone().setY(to.y * 0.55), 34); }
      };
      const flyTo3 = (t: any, dist: number) => { const dir = camera.position.clone().sub(controls.target).setY(0).normalize(); if (!isFinite(dir.x)) dir.set(0, 0, 1);
        flight = { t0: performance.now(), dur: 1500, fT: controls.target.clone(), tT: t.clone().add(new THREE.Vector3(0, -dist * 0.16, 0)), fP: camera.position.clone(), tP: t.clone().add(dir.multiplyScalar(dist * 0.8)).add(new THREE.Vector3(0, dist * 0.45, 0)) }; };
      const skyLabels = new Map<string, HTMLDivElement>(); const authEls = new Map<number, HTMLDivElement>(); const leadEls = new Map<number, HTMLDivElement>(); const nebs = new Map<string, HTMLDivElement>();
      const nearMem = (sx: number, sy: number) => { let best: SkyMember | null = null, bd = 16; for (const m of memList) { const v = memPos.get(m.id); if (!v) continue; const s = proj(v.x, v.y, v.z); const d = Math.hypot(s.x - sx, s.y - sy); if (s.ok && d < bd) { bd = d; best = m; } } return best; };
      const nearGroup = (sx: number, sy: number) => { let best: SG | null = null, bd = 1e9; for (const o of sgs.values()) { if (o.opT < 0.15 || P.current.sky?.open === o.gr.key) continue; const s = proj(o.pos.x, o.pos.y, o.pos.z); const e = proj(o.pos.x + o.sc * 0.5, o.pos.y, o.pos.z); const rad = Math.max(26, Math.abs(e.x - s.x)); const d = Math.hypot(s.x - sx, s.y - sy); if (s.ok && d < rad && d < bd) { bd = d; best = o; } } return best; };
      // ---- touch & hover: a warm light follows the finger, cities rise, flows ignite, a ripple answers every tap ----
      const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2(); let ptr: { x: number; y: number } | null = null; let downAt: { x: number; y: number; t: number } | null = null;
      const hoverLight = new THREE.PointLight(0xffd49a, 0, 16, 1.6); scene.add(hoverLight);
      const glowSpr = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xffe0a8, opacity: 0 })); glowSpr.scale.setScalar(3.2); scene.add(glowSpr);
      const hoverPt = new THREE.Vector3(); let hovB: BObj | null = null;
      const ripples: { m: any; t0: number }[] = [];
      const ripple = (p3: any, col = 0xffe2a0) => { const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); m.rotation.x = -Math.PI / 2; m.position.copy(p3); m.position.y += 0.08; scene.add(m); ripples.push({ m, t0: performance.now() }); };
      const rel = (e: PointerEvent) => { const r = renderer.domElement.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      const pick = (sx: number, sy: number) => { ndc.set((sx / el.clientWidth) * 2 - 1, -(sy / el.clientHeight) * 2 + 1); ray.setFromCamera(ndc, camera); const hit = ray.intersectObject(terrain, false)[0]; return hit ? hit.point : null; };
      const nearB = (sx: number, sy: number, lim = 30) => { let best: BObj | null = null, bd = lim; for (const o of bmap.values()) { if (o.target < 0.01 || o.dim < 0.5) continue; const s = proj(o.g.position.x, o.y + 0.3, o.g.position.z); const d = Math.hypot(s.x - sx, s.y - sy); if (s.ok && d < bd) { bd = d; best = o; } } return best; };
      const nearF = (sx: number, sy: number) => { let best: FObj | null = null, bd = 16; for (const fo of flowObjs) for (let i = 1; i < 12; i++) { const q = fo.cv.getPoint(i / 12); const s = proj(q.x, q.y, q.z); const d = Math.hypot(s.x - sx, s.y - sy); if (s.ok && d < bd) { bd = d; best = fo; } } return best; };
      renderer.domElement.addEventListener("pointermove", (e: PointerEvent) => { ptr = rel(e); });
      renderer.domElement.addEventListener("pointerleave", () => { ptr = null; });
      renderer.domElement.addEventListener("pointerdown", (e: PointerEvent) => { const q = rel(e); downAt = { ...q, t: performance.now() }; ptr = q; });
      renderer.domElement.addEventListener("pointerup", (e: PointerEvent) => { const q = rel(e); const d0 = downAt; downAt = null; if (!d0 || Math.hypot(q.x - d0.x, q.y - d0.y) > 8 || performance.now() - d0.t > 600) return;
        const sm2 = nearMem(q.x, q.y); if (sm2) { P.current.onSkyPick?.(sm2.id); return; }
        const sg = nearGroup(q.x, q.y); if (sg) { ripple(sg.pos.clone().setY(sg.pos.y - 0.1), 0xdce8ff); P.current.onSkyGroup?.(sg.gr.key); return; }
        const b = nearB(q.x, q.y, 84); const p3 = b ? b.g.position.clone().setY(b.y) : pick(q.x, q.y); if (p3) ripple(p3, b ? 0xffe2a0 : 0xbfe8ff);
        if (b) { P.current.onPlace(b.b.id); return; } const fo = nearF(q.x, q.y); if (fo) { hotFlow = fo; tip.style.display = "block"; } else P.current.onEmpty?.(); });
      // drifting haze clouds (art direction; no data)
      const cloudTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!; for (let i = 0; i < 9; i++) { const cx = 30 + Math.random() * 68, cy = 44 + Math.random() * 40, r = 18 + Math.random() * 22; const gr = x.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, "rgba(255,255,255,0.55)"); gr.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); } return new THREE.CanvasTexture(c); })();
      const clouds: any[] = [];
      if (tier !== "low") for (let i = 0; i < 0; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, transparent: true, depthWrite: false, opacity: 0.0, color: 0xfff6ea })); const k = 6 + Math.random() * 8; s.scale.set(k * 1.8, k, 1); s.position.set((Math.random() - 0.5) * WD * 1.1, 5 + Math.random() * 3.5, (Math.random() - 0.5) * HD * 1.1); (s as any).v = 0.12 + Math.random() * 0.18; scene.add(s); clouds.push(s); }
      const interact = (t: number) => {
        // hover: light + rising city + igniting flow
        if (ptr && !downAt) { const p3 = pick(ptr.x, ptr.y); if (p3) { hoverPt.lerp(p3, 0.25); } const b = nearB(ptr.x, ptr.y); hovB = b; renderer.domElement.style.cursor = b ? "pointer" : "";
          const fo = b ? null : nearF(ptr.x, ptr.y); if (fo !== hotFlow && (fo || !tip.dataset.lock)) hotFlow = fo; }
        hoverLight.position.set(hoverPt.x, hoverPt.y + 2.2, hoverPt.z); hoverLight.intensity = 0;
        glowSpr.position.set(hoverPt.x, hoverPt.y + 0.15, hoverPt.z); glowSpr.material.opacity = 0;
        for (const fo of flowObjs) for (const sp of fo.pulses ?? []) { const u = (t * (fo.spd ?? 0.08) + sp.userData.ph) % 1; sp.position.copy(fo.cv.getPoint(u)); sp.material.opacity = Math.sin(u * Math.PI); }
        for (const fo of flowObjs) { const tgt = fo === hotFlow || fo.f.hot ? 1 : 0; fo.heat += (tgt - fo.heat) * 0.12; fo.core.material.color.copy(fo.base).multiplyScalar(1 + fo.heat * 0.3 + (fo.f.hot ? 0.25 * Math.sin(t * 4) : 0)); fo.tube.material.opacity = 0.55 + 0.4 * fo.heat; }
        if (hotFlow && ptr) { const s = { x: ptr.x, y: ptr.y }; const bs = P.current.beacons; const fn = bs.find((x) => x.id === hotFlow!.f.from)?.name ?? hotFlow.f.from, tn = bs.find((x) => x.id === hotFlow!.f.to)?.name ?? hotFlow.f.to;
          tip.innerHTML = fn + " ← " + tn + "<br><b>" + hotFlow.f.count.toLocaleString("en-US") + "</b> " + (hotFlow.f.unit ?? "زوج رواية"); tip.style.display = "block"; tip.style.transform = "translate(" + Math.min(s.x + 14, el.clientWidth - 270) + "px," + (s.y + 16) + "px)"; }
        else if (!hotFlow) tip.style.display = "none";
        for (const o of sgs.values()) { o.op += (o.opT - o.op) * 0.08; o.spr.material.opacity = o.op * (P.current.reduced ? 1 : 0.9 + 0.1 * Math.sin(t * 0.8 + o.pos.x)); o.spr.scale.setScalar(o.sc); }
        if (ptr && !hotFlow && memList.length) { const m = nearMem(ptr.x, ptr.y); if (m) { tip.innerHTML = m.name + "<br><b>" + m.n.toLocaleString("en-US") + "</b> حديثًا في الأسانيد · بلا بلد منصوص"; tip.style.display = "block"; tip.style.transform = "translate(" + Math.min(ptr.x + 14, el.clientWidth - 270) + "px," + (ptr.y + 16) + "px)"; renderer.domElement.style.cursor = "pointer"; } }
        for (let i = ripples.length - 1; i >= 0; i--) { const r = ripples[i]; const k = (performance.now() - r.t0) / 900; if (k >= 1) { scene.remove(r.m); r.m.geometry.dispose(); ripples.splice(i, 1); continue; } const e = 1 - Math.pow(1 - k, 3); r.m.scale.setScalar(0.3 + e * 3.2); r.m.material.opacity = 0.9 * (1 - k); }
        const cOp = P.current.variant === "toon" ? 0.5 : 0.28; for (const c of clouds) { c.position.x += c.v * 0.016 * (P.current.reduced ? 0 : 1); if (c.position.x > WD * 0.6) c.position.x = -WD * 0.6; const dc = camera.position.distanceTo(c.position); c.material.opacity += (Math.min(cOp, Math.max(0, (dc - 8) / 30) * cOp) - c.material.opacity) * 0.05; }
      };

      // ---- loop with adaptive quality ----
      let raf = 0; const t0 = performance.now(); let frames = 0, fpsT = performance.now(), downgraded = false;
      const loop = () => {
        if (!alive) return; raf = requestAnimationFrame(loop);
        const now = performance.now(); const t = (now - t0) / 1000; const red = P.current.reduced || tier === "low";
        if (flight) { const k = Math.min(1, (now - flight.t0) / flight.dur); const e = ease(k); controls.target.lerpVectors(flight.fT, flight.tT, e); camera.position.lerpVectors(flight.fP, flight.tP, e); camera.position.y += Math.sin(Math.PI * k) * flight.fP.distanceTo(flight.tP) * 0.18; if (k >= 1) flight = null; }
        controls.update(); interact(t); lightFns?.a(); lightFns?.m(t); syncBorders();
        wmat.uniforms.uT.value = red ? 0 : t; pmat.uniforms.uT.value = t;
        const distK = Math.max(0.35, Math.min(2.4, camera.position.distanceTo(controls.target) / 45));
        for (const o of bmap.values()) {
          o.cur += (o.target - o.cur) * 0.08; o.dim += (o.dimT - o.dim) * 0.1; const hv = (o as any).hv = ((o as any).hv ?? 0) + (((o === hovB) ? 1 : 0) - ((o as any).hv ?? 0)) * 0.15; o.g.scale.setScalar(Math.max(0.001, o.cur * distK * (1 + 0.45 * hv))); o.g.position.y = o.y + hv * 0.35;
          const br = 1;
          o.halo.scale.setScalar(1.2); o.halo.material.opacity = 0.0; o.spire.material.opacity = 0; o.spire.visible = false;
          if (o.col) { const hgt = 1.0 + Math.max(0, o.cur) * 3.0; o.col.scale.set(1 + hv * 0.3, hgt, 1 + hv * 0.3); o.col.material.uniforms.uO.value = (0.35 + Math.min(0.6, o.cur * 0.45) + hv * 0.3 + (o.b.hi ? 0.2 : 0)) * o.dim; }
          if (o.pool) { const ps = 3.0 + Math.max(0, o.cur) * 3.2 + hv * 0.8; o.pool.scale.setScalar(ps); o.pool.material.opacity = (0.35 + Math.min(0.5, o.cur * 0.35) + hv * 0.2) * o.dim; }
          const rk = red ? 0.5 : (t * 0.35 + o.g.position.z * 0.05) % 1; o.ring.scale.setScalar(0.6 + rk * 2.2); o.ring.material.opacity = (1 - rk) * 0.5 * o.dim;
          if (o.cur < 0.01 && o.target < 0.01 && o.g.parent) { /* keep hidden */ }
        }
        for (const a of arcObjs) { const k = red ? 1 : Math.min(1, ((t * 0.28 + a.ph) % 1.4)); a.line.geometry.setDrawRange(0, Math.max(0, Math.floor(a.line.geometry.index.count * k / 3) * 3)); const pnt = a.cv.getPoint(Math.min(1, k)); a.comet.visible = false; void pnt; a.comet.material.opacity = k < 1 ? 1 : 0; }
        sGroup.rotation.y = 0;
        if (composer) composer.render(); else renderer.render(scene, camera);
        overlay();
        frames++; if (now - fpsT > 2500) { const fps = (frames * 1000) / (now - fpsT); frames = 0; fpsT = now;
          if (!downgraded && fps < 34 && tier !== "low") { downgraded = true; tier = tier === "high" ? "medium" : "low"; renderer.shadowMap.enabled = false; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tier === "medium" ? 1.25 : 1)); setupPost(); resize(); P.current.onTier?.(tier); } }
      };
      P.current.onTier?.(tier);
      syncBeacons(); syncFlows(); syncArcs(); syncStars(); syncSky(); loop();
      let lastV = P.current.variant;
      const applyVariant = async () => { const v = P.current.variant; const tx = await getTex(v); tmat.map = tx; tmat.needsUpdate = true; toonMat.map = tx; toonMat.needsUpdate = true; terrain.material = v === "toon" ? toonMat : tmat;
        wmat.uniforms.uToon.value = v === "toon" ? 1 : 0; wmat.uniforms.uDeep.value.set(v === "toon" ? "#1d8ea8" : "#0d3550"); wmat.uniforms.uShal.value.set(v === "toon" ? "#7fd8d6" : "#2f7f98");
        lastN = null; applyLight(); };
      const moonTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d")!; const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, "rgba(255,252,240,1)"); gr.addColorStop(0.22, "rgba(246,242,228,1)"); gr.addColorStop(0.26, "rgba(200,215,255,0.28)"); gr.addColorStop(1, "rgba(160,180,255,0)"); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
      const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, transparent: true, depthWrite: false, fog: false, toneMapped: false })); moon.scale.setScalar(26); scene.add(moon);
      let lastN: boolean | null = null;
      const applyLight = () => { const n = P.current.night !== false; if (n === lastN) return; lastN = n;
        sky.set(n ? "#010309" : "#0a1426"); (scene.fog as any).color.set(n ? "#060b18" : "#9cc2e6"); wmat.uniforms.uFogC.value.set(n ? "#050a16" : "#8fc4e0"); (scene.fog as any).density = n ? 0.0032 : 0.0024;
        terrU.uRim.value = n ? 2.1 : 0.45; terrU.uRimCol.value.set(n ? "#cfdcf5" : "#ffe2a0"); terrU.uLo.value = n ? 0.34 : 0.72; terrU.uHi.value = n ? 1.22 : 1.25; terrU.uSat.value = n ? 0.85 : 1.55; terrU.uMist.value.set(n ? "#0e1830" : "#cfe6f2"); terrU.uMistK.value = n ? 0.22 : 0.08; terrU.uCoast.value.set(n ? "#5a76b8" : "#000000").multiplyScalar(n ? 0.55 : 1);
        sun.color.set(n ? "#dfe8ff" : "#fff2dc"); sun.intensity = n ? 3.2 : 1.8; hemi.color.set(n ? "#33456e" : "#d8ecff"); (hemi as any).groundColor.set(n ? "#05040a" : "#4a3418"); hemi.intensity = n ? 0.24 : P.current.variant === "toon" ? 0.95 : 0.55;
        renderer.toneMappingExposure = n ? 1.08 : P.current.variant === "toon" ? 1.16 : 1.04; tmat.color.set(n ? 0xc9b99c : 0xeee8dc); toonMat.color.set(n ? 0xc9b99c : 0xffffff); renderer.domElement.style.filter = n ? "contrast(1.14) brightness(.98) saturate(.9)" : "";
        wmat.uniforms.uDeep.value.set(n ? "#020818" : P.current.variant === "toon" ? "#1d8ea8" : "#0d3550"); wmat.uniforms.uShal.value.set(n ? "#0f2a58" : P.current.variant === "toon" ? "#7fd8d6" : "#2f7f98"); moon.visible = n; wmat.uniforms.uNight.value = n ? 1 : 0; if (!n) wmat.uniforms.uL.value.set(-0.5, 0.8, -0.3).normalize(); };
      // a visible moon: a luminous disc in the upper sky band; the light comes from its direction (far side, toward the camera), so the rim light and the sea glint path match it
      const moonEl = document.createElement("div"); moonEl.className = "gs-moon"; moonEl.innerHTML = "<i></i>"; layer.insertBefore(moonEl, layer.firstChild); moon.scale.setScalar(0.001);
      // a living 3D moon: sphere with a procedural lunar surface (generated here, no external texture), terminator from a fixed sun direction, slow rotation, soft halo
      const moonSurf = (() => { const S = 512, H = 256; const c = document.createElement("canvas"); c.width = S; c.height = H; const x = c.getContext("2d")!;
        let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        x.fillStyle = "#b9b6ae"; x.fillRect(0, 0, S, H);
        for (let i = 0; i < 26; i++) { const cx = rnd() * S, cy = H * 0.2 + rnd() * H * 0.6, r = 18 + rnd() * 60; const gr = x.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, "rgba(70,72,82,.55)"); gr.addColorStop(0.8, "rgba(80,82,92,.35)"); gr.addColorStop(1, "rgba(90,90,98,0)"); x.fillStyle = gr; x.beginPath(); x.ellipse(cx, cy, r, r * 0.8, 0, 0, Math.PI * 2); x.fill(); }
        for (let i = 0; i < 420; i++) { const cx = rnd() * S, cy = rnd() * H, r = 1.5 + Math.pow(rnd(), 3) * 16; const gr = x.createRadialGradient(cx - r * .25, cy - r * .25, 0, cx, cy, r); gr.addColorStop(0, "rgba(60,60,66,.55)"); gr.addColorStop(0.75, "rgba(90,90,96,.35)"); gr.addColorStop(0.9, "rgba(235,232,222,.55)"); gr.addColorStop(1, "rgba(200,198,190,0)"); x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill(); }
        for (let i = 0; i < 9000; i++) { const v = rnd(); x.fillStyle = v > 0.5 ? "rgba(255,255,250,.06)" : "rgba(0,0,0,.06)"; x.fillRect(rnd() * S, rnd() * H, 1.2, 1.2); }
        const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t; })();
      const moon3 = new THREE.Mesh(new THREE.SphereGeometry(1, tier === "low" ? 32 : 48, tier === "low" ? 20 : 32), new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uMap: { value: moonSurf }, uL: { value: new THREE.Vector3(-0.55, 0.25, 0.8).normalize() } },
        vertexShader: "varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
        fragmentShader: "uniform float uT; uniform sampler2D uMap; uniform vec3 uL; varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vec3 n = normalize(vN); float d = dot(n, uL); float lit = smoothstep(-0.06, 0.22, d); vec3 alb = texture2D(uMap, vUv).rgb; float ndv = max(dot(n, normalize(vV)), 0.0); float limb = 0.8 + 0.2 * pow(ndv, 0.5); float lum = dot(alb, vec3(0.333)); float spark = pow(max(lum - 0.62, 0.0) * 2.6, 3.0) * (0.55 + 0.45 * sin(uT * 2.3 + vUv.x * 90.0 + vUv.y * 70.0)) ; vec3 pearl = mix(alb, vec3(lum), 0.45) * vec3(0.97,0.985,1.04); vec3 col = pearl * (0.22 + 2.3 * lit) * limb + vec3(0.92,0.95,1.0) * lit * 0.18 + vec3(0.85,0.9,1.0) * pow(1.0 - ndv, 2.5) * 0.35 + spark * lit * 0.5; gl_FragColor = vec4(col, 1.0); }" }));
      moon3.renderOrder = 5; moon3.material.toneMapped = false; scene.add(moon3);
      const moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: 0xbcccf5, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, opacity: 0.28, fog: false })); moonHalo.renderOrder = 4; scene.add(moonHalo);
      const fwd = new THREE.Vector3(), rgt = new THREE.Vector3(), up3 = new THREE.Vector3(0, 1, 0);
      const moonStep = (t: number) => { if (!moon.visible) { moonEl.style.opacity = "0"; moonEl.style.pointerEvents = "none"; terrU.uPool.value = 0; moon3.visible = false; moonHalo.visible = false; return; } terrU.uPool.value = 1; moonEl.style.pointerEvents = "auto"; const w = el.clientWidth, h = el.clientHeight; const ph = P.current.reduced ? 0.3 : t * 0.012; 
        // world-anchored moon: drifts slowly on a fixed path over the map (Persian Gulf, Red Sea), independent of camera pan/zoom/rotation
        const MS = moonEl as any;
        { const WP: [number, number][] = [[51.5, 27.0], [53.5, 31.0], [47.0, 33.0], [41.0, 32.0], [39.8, 24.5], [38.4, 20.2], [43.5, 18.8], [46.5, 23.5], [49.5, 26.0]];
          if (!P.current.menuOpen && !P.current.reduced) MS._t = (MS._t ?? 0) + Math.min(0.1, t - (MS._lt ?? t)); MS._lt = t;
          const n = WP.length, s = (((MS._t ?? 0) / 90) % 1) * n, i1 = Math.floor(s), f = s - i1; const P0 = WP[(i1 + n - 1) % n], P1 = WP[i1 % n], P2 = WP[(i1 + 1) % n], P3 = WP[(i1 + 2) % n];
          const cr = (p0: number, p1: number, p2: number, p3: number) => 0.5 * ((2 * p1) + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f);
          const q = XY(cr(P0[0], P1[0], P2[0], P3[0]), cr(P0[1], P1[1], P2[1], P3[1])); MS._wx = q.x; MS._wz = q.z; MS.dataset.seg = String(i1 % n); MS.dataset.fr = f.toFixed(2); }
        const MW = new THREE.Vector3(MS._wx, 2.6, MS._wz);
        const sp = proj(MW.x, MW.y, MW.z); const u = sp.x / w, vy = sp.y / h;
        const rad = w < 600 ? 25 : 30; moonEl.style.opacity = sp.ok ? "1" : "0"; moonEl.style.background = "none"; moonEl.style.boxShadow = "none";
        { moon3.visible = true; moonHalo.visible = true; moon3.position.copy(MW); const dist = camera.position.distanceTo(MW); const hh = 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); const ws = rad * 2 / h * hh; moon3.scale.setScalar(ws / 2); const dirC = MW.clone().sub(camera.position).normalize(); moonHalo.position.copy(MW).addScaledVector(dirC, -0.6); moonHalo.scale.setScalar(ws * 2.6); moon3.quaternion.copy(camera.quaternion); moon3.rotateY(P.current.reduced ? 0.6 : t * 0.025); moon3.rotateX(0.12); moon3.material.uniforms.uT.value = t; const br = P.current.reduced ? 0.5 : 0.5 + 0.5 * Math.sin(t * 0.9); moonHalo.material.opacity = 0.28 + 0.1 * br; moonHalo.scale.setScalar(ws * (3.2 + 0.35 * br)); moonHalo.material.color.setHSL(0.62, 0.35, 0.8 + 0.08 * br); } const hit = Math.max(rad, 26); moonEl.style.width = moonEl.style.height = hit * 2 + "px"; moonEl.style.transform = "translate(" + (u * w - hit).toFixed(1) + "px," + (vy - hit).toFixed(1) + "px)";
        fwd.copy(controls.target).sub(camera.position); fwd.y = 0; if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1); fwd.normalize(); rgt.crossVectors(fwd, up3).normalize();
        const el0 = 0.5; const dir = fwd.clone().multiplyScalar(Math.cos(el0)).addScaledVector(rgt, (u - 0.5) * 0.9 * Math.cos(el0)).addScaledVector(up3, Math.sin(el0)).normalize();
        sun.position.copy(dir.clone().multiplyScalar(80)); terrU.uRimDir.value.copy(dir); wmat.uniforms.uL.value.copy(dir);
        // the lamp: the ground point beneath the moon; its soft pool lights the land/sea there
        terrU.uMoonP.value.set(MW.x, 0, MW.z); terrU.uTm.value = t; wmat.uniforms.uMP.value.set(MW.x, 0, MW.z); };
      moonEl.setAttribute("role", "button"); moonEl.setAttribute("aria-label", "القمر: قائمة التحكّم"); moonEl.setAttribute("data-testid", "moon"); moonEl.tabIndex = 0;
      moonEl.style.cursor = "pointer"; moonEl.onclick = (e) => { e.stopPropagation(); P.current.onMoon?.(); };
      moonEl.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); P.current.onMoon?.(); } };
      lightFns = { a: applyLight, m: moonStep }; void applyVariant(); applyLight();
      api.current = { update: () => { syncBeacons(); syncFlows(); syncArcs(); syncStars(); syncSky(); if (P.current.variant !== lastV) { lastV = P.current.variant; void applyVariant(); } }, fly, variant: () => {} };
      (el as any).__gs = { camera, controls, fly, tier: () => tier, dbg: () => ({ sky: [...sgs.values()].map((o) => [o.gr.key, +o.op.toFixed(2), +o.sc.toFixed(1), o.spr.visible, o.spr.parent ? 1 : 0, o.pos.toArray().map((v: number) => +v.toFixed(1))]), flows: fGroup.children.length, arcs: arcObjs.length, beacons: bmap.size, nflows: P.current.flows.length }) };
      cleanup = () => { cancelAnimationFrame(raf); ro.disconnect(); controls.dispose(); renderer.dispose(); renderer.domElement.remove(); layer.innerHTML = ""; };
    })().catch((e) => { console.error("GeoScene", e); });
    return () => { alive = false; cleanup(); };
  }, []);
  useEffect(() => { api.current?.update(); }, [p.beacons, p.flows, p.arcs, p.stars, p.variant, p.sky]);
  useEffect(() => { if (p.cam) api.current?.fly(p.cam); }, [p.cam]);
  return (
    <div style={{ position: "absolute", inset: 0 }} data-testid={p.testId ?? "geo-scene"}>
      <style>{GS_CSS}</style>
      <div ref={wrap} style={{ position: "absolute", inset: 0 }} />
      <div style={{ position: "absolute", inset: 0, pointerEvents: "none", background: p.night !== false ? "radial-gradient(ellipse 85% 75% at 50% 42%, rgba(0,0,0,0) 50%, rgba(0,1,6,.82) 100%)" : "radial-gradient(ellipse 85% 75% at 50% 42%, rgba(0,0,0,0) 62%, rgba(20,30,50,.22) 100%)" }} />
      <div style={{ position: "absolute", inset: 0, pointerEvents: "none", mixBlendMode: "soft-light", background: p.night !== false ? "linear-gradient(180deg,rgba(10,40,80,.45) 0%,rgba(0,0,0,0) 45%,rgba(0,0,0,.5) 100%)" : "linear-gradient(180deg,rgba(255,200,120,.16) 0%,rgba(0,0,0,0) 50%,rgba(40,140,170,.14) 100%)" }} />
      <div style={{ position: "absolute", inset: 0, pointerEvents: "none", opacity: 0.07, mixBlendMode: "overlay", backgroundImage: "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='140' height='140'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='140' height='140' filter='url(%23n)'/></svg>\")" }} />
      {p.focusBlur ? <div style={{ position: "absolute", inset: 0, pointerEvents: "none", backdropFilter: "blur(2.5px)", WebkitBackdropFilter: "blur(2.5px)", WebkitMaskImage: "radial-gradient(ellipse 55% 50% at 50% 48%, transparent 55%, #000 100%)", maskImage: "radial-gradient(ellipse 55% 50% at 50% 48%, transparent 55%, #000 100%)", transition: "opacity .6s" }} /> : null}
      <style>{p.menuOpen ? ".gs-label,.gs-sky,.gs-sky-dot,.gs-flag,.gs-auth,.gs-lead,.gs-br{opacity:0!important;pointer-events:none!important;transition:opacity .35s ease}" : ""}</style>
      <div ref={ov} style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }} />
    </div>
  );
}
const GS_CSS = ".gs-moon::after{content:'';position:absolute;left:50%;top:50%;width:1500px;height:1500px;margin:-750px 0 0 -750px;pointer-events:none;background:conic-gradient(from 150deg at 50% 50%,transparent 0deg,rgba(200,218,255,.07) 6deg,transparent 11deg,rgba(200,218,255,.10) 19deg,transparent 26deg,rgba(220,230,255,.06) 33deg,transparent 41deg,rgba(200,218,255,.09) 50deg,transparent 58deg,transparent 360deg);-webkit-mask-image:radial-gradient(circle,transparent 3%,#000 8%,transparent 60%);mask-image:radial-gradient(circle,transparent 3%,#000 8%,transparent 60%);mix-blend-mode:screen;animation:gsShaft 14s ease-in-out infinite alternate}@keyframes gsShaft{from{opacity:.65;transform:rotate(-2deg)}to{opacity:1;transform:rotate(2deg)}}@media (prefers-reduced-motion: reduce){.gs-moon::after{animation:none}}.gs-moon::before{content:'';position:absolute;inset:-420%;border-radius:50%;background:repeating-conic-gradient(from 0deg at 50% 50%,rgba(190,212,255,.11) 0 3deg,transparent 3deg 11deg);-webkit-mask-image:radial-gradient(circle,#000 0,transparent 62%);mask-image:radial-gradient(circle,#000 0,transparent 62%);animation:gsRays 240s linear infinite}@keyframes gsRays{to{transform:rotate(360deg)}}@media (prefers-reduced-motion: reduce){.gs-moon::before{animation:none}}" + ".gs-moon{position:absolute;left:0;top:0;border-radius:50%;pointer-events:none;transition:opacity .6s;background:radial-gradient(circle at 38% 36%,#fffdf2 0%,#f1ecd8 45%,#cfd3de 100%);box-shadow:0 0 18px 6px rgba(214,228,255,.55),0 0 60px 24px rgba(150,180,255,.28),0 0 130px 60px rgba(110,140,230,.14)}.gs-moon i{position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle at 62% 30%,rgba(140,146,165,.35) 0 9%,transparent 10%),radial-gradient(circle at 34% 64%,rgba(140,146,165,.3) 0 12%,transparent 13%),radial-gradient(circle at 70% 68%,rgba(140,146,165,.25) 0 7%,transparent 8%);box-shadow:inset -7px -3px 10px rgba(80,90,130,.35)}" + ".gs-lead{position:absolute;left:0;top:0;height:0;border-top:1px solid rgba(233,196,106,.7);transform-origin:0 0;pointer-events:none;transition:opacity .4s}.gs-lead::after{content:'';position:absolute;right:-3px;top:-4px;width:6px;height:6px;border-radius:50%;background:#E9C46A;box-shadow:0 0 0 2px rgba(233,196,106,.25)}.gs-flag .gs-pole{background:linear-gradient(#f2d9a0,rgba(242,217,160,.2))!important;width:1.5px!important}.gs-flag .gs-pen{width:12px!important;height:12px!important;clip-path:none!important;transform:rotate(45deg)!important;animation:none!important;border-radius:2px;border:1.5px solid #ffe9b8;box-shadow:0 2px 8px rgba(0,0,0,.5);left:19px!important;bottom:21px!important;background:linear-gradient(135deg,#ff9a6a,#c4472b)!important}.gs-flag[data-layer=aimma] .gs-pen{background:linear-gradient(135deg,#7fe0b0,#1f8a5c)!important}.gs-flag[data-layer=ctx] .gs-pen{background:linear-gradient(135deg,#c9cfd8,#7d8796)!important}.gs-t{font-size:15px!important;padding:3px 11px 4px!important;bottom:48px!important}" + ".gs-sky.gs-sky-dot{width:44px;height:44px;padding:0;border:none;background:transparent;font-size:0;color:transparent}.gs-sky.gs-sky-dot::after{content:'';position:absolute;left:15px;top:15px;width:14px;height:14px;border-radius:50%;background:#DCE8FF;box-shadow:0 0 0 3px rgba(150,180,255,.35)}.gs-night .gs-neb{background:radial-gradient(circle,rgba(150,175,240,.34) 0%,rgba(110,135,210,.22) 36%,rgba(80,100,180,.1) 58%,rgba(80,100,180,0) 70%)}" + ".gs-br{position:absolute;left:0;top:0;pointer-events:none;font:italic 13px Amiri,serif;letter-spacing:.5px;color:rgba(246,232,200,.78);text-shadow:0 1px 3px rgba(0,0,0,.8);white-space:nowrap;transition:opacity .4s}" + ".gs-t{display:none;position:absolute;bottom:42px;left:50%;transform:translateX(-50%);white-space:nowrap;max-width:220px;overflow:hidden;text-overflow:ellipsis;padding:2px 9px 3px;border-radius:9px;font:14px Amiri,serif;color:#FBE3D2;background:rgba(40,14,10,.82);border:1px solid rgba(232,160,90,.55);pointer-events:none}.gs-t b{font:500 11px 'IBM Plex Sans Arabic',sans-serif;color:#E8B08A;margin-inline-start:4px}.gs-flag.near .gs-t{display:block;animation:exIn .3s ease}" + ".gs-auth{position:absolute;left:0;top:0;white-space:nowrap;cursor:pointer;padding:3px 12px 4px;border-radius:6px;font:15px Amiri,serif;color:#F6E7C1;background:linear-gradient(180deg,rgba(40,28,10,.92),rgba(24,16,6,.88));border:1px solid rgba(217,180,90,.8);box-shadow:0 4px 14px rgba(0,0,0,.45);transition:opacity .4s,transform .5s cubic-bezier(.2,.8,.2,1)}.gs-auth i{font-style:normal;color:#E9C46A;margin-inline-end:6px}.gs-auth.sel{border-color:#FFE6A8;box-shadow:0 0 0 2px rgba(255,230,168,.35),0 4px 14px rgba(0,0,0,.45)}" + ".gs-neb{position:absolute;left:0;top:0;pointer-events:none;border-radius:50%;transition:opacity .4s;background:radial-gradient(circle,rgba(26,38,74,.95) 0%,rgba(18,28,58,.78) 38%,rgba(14,22,46,.35) 58%,rgba(14,22,46,0) 70%);box-shadow:0 0 0 1px rgba(190,210,255,.0)}" +
  ".gs-neb::before,.gs-neb::after{display:none;content:'';position:absolute;inset:22%;border-radius:50%;background:radial-gradient(circle at 30% 40%,#fff 0 1.2px,transparent 1.6px),radial-gradient(circle at 70% 30%,#dfe8ff 0 1px,transparent 1.4px),radial-gradient(circle at 55% 70%,#fff 0 1.4px,transparent 1.8px),radial-gradient(circle at 20% 75%,#cfe0ff 0 .9px,transparent 1.3px),radial-gradient(circle at 80% 65%,#fff 0 1px,transparent 1.4px);opacity:.85}" +
  ".gs-neb::after{inset:30%;transform:rotate(140deg);opacity:.6}" + ".gs-moon::before,.gs-moon::after{display:none!important}.gs-moon{background:none!important;box-shadow:none!important}.gs-moon i{display:none}" + ".gs-sky{position:absolute;left:0;top:0;white-space:nowrap;cursor:pointer;padding:2px 10px 3px;border-radius:13px;font:500 12.5px 'IBM Plex Sans Arabic',sans-serif;color:#DCE8FF;background:rgba(10,16,32,.55);border:1px solid rgba(190,210,255,.28);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);transition:opacity .35s}" +
  ".gs-sky span{color:#AFC4F0;margin-inline-start:5px;font-size:11.5px}.gs-sky-m{font:14px Amiri,serif;background:rgba(10,16,32,.4)}.gs-sky-sel{font:16px Amiri,serif;color:#FFE6A8;border-color:rgba(243,220,154,.6)}" + ".gs-label{position:absolute;left:0;top:0;pointer-events:auto;cursor:pointer;min-height:30px;padding:3px 12px 4px;border-radius:15px;white-space:nowrap;" +
  "font:600 17px Amiri,'Noto Naskh Arabic',serif;color:#fff8e6;background:none!important;border:none!important;" +
  "box-shadow:none!important;transition:opacity .35s ease;backdrop-filter:none!important;-webkit-backdrop-filter:blur(3px);text-shadow:0 1px 4px #000,0 0 10px rgba(0,0,0,.9),0 0 2px #000}" +
  ".gs-night .gs-label{min-height:0;padding:0 2px;font-size:16px;color:#f4e9cf;background:none!important;border:none!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;text-shadow:0 1px 5px #000,0 0 2px #000;text-shadow:0 1px 4px #000,0 0 10px rgba(0,0,0,.9),0 0 2px #000}.gs-night .gs-sky{background:rgba(4,7,14,.28);border-color:rgba(190,210,255,.14);color:#c8d4ee}" + ".gs-label span{font:500 12px 'IBM Plex Sans Arabic',sans-serif;color:#F3DC9A;margin-inline-start:6px}" +
  ".gs-label:hover{border-color:#F3DC9A;box-shadow:0 0 16px rgba(243,220,154,.55)}" +
  ".gs-flag{position:absolute;left:0;top:0;width:44px;height:44px;pointer-events:auto;cursor:pointer;display:flex;align-items:flex-end;justify-content:center;transition:filter .2s}" +
  ".gs-flag:hover{filter:drop-shadow(0 0 8px rgba(255,140,90,.95))}" +
  ".gs-pole{position:absolute;bottom:4px;left:20px;width:2px;height:30px;background:linear-gradient(#f3e2c0,#7a5a30);border-radius:1px}" +
  ".gs-pen{position:absolute;bottom:20px;left:22px;width:16px;height:12px;background:linear-gradient(135deg,#ff8a5c,#c4472b);clip-path:polygon(0 0,100% 30%,0 100%);animation:gsWave 2.4s ease-in-out infinite;transform-origin:left center}" +
  "@keyframes gsWave{0%,100%{transform:skewY(0deg) scaleX(1)}50%{transform:skewY(-8deg) scaleX(.86)}}" +
  "@media (prefers-reduced-motion: reduce){.gs-pen{animation:none}}" +
  ".gs-flag[data-layer=aimma] .gs-pen{background:linear-gradient(135deg,#7fe0b0,#1f8a5c)}.gs-flag[data-layer=ctx]{opacity:.7}.gs-flag[data-layer=ctx] .gs-pen{background:linear-gradient(135deg,#c9cfd8,#7d8796);width:12px;height:9px}" +
  ".gs-n{position:absolute;top:0;right:0;min-width:20px;height:20px;border-radius:10px;background:#E8A05A;color:#1a0f05;font:700 12px 'IBM Plex Sans Arabic',sans-serif;display:flex;align-items:center;justify-content:center;padding:0 4px;box-shadow:0 0 0 2px rgba(10,12,20,.8)}" +
  ".gs-list{position:absolute;left:0;top:0;width:250px;max-height:260px;overflow:auto;pointer-events:auto;background:rgba(10,14,24,.94);border:1px solid rgba(232,160,90,.7);border-radius:12px;padding:4px;animation:gsIn .25s ease}" +
  ".gs-list button{display:block;width:100%;min-height:44px;text-align:right;background:none;border:none;border-bottom:1px solid rgba(232,160,90,.2);color:#F3DC9A;font:15px Amiri,serif;padding:6px 10px;cursor:pointer}" +
  ".gs-tip{position:absolute;left:0;top:0;display:none;max-width:260px;background:rgba(250,244,230,.97);color:#2a1a08;border:1px solid #8a6420;border-radius:8px;padding:6px 9px;font:14px Amiri,serif;pointer-events:none}" +
  "@keyframes gsIn{from{opacity:0;transform:translateY(6px)}to{opacity:1}}" + ".gs-flag .gs-pole,.gs-flag .gs-pen,.gs-flag .gs-n{display:none!important}.gs-flag{align-items:center!important}.gs-rip{position:absolute;left:50%;top:50%;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;border:1px solid rgba(255,214,140,.75);box-shadow:0 0 8px rgba(255,200,110,.35),inset 0 0 6px rgba(255,200,110,.2);animation:gsRip 3.6s ease-out infinite;pointer-events:none}.gs-rip2{animation-delay:1.8s}.gs-flag[data-layer=aimma] .gs-rip{border-color:rgba(140,230,180,.75)}.gs-flag[data-layer=ctx] .gs-rip{border-color:rgba(190,200,215,.5)}.gs-glyph{position:absolute;left:50%;top:50%;width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:radial-gradient(circle,#fff6dc,#f0c070 60%,rgba(240,192,112,0) 100%);box-shadow:0 0 10px 3px rgba(255,200,110,.6);pointer-events:none}@keyframes gsRip{0%{transform:scale(.35);opacity:.9}100%{transform:scale(1.6);opacity:0}}@media (prefers-reduced-motion: reduce){.gs-rip{animation:none;opacity:.55}}";
