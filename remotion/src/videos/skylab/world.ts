// Skylab Fall (1979): first US station, parasol rescue, solar drag,
// breakup over Western Australia, Esperance $400 littering ticket,
// paid by radio listeners in 2009. update(id,f,camera) poses all (pure).
// Bridge look values unchanged. No captions/labels anywhere.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, V, lam, prop, Kit, kitClone } from "./build";
import { beam, ctex, planksHD, grassHD, cloudHD, roofHD } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage, splashFx, sparkFx } from "./cast";
import { FPS, D0, SHOTS, camAt, smooth, clamp01, FOREGROUND, ShotDef } from "./story";

const KENNEY = ["tree_oak", "tree_default", "tree_fat", "tree_cone", "tree-high-round", "plant_bushLarge",
  "plant_bush", "hedge", "flower_redA", "flower_yellowA", "flower_purpleA", "grass_large", "grass"];
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) {
    const loader = new GLTFLoader();
    kitP = Promise.all(KENNEY.map((n) => loader.loadAsync(staticFile(`bridge/kenney/${n}.glb`)).then((g) => [n, g.scene] as const).catch(() => [n, null] as const)))
      .then((list) => Object.fromEntries(list.filter((e) => e[1]).map(([n, s]) => [n, s!])) as Kit);
  }
  return kitP;
};
const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 128 - 128, 128, 128);
});
const haloTex = () => ctex("sunHalo", 256, 256, (g) => {
  const im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const u = Math.hypot(x - 127.5, y - 127.5) / 128;
    const a = (0.55 * Math.exp(-((u / 0.25) ** 2)) + 0.35 * Math.exp(-((u / 0.6) ** 2))) * (1 - Math.min(1, Math.max(0, (u - 0.8) / 0.2)));
    const i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.round(255 * Math.min(1, a));
  }
  g.putImageData(im, 0, 0);
});
const SUN_SHOT: Record<number, { az?: number; el?: number }> = {
  1: { az: 165, el: 20 }, 2: { az: 162 }, 3: { az: 162 }, 4: { az: 162 }, 5: { az: 162 },
  6: { az: 162 }, 7: { az: 162 }, 8: { az: 162 }, 9: { az: 162 }, 10: { az: 162 },
  11: { az: 165, el: 20 }, 12: { az: 165, el: 18 }, 13: { az: 165, el: 20 }, 14: { az: 162 }, 15: { az: 165, el: 18 },
};
function quadUp(x0: number, x1: number, z0: number, z1: number, u: number, v: number, dy = 0) {
  const y = D0 + dy, g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
}
const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
};
const bx = (mat: THREE.Material, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) =>
  mesh(boxGeo(V(x0, y0, z0), V(x1, y1, z1), 0), mat);
const sph = (mat: THREE.Material, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
  const m = mesh(new THREE.SphereGeometry(r, 18, 14), mat, x, y, z); m.scale.set(sx, sy, sz); return m;
};
const cyl = (mat: THREE.Material, r0: number, r1: number, h: number, x: number, y: number, z: number, seg = 16) =>
  mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat, x, y, z);
const cableBetween = (mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r = 0.045) => {
  const d = b.clone().sub(a), len = d.length();
  const m = mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
};

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private fill: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#bccbec", 25, 420);
  private sunDisc: THREE.Sprite; private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private fgs: { o: THREE.Object3D; a: number; b: number }[] = [];
  private space = new THREE.Group(); private launch = new THREE.Group();
  private town = new THREE.Group(); private control = new THREE.Group();
  private poolSet = new THREE.Group(); private museum = new THREE.Group();
  private station = new THREE.Group(); private wingL = new THREE.Group(); private wingR = new THREE.Group();
  private parasol = new THREE.Group(); private shieldPiece = new THREE.Group();
  private capsule = new THREE.Group(); private shuttle = new THREE.Group();
  private rocket = new THREE.Group(); private flame = new THREE.Group();
  private earth = new THREE.Group(); private globe = new THREE.Group();
  private ticket = new THREE.Group(); private debris: THREE.Group[] = [];
  private fireballs: THREE.Mesh[] = []; private smoke: THREE.Mesh[] = [];
  private stars: THREE.Mesh[] = []; private confetti: THREE.Mesh[] = [];
  private coins: THREE.Mesh[] = []; private arcDots: THREE.Mesh[] = [];
  private atmoGlow: THREE.Mesh | null = null; private sunBall: THREE.Mesh | null = null;
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph2 = new THREE.Sphere();

  constructor(kit: Kit) {
    const R = this.root;
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);
    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: new THREE.Color(6.0, 4.4, 2.4), fog: false, depthWrite: false }));
    this.sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color(1, 1, 1), fog: false, depthWrite: false, depthTest: true,
      transparent: true, blending: THREE.AdditiveBlending }));
    this.sunDisc.renderOrder = -0.5; this.sunHalo.renderOrder = 5;
    for (const m of [this.sunDisc, this.sunHalo]) { m.frustumCulled = false; m.layers.set(NOINK); R.add(m); }
    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#6c5c8c", 1.1);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(4096, 4096);
    this.fill = new THREE.DirectionalLight("#9fb8ff", 0.35);
    R.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);
    this.cloudMaps = { day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)), golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)) };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 620 + (i % 3) * 60;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      const w = 130 + (i % 4) * 30;
      m.position.set(Math.cos(a) * d, 120 + (i % 4) * 38, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK); this.clouds.push(m); R.add(m);
    }
    const M = (key: string, color: string) => lam(key, () => ({ color }));
    const cream = M("cream", "#f2e3c2"), white = M("white", "#f7f2e4"), stone = M("stoneGrey", "#b8ab94");
    const steelD = M("steelDark", "#3d444c"), black = M("nearBlack", "#23262e");
    const steel = twoTone(new THREE.MeshPhongMaterial({ color: "#9aa4ae", specular: "#ffffff", shininess: 55 }), 0.15);
    const goldFoil = twoTone(new THREE.MeshPhongMaterial({ color: "#c08a3e", specular: "#ffe2a8", shininess: 70 }), 0.12);
    const wood = lam("woodBeam", () => ({ map: beam() }));
    const planks = lam("planksHD", () => ({ map: planksHD() }));
    const glassSolid = M("glassSolid", "#7fb6c9");
    const red = M("signalRed", "#c0353a"), yellow = M("ochre", "#e8b93a"), orange = M("orange", "#e8762a");
    const navy = M("navy", "#2c4a7c"), teal = M("seaTeal", "#2f7fa3");
    const solarBlue = M("solarBlue", "#24457c"), solarCell = M("solarCell", "#3a6ab5");
    const redDirt = M("redDirt", "#a9714f"), sandM = M("sand", "#cbb59a");

    // ---------- Skylab station hero (workshop along +x) ----------
    {
      const S = this.station;
      const body = cyl(goldFoil, 1.55, 1.55, 7.6, 0, 0, 0, 28); body.rotation.z = Math.PI / 2; S.add(body);
      for (const bxPos of [-3.2, -1.1, 1.1, 3.2]) {
        const band = mesh(new THREE.TorusGeometry(1.57, 0.09, 8, 30), steelD, bxPos, 0, 0);
        band.rotation.y = Math.PI / 2; S.add(band);
      }
      // airlock + docking adapter + Apollo capsule nose (+x)
      const air = cyl(white, 1.05, 1.25, 1.7, 4.6, 0, 0, 22); air.rotation.z = Math.PI / 2; S.add(air);
      const dock = cyl(steel, 0.78, 1.0, 1.3, 6.05, 0, 0, 20); dock.rotation.z = Math.PI / 2; S.add(dock);
      S.add(sph(glassSolid, 0.34, 4.6, 0.75, 0.85));
      // Apollo Telescope Mount: windmill solar wings above the dock
      const atm = new THREE.Group(); atm.position.set(5.3, 1.7, 0);
      atm.add(cyl(steelD, 0.16, 0.2, 1.7, 0, -0.5, 0, 10));
      atm.add(sph(steel, 0.55, 0, 0.45, 0));
      for (let i = 0; i < 4; i++) {
        const holder = new THREE.Group(); holder.rotation.z = (i / 4) * Math.PI * 2 + 0.4;
        holder.add(bx(solarBlue, -0.14, 0.6, -0.05, 0.14, 2.9, 0.05));
        for (let c = 0; c < 4; c++) holder.add(bx(solarCell, -0.55, 0.95 + c * 0.52, -0.07, 0.55, 1.38 + c * 0.52, 0.07));
        atm.add(holder);
      }
      S.add(atm);
      // main solar wings (one tears away in shot 4)
      const makeWing = (G: THREE.Group, dir: number) => {
        const boom = cyl(steelD, 0.13, 0.16, 2.4, dir * 1.1, 0, 0, 10); boom.rotation.z = Math.PI / 2; G.add(boom);
        G.add(bx(solarBlue, dir > 0 ? 2.1 : -5.3, -1.25, -0.07, dir > 0 ? 5.3 : -2.1, 1.25, 0.07));
        for (let c = 0; c < 5; c++) for (let r2 = 0; r2 < 3; r2++)
          G.add(bx(solarCell, dir * (2.35 + c * 0.6) - 0.24, -1.05 + r2 * 0.78, -0.1, dir * (2.35 + c * 0.6) + 0.24, -0.38 + r2 * 0.78, 0.1));
        G.traverse((o) => { o.frustumCulled = false; });
      };
      this.wingL.position.set(-1.6, 0.5, 0); makeWing(this.wingL, -1); S.add(this.wingL);
      this.wingR.position.set(1.6, 0.5, 0); makeWing(this.wingR, 1); S.add(this.wingR);
      // waste tank tail (-x) + thruster bumps
      const tail = cyl(steel, 1.15, 1.45, 1.6, -4.55, 0, 0, 22); tail.rotation.z = Math.PI / 2; S.add(tail);
      S.add(sph(red, 0.3, -5.45, 0.7, 0.6)); S.add(sph(red, 0.3, -5.45, -0.7, -0.6));
      // windows row
      for (let i = 0; i < 5; i++) S.add(sph(glassSolid, 0.24, -2.6 + i * 1.3, 0.62, 1.42, 1, 1, 0.4));
      S.traverse((o) => { o.frustumCulled = false; });
      R.add(S);
      // torn shield piece (shot 4)
      const SH = this.shieldPiece;
      SH.add(bx(M("shieldGrey", "#8a8f9a"), -1.8, -0.08, -1.1, 1.8, 0.08, 1.1));
      SH.add(bx(orange, -1.8, 0.08, -1.1, -0.6, 0.2, 1.1));
      SH.traverse((o) => { o.frustumCulled = false; }); R.add(SH);
      // parasol sunshade (opens shot 4, stays after)
      const PA = this.parasol;
      const canopy = mesh(new THREE.ConeGeometry(2.6, 1.15, 18, 1, true),
        twoTone(new THREE.MeshPhongMaterial({ color: "#e8762a", specular: "#ffffff", shininess: 40, side: THREE.DoubleSide }), 0.12), 0, 0, 0);
      PA.add(canopy);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        PA.add(cableBetween(steelD, new THREE.Vector3(0, 0.55, 0), new THREE.Vector3(Math.cos(a) * 2.55, -0.55, Math.sin(a) * 2.55), 0.045));
      }
      PA.add(cyl(steelD, 0.09, 0.11, 2.6, 0, -1.5, 0, 10));
      PA.traverse((o) => { o.frustumCulled = false; }); R.add(PA);
      // Apollo capsule (crew taxi)
      const CP = this.capsule;
      CP.add(mesh(new THREE.ConeGeometry(1.05, 1.5, 20), steel, 0, 0.4, 0));
      CP.add(cyl(goldFoil, 0.85, 1.0, 1.5, 0, -1.05, 0, 18));
      CP.add(sph(glassSolid, 0.3, 0, 0.75, 0.82, 1, 1, 0.5));
      CP.traverse((o) => { o.frustumCulled = false; }); R.add(CP);
      // Space Shuttle silhouette (the rescue that never came)
      const SHU = this.shuttle;
      const fus = cyl(white, 0.85, 1.0, 6.4, 0, 0, 0, 18); fus.rotation.z = Math.PI / 2; SHU.add(fus);
      SHU.add(sph(black, 0.72, 3.35, -0.15, 0, 1.25, 0.9, 0.9));
      SHU.add(bx(glassSolid, 2.55, 0.45, -0.55, 3.15, 0.85, 0.55));
      for (const sz of [-1, 1]) {
        const wing = bx(white, -2.9, -0.55, sz > 0 ? 0.6 : -3.4, -0.4, -0.38, sz > 0 ? 3.4 : -0.6);
        wing.rotation.x = sz * 0.1; SHU.add(wing);
      }
      SHU.add(bx(red, -3.3, 0.3, -0.12, -2.2, 2.2, 0.12)); // tail fin
      const tank = cyl(orange, 0.95, 0.95, 5.6, -0.2, -1.65, 0, 18); tank.rotation.z = Math.PI / 2; SHU.add(tank);
      SHU.traverse((o) => { o.frustumCulled = false; }); R.add(SHU);
    }

    // ---------- Earth (space shots) + stars + atmosphere glow ----------
    {
      const E = this.earth;
      const ocean = sph(M("earthBlue", "#2c6aa8"), 46, 0, 0, 0); ocean.castShadow = false; E.add(ocean);
      const landCols = ["#5d7a3a", "#8a9668", "#c9a86a", "#7d8c5a"];
      for (let i = 0; i < 16; i++) {
        const a = i * 2.399, y = -0.15 + ((i * 37) % 100) / 88;
        const rr = Math.sqrt(Math.max(0.05, 1 - y * y)) * 47.6;
        const blob2 = sph(M("land" + (i % 4), landCols[i % 4]), 5 + ((i * 53) % 7), Math.cos(a) * rr, y * 46, Math.sin(a) * rr, 1.35, 0.5, 1);
        blob2.castShadow = false; E.add(blob2);
      }
      for (let i = 0; i < 12; i++) { // cloud swirls
        const a = i * 1.7 + 0.6, y = -0.1 + ((i * 61) % 90) / 95;
        const rr = Math.sqrt(Math.max(0.05, 1 - y * y)) * 48.2;
        const cl = sph(white, 3.4 + ((i * 41) % 4), Math.cos(a) * rr, y * 46, Math.sin(a) * rr, 1.9, 0.32, 0.8);
        cl.castShadow = false; E.add(cl);
      }
      const glow = sph(new THREE.MeshBasicMaterial({ color: "#7fb6e8", transparent: true, opacity: 0.16, depthWrite: false }), 48.5, 0, 0, 0);
      glow.castShadow = false; glow.layers.set(NOINK); E.add(glow); this.atmoGlow = glow;
      E.traverse((o) => { o.frustumCulled = false; });
      this.space.add(E);
      for (let i = 0; i < 90; i++) {
        const st2 = sph(new THREE.MeshBasicMaterial({ color: "#ffffff" }), 0.14 + ((i * 37) % 10) / 45,
          -70 + ((i * 97) % 1400) / 10, -14 + ((i * 61) % 700) / 10, -46 - ((i * 43) % 30));
        st2.castShadow = false; st2.layers.set(NOINK); this.stars.push(st2); this.space.add(st2);
      }
      const sunB = sph(new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.4, 1.2) }), 4.2, 26, 17, -52);
      sunB.castShadow = false; sunB.layers.set(NOINK); this.sunBall = sunB; this.space.add(sunB);
      // trajectory arc dots (shot 9)
      for (let i = 0; i < 22; i++) {
        const d = sph(new THREE.MeshBasicMaterial({ color: "#e8b93a" }), 0.3, 0, 0, 0);
        d.castShadow = false; d.layers.set(NOINK); this.arcDots.push(d); R.add(d);
      }
      R.add(this.space);
    }

    // ---------- Saturn V launch pad ----------
    {
      const G = this.launch;
      const ground = mesh(new THREE.PlaneGeometry(320, 170), M("padGrass", "#7d8c5a"), 0, -0.06, -40);
      ground.rotation.x = -Math.PI / 2; ground.castShadow = false; G.add(ground);
      const sea2 = mesh(new THREE.PlaneGeometry(320, 70), teal, 0, -0.35, -95);
      sea2.rotation.x = -Math.PI / 2; sea2.castShadow = false; G.add(sea2);
      G.add(bx(stone, -9, 0, -7, 9, 0.7, 7)); // pad apron
      G.add(bx(steelD, -3.4, 0.7, -3.4, 3.4, 1.7, 3.4)); // launch mount
      // service tower with arms
      const tower = new THREE.Group(); tower.position.set(-7.3, 0, -1.5);
      for (const [tx, tz] of [[-1.1, -1.1], [1.1, -1.1], [-1.1, 1.1], [1.1, 1.1]] as const)
        tower.add(cyl(red, 0.16, 0.2, 21, tx, 10.5, tz, 8));
      for (let lvl = 0; lvl < 7; lvl++) {
        tower.add(bx(steelD, -1.35, 1.2 + lvl * 3, -1.35, 1.35, 1.55 + lvl * 3, 1.35));
        tower.add(bx(red, 1.1, 2.2 + lvl * 3, -0.22, 3.9, 2.55 + lvl * 3, 0.22));
      }
      tower.add(cyl(steelD, 0.07, 0.09, 5, 0, 23.5, 0, 8));
      G.add(tower);
      // Saturn V rocket (hero, animated rising)
      const RK = this.rocket;
      const stage1 = cyl(white, 1.85, 1.95, 8.6, 0, 4.3, 0, 24); RK.add(stage1);
      RK.add(cyl(black, 2.02, 2.05, 1.5, 0, 1.4, 0, 24));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        RK.add(bx(black, Math.cos(a) * 2.05 - 0.55, 0.1, Math.sin(a) * 2.05 - 0.14, Math.cos(a) * 2.05 + 0.55, 2.4, Math.sin(a) * 2.05 + 0.14));
        const noz = mesh(new THREE.ConeGeometry(0.52, 1.15, 14), steelD, Math.cos(a) * 1.15, -0.55, Math.sin(a) * 1.15);
        noz.rotation.x = Math.PI; RK.add(noz);
      }
      RK.add(cyl(white, 1.55, 1.85, 5.4, 0, 11.3, 0, 24));
      RK.add(cyl(black, 1.72, 1.75, 0.85, 0, 9.3, 0, 24));
      RK.add(cyl(red, 1.14, 1.2, 0.7, 0, 17.6, 0, 22));
      RK.add(cyl(white, 1.05, 1.5, 4.6, 0, 16.3, 0, 22)); // S-IVB / Skylab fairing
      RK.add(cyl(goldFoil, 1.08, 1.12, 1.1, 0, 15.2, 0, 22));
      RK.add(mesh(new THREE.ConeGeometry(0.92, 2.3, 20), white, 0, 19.7, 0));
      RK.add(cyl(red, 0.14, 0.2, 2.6, 0, 21.9, 0, 10)); // escape tower
      const FL = this.flame;
      const fl1 = mesh(new THREE.ConeGeometry(1.9, 6.5, 18), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.95, 0.3) }), 0, -3.6, 0);
      fl1.rotation.x = Math.PI; fl1.castShadow = false; fl1.layers.set(NOINK); FL.add(fl1);
      const fl2 = mesh(new THREE.ConeGeometry(1.1, 4.6, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.9, 0.85) }), 0, -2.7, 0);
      fl2.rotation.x = Math.PI; fl2.castShadow = false; fl2.layers.set(NOINK); FL.add(fl2);
      RK.add(FL);
      RK.traverse((o) => { o.frustumCulled = false; });
      G.add(RK);
      for (let i = 0; i < 26; i++) { // launch smoke puffs
        const sm = sph(M("smoke" + (i % 3), ["#d8d2c2", "#c9c2b0", "#e2dccb"][i % 3]), 1.6 + ((i * 53) % 22) / 9, 0, 0, 0, 1.35, 0.72, 1);
        sm.castShadow = false; this.smoke.push(sm); G.add(sm);
      }
      const b = new Batch();
      for (let i = 0; i < 14; i++) {
        const x = -34 + i * 5.4; if (Math.abs(x) < 11) continue;
        prop(b, kit, i % 3 ? "tree_oak" : "tree_cone", x, 0, -16 - (i % 3) * 4, 6 + (i % 4));
      }
      b.build(G, false);
      R.add(G);
    }

    // ---------- Esperance / outback town ----------
    {
      const G = this.town;
      const dirt = mesh(new THREE.PlaneGeometry(340, 190), redDirt, 0, -0.08, -45);
      dirt.rotation.x = -Math.PI / 2; dirt.castShadow = false; G.add(dirt);
      const sandP = mesh(new THREE.PlaneGeometry(120, 46), sandM, 0, -0.03, -8);
      sandP.rotation.x = -Math.PI / 2; sandP.castShadow = false; G.add(sandP);
      G.add(bx(M("road", "#6a707c"), -40, 0.0, 4.6, 40, 0.14, 9.6)); // main street
      for (let i = 0; i < 9; i++) G.add(bx(yellow, -34 + i * 8.5, 0.15, 6.95, -31.5 + i * 8.5, 0.22, 7.25));
      const cols = ["#e8d9b8", "#d9b48f", "#c9d4dc", "#e3c2a8", "#f2e3c2", "#d8cfae"];
      for (let i = 0; i < 7; i++) {
        const x = -27 + i * 9, h = 4.6 + ((i * 41) % 3) * 0.9;
        const hg = new THREE.Group(); hg.position.set(x, 0, -13 - (i % 2) * 3.5);
        hg.add(bx(M("townHouse" + (i % 6), cols[i % 6]), -3.3, 0, -2.7, 3.3, h, 2.7));
        const rf = mesh(new THREE.ConeGeometry(4.7, 2.4, 4), lam("townRoof" + (i % 2), () => ({ map: roofHD(i % 2 ? "#8f97a8" : "#a34a3a", i % 2 === 1) })), 0, h + 1.2, 0);
        rf.rotation.y = Math.PI / 4; rf.scale.set(1.12, 1, 0.85); hg.add(rf);
        hg.add(bx(wood, -3.7, 2.7, 2.7, 3.7, 3.0, 4.3)); // verandah
        for (const px of [-3.4, 3.4]) hg.add(cyl(wood, 0.14, 0.16, 2.7, px, 1.35, 4.1, 8));
        for (const wx of [-1.7, 1.7]) hg.add(bx(glassSolid, wx - 0.62, h * 0.4, 2.7, wx + 0.62, h * 0.4 + 1.5, 2.84));
        hg.add(bx(M("doorCol" + (i % 3), ["#2c4a7c", "#c0353a", "#3e7d4a"][i % 3]), -0.65, 0, 2.7, 0.65, 2.55, 2.86));
        G.add(hg);
      }
      // red hills far behind + scrub + gum trees
      for (let i = 0; i < 5; i++) {
        const hill = sph(M("redHill" + (i % 3), ["#a34a3a", "#b5653f", "#8c4a3a"][i % 3]), 17, -52 + i * 26, -5.5, -52 - (i % 2) * 9, 1.35, 0.42, 0.7);
        hill.castShadow = false; G.add(hill);
      }
      const b = new Batch();
      for (let i = 0; i < 16; i++) {
        const x = -38 + i * 5.1; if (Math.abs(x) < 11.5) continue;
        prop(b, kit, i % 3 ? "tree_oak" : "tree_fat", x, 0, i % 2 ? -7.5 : 11.5, 5.5 + (i % 4));
      }
      for (let i = 0; i < 22; i++) { const bx2 = -34 + ((i * 67) % 680) / 10; if (Math.abs(bx2) < 7.5) continue;
        prop(b, kit, i % 2 ? "plant_bush" : "grass_large", bx2, 0, -6.5 + ((i * 43) % 95) / 10, 1.1 + (i % 3) * 0.4); }
      b.build(G, false);
      // ute (pickup) parked on the street
      const ute = new THREE.Group(); ute.position.set(-9.5, 0, 6.4); ute.rotation.y = 0.06;
      ute.add(bx(M("uteBody", "#3e7d8c"), -3.1, 0.75, -1.05, 3.1, 1.55, 1.05));
      ute.add(bx(M("uteCab", "#35707e"), 0.5, 1.55, -0.98, 2.5, 2.6, 0.98));
      ute.add(bx(glassSolid, 0.75, 1.95, -1.0, 2.3, 2.5, 1.0));
      ute.add(bx(wood, -3.0, 1.55, -0.95, 0.35, 1.78, 0.95));
      for (const [wx, wz] of [[-2.1, 1.05], [2.1, 1.05], [-2.1, -1.05], [2.1, -1.05]] as const) {
        const wh = cyl(black, 0.62, 0.62, 0.4, wx, 0.62, wz, 16); wh.rotation.x = Math.PI / 2; ute.add(wh);
        const hub = cyl(steel, 0.28, 0.28, 0.44, wx, 0.62, wz, 12); hub.rotation.x = Math.PI / 2; ute.add(hub);
      }
      G.add(ute);
      // water tank on stilts (outback icon)
      const wt = new THREE.Group(); wt.position.set(14.5, 0, -8);
      for (const [lx, lz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]] as const)
        wt.add(cyl(steelD, 0.13, 0.16, 6.4, lx, 3.2, lz, 8));
      wt.add(cyl(steel, 2.5, 2.5, 3.1, 0, 8.0, 0, 22));
      wt.add(mesh(new THREE.ConeGeometry(2.85, 1.5, 22), red, 0, 10.3, 0));
      G.add(wt);
      R.add(G);
    }

    // ---------- debris chunks + fireballs (shared) ----------
    for (let i = 0; i < 14; i++) {
      const D = new THREE.Group();
      const scorched = M("scorch" + (i % 3), ["#5a4a3a", "#6e5a42", "#4a3f36"][i % 3]);
      if (i % 3 === 0) { // tank-like chunk
        const tk = cyl(scorched, 0.85, 0.95, 2.3, 0, 0.9, 0, 16); tk.rotation.z = 1.25; D.add(tk);
        D.add(sph(goldFoil, 0.7, 1.0, 0.55, 0.3, 1.2, 0.7, 1));
      } else if (i % 3 === 1) { // twisted panel
        const p1 = bx(scorched, -1.5, 0, -0.9, 1.5, 0.22, 0.9); p1.rotation.z = 0.34; D.add(p1);
        const p2 = bx(steel, -1.1, 0.3, -0.7, 1.1, 0.5, 0.7); p2.rotation.set(0.2, 0.5, -0.3); D.add(p2);
      } else { // ring / frame chunk
        const ring = mesh(new THREE.TorusGeometry(1.05, 0.3, 10, 22), scorched, 0, 0.95, 0);
        ring.rotation.set(0.5, 0.4, 0.2); D.add(ring);
        D.add(bx(goldFoil, -0.9, 0, -0.5, 0.9, 0.35, 0.5));
      }
      D.traverse((o) => { o.frustumCulled = false; });
      this.debris.push(D); R.add(D);
    }
    for (let i = 0; i < 16; i++) {
      const fb = sph(new THREE.MeshBasicMaterial({ color: "#e85a17", transparent: true, opacity: 0.95 }),
        0.55 + ((i * 41) % 10) / 16, 0, 0, 0, 2.6, 0.85, 0.85);
      fb.castShadow = false; fb.layers.set(NOINK); this.fireballs.push(fb); R.add(fb);
    }

    // ---------- giant ticket (blank paper, red stripe, no text) ----------
    {
      const TK = this.ticket;
      TK.add(bx(white, -1.15, -1.55, -0.07, 1.15, 1.55, 0.07));
      TK.add(bx(red, -1.15, 0.95, 0.07, 1.15, 1.55, 0.13));
      for (let i = 0; i < 4; i++) TK.add(bx(M("ticketLine", "#8a9bab"), -0.85, 0.45 - i * 0.42, 0.07, 0.55 - (i % 2) * 0.4, 0.62 - i * 0.42, 0.12));
      const stamp = mesh(new THREE.TorusGeometry(0.52, 0.13, 10, 24), M("stampGreen", "#3e7d4a"), 0.42, -1.0, 0.14);
      TK.add(stamp);
      TK.traverse((o) => { o.frustumCulled = false; });
      R.add(TK);
      for (let i = 0; i < 18; i++) { // coins for the radio payoff
        const cn = cyl(goldFoil, 0.3, 0.3, 0.09, 0, 0, 0, 16);
        cn.castShadow = false; this.coins.push(cn); R.add(cn);
      }
    }

    // ---------- mission control / radio studio ----------
    {
      const G = this.control;
      G.add(bx(M("ctrlFloor", "#5a6474"), -17, -0.35, -8, 17, 0, 11));
      G.add(bx(M("ctrlWall", "#7d8c9a"), -17, 0, -8.2, 17, 11, -7.6));
      // big blank tracking screens with glowing orbit arcs (no labels)
      for (let i = 0; i < 3; i++) {
        const sx = -9.5 + i * 9.5;
        G.add(bx(black, sx - 4.1, 4.6, -7.62, sx + 4.1, 9.6, -7.5));
        G.add(bx(M("screen" + i, ["#1d3a5c", "#24457c", "#1d4a5c"][i]), sx - 3.8, 4.9, -7.5, sx + 3.8, 9.3, -7.42));
        const arc = mesh(new THREE.TorusGeometry(2.5 - i * 0.35, 0.09, 8, 30, Math.PI * 1.25),
          new THREE.MeshBasicMaterial({ color: "#7fd4e8" }), sx, 6.4, -7.36);
        arc.rotation.z = 0.5 + i * 0.4; arc.castShadow = false; arc.layers.set(NOINK); G.add(arc);
        G.add(sph(M("screenEarth", "#2c6aa8"), 1.05, sx, 6.4, -7.38, 1, 1, 0.35));
        G.add(sph(M("screenLand", "#5d7a3a"), 0.5, sx - 0.3, 6.65, -7.3, 1.3, 0.8, 0.3));
        const dot = sph(new THREE.MeshBasicMaterial({ color: "#e8b93a" }), 0.2, sx + 2.1, 8.15 - i * 0.3, -7.34);
        dot.castShadow = false; dot.layers.set(NOINK); G.add(dot);
      }
      // console rows with glowing buttons
      for (const rz of [-3.6, -0.4]) for (let i = 0; i < 4; i++) {
        const cx = -10.5 + i * 7;
        if (Math.abs(cx) < 3 && rz > -2) continue;
        const con = new THREE.Group(); con.position.set(cx, 0, rz);
        con.add(bx(M("console", "#8c9bab"), -2.7, 0, -1.0, 2.7, 1.35, 1.0));
        const top = bx(M("consoleTop", "#5f7086"), -2.7, 1.35, -1.0, 2.7, 1.95, 0.25); top.rotation.x = -0.32; con.add(top);
        for (let bi = 0; bi < 8; bi++) {
          const btn = sph(new THREE.MeshBasicMaterial({ color: ["#e8762a", "#7fd4e8", "#e8b93a", "#7de8a8"][bi % 4] }),
            0.13, -2.1 + bi * 0.6, 1.78, 0.62);
          btn.castShadow = false; btn.layers.set(NOINK); con.add(btn);
        }
        G.add(con);
      }
      // globe on a stand (shot 9 aiming)
      const GL = this.globe; GL.position.set(0, 3.1, -3.4);
      GL.add(sph(M("globeBlue", "#2c6aa8"), 2.35, 0, 0, 0));
      const aus = sph(M("globeAus", "#c9a86a"), 0.85, 1.25, -0.95, 1.85, 1.25, 0.85, 0.55); GL.add(aus);
      GL.add(sph(M("globeLand2", "#5d7a3a"), 0.95, -1.7, 0.9, 1.35, 1.2, 0.9, 0.55));
      GL.add(sph(M("globeLand3", "#8a9668"), 0.7, 0.4, 1.75, 1.45, 1.3, 0.7, 0.5));
      const ring = mesh(new THREE.TorusGeometry(2.62, 0.09, 8, 36), goldFoil, 0, 0, 0);
      ring.rotation.x = Math.PI / 2.6; GL.add(ring);
      GL.add(cyl(wood, 0.16, 0.22, 2.6, 0, -3.4, 0, 10));
      GL.add(cyl(wood, 1.15, 1.35, 0.35, 0, -4.75, 0, 18));
      GL.traverse((o) => { o.frustumCulled = false; });
      G.add(GL);
      // radio desk + microphone (shot 14)
      const rd = new THREE.Group(); rd.position.set(-2.4, 0, 0.4); rd.name = "radioDesk";
      rd.add(bx(planks, -2.9, 1.25, -1.1, 2.9, 1.55, 1.1));
      for (const lx of [-2.6, 2.6]) rd.add(bx(wood, lx - 0.18, 0, -0.9, lx + 0.18, 1.3, 0.9));
      rd.add(cyl(steelD, 0.07, 0.09, 1.7, 0.9, 2.35, 0.3, 8));
      rd.add(sph(black, 0.42, 0.9, 3.35, 0.3, 1, 1.3, 1));
      rd.add(mesh(new THREE.TorusGeometry(0.55, 0.07, 8, 22), red, 0.9, 3.35, 0.3));
      const rec = sph(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.5, 0.5) }), 0.2, -1.9, 2.1, 0.9);
      rec.castShadow = false; rec.layers.set(NOINK); rd.add(rec);
      G.add(rd);
      R.add(G);
    }

    // ---------- pool analogy set ----------
    {
      const G = this.poolSet;
      const lawn = mesh(new THREE.PlaneGeometry(160, 100), M("lawn", "#6e9a52"), 0, -0.06, -22);
      lawn.rotation.x = -Math.PI / 2; lawn.castShadow = false; G.add(lawn);
      const poolWall = cyl(white, 5.6, 5.9, 1.5, 0, 0.75, -1.2, 30); G.add(poolWall);
      const water = cyl(teal, 5.25, 5.25, 0.24, 0, 1.42, -1.2, 30); water.castShadow = false; G.add(water);
      const rim = mesh(new THREE.TorusGeometry(5.6, 0.22, 10, 40), red, 0, 1.52, -1.2);
      rim.rotation.x = Math.PI / 2; G.add(rim);
      // toy boat trailing ripples (the drag analogy)
      const boat = new THREE.Group(); boat.position.set(-0.6, 1.55, -1.0); boat.name = "toyBoat";
      boat.add(bx(orange, -1.25, 0, -0.5, 1.25, 0.55, 0.5));
      boat.add(cyl(wood, 0.07, 0.09, 2.0, 0, 1.4, 0, 8));
      const sail = mesh(new THREE.ConeGeometry(0.95, 1.9, 3), white, 0.45, 1.55, 0);
      sail.scale.z = 0.16; boat.add(sail);
      G.add(boat);
      for (let i = 0; i < 4; i++) {
        const rip = mesh(new THREE.TorusGeometry(0.9 + i * 0.75, 0.07, 8, 30),
          new THREE.MeshBasicMaterial({ color: "#bfe3f2", transparent: true, opacity: 0.75 - i * 0.15 }), -1.9 - i * 0.55, 1.58, -1.0);
        rip.rotation.x = Math.PI / 2; rip.castShadow = false; rip.layers.set(NOINK); rip.name = "ripple" + i; G.add(rip);
      }
      // house behind + fence + trees
      const hg = new THREE.Group(); hg.position.set(9.5, 0, -15);
      hg.add(bx(cream, -4.2, 0, -3.2, 4.2, 5.6, 3.2));
      const rf = mesh(new THREE.ConeGeometry(6.0, 3.0, 4), lam("poolRoof", () => ({ map: roofHD("#a34a3a") })), 0, 7.1, 0);
      rf.rotation.y = Math.PI / 4; rf.scale.set(1.1, 1, 0.85); hg.add(rf);
      for (const wx of [-2.2, 2.2]) hg.add(bx(glassSolid, wx - 0.8, 2.6, 3.2, wx + 0.8, 4.4, 3.36));
      G.add(hg);
      for (let i = 0; i < 12; i++) G.add(bx(wood, -16 + i * 2.9, 0, -11.5, -15.55 + i * 2.9, 2.3, -11.2));
      G.add(bx(wood, -16.5, 1.55, -11.45, 16.5, 1.85, -11.25));
      const b = new Batch();
      for (let i = 0; i < 10; i++) prop(b, kit, i % 3 ? "tree_oak" : "tree_fat", -20 + i * 4.6, 0, -14 - (i % 2) * 3, 6.5 + (i % 4));
      b.build(G, false);
      R.add(G);
    }

    // ---------- museum finale ----------
    {
      const G = this.museum, b = new Batch();
      b.add(quadUp(-60, 60, -50, 30, 40, 26, -0.05), lam("musGrass", () => ({ map: grassHD() })));
      b.add(quadUp(-18, 18, -14, 9, 14, 9, 0.0), stone);
      for (let i = 0; i < 12; i++) {
        const x = -29 + i * 5.3, z = i % 2 ? 9.5 : -15 - (i % 3) * 3;
        if (Math.abs(x) < 14 && z > 0) continue;
        prop(b, kit, i % 3 ? "tree_oak" : "tree_fat", x, 0, z, 6.5 + (i % 4));
      }
      b.build(G, false);
      G.add(bx(stone, -4.4, 0, -3.6, 4.4, 0.95, 1.8)); // pedestal for the debris tank
      G.add(bx(cream, -4.75, 0.95, -3.9, 4.75, 1.22, 2.1));
      G.add(bx(goldFoil, -1.7, 0.28, 1.82, 1.7, 0.78, 1.98)); // blank plaque
      const cols = ["#e8d9b8", "#d9b48f", "#c9d4dc", "#e3c2a8"];
      for (let i = 0; i < 6; i++) {
        const x = -23 + i * 9.2, h = 5.5 + ((i * 41) % 3);
        const hg = new THREE.Group(); hg.position.set(x, 0, -19);
        hg.add(bx(M("musHouse" + (i % 4), cols[i % 4]), -3.2, 0, -2.7, 3.2, h, 2.7));
        const rf = mesh(new THREE.ConeGeometry(4.6, 2.6, 4), lam("musRoof" + (i % 2), () => ({ map: roofHD(i % 2 ? "#8f97a8" : "#a34a3a", i % 2 === 1) })), 0, h + 1.3, 0);
        rf.rotation.y = Math.PI / 4; rf.scale.set(1.12, 1, 0.85); hg.add(rf);
        for (const wx of [-1.7, 1.7]) hg.add(bx(glassSolid, wx - 0.58, h * 0.42, 2.7, wx + 0.58, h * 0.42 + 1.5, 2.84));
        G.add(hg);
      }
      const buntCols = ["#c0353a", "#f7f2e4", "#2c4a7c", "#e8b93a"];
      for (const bz of [-7.5, 3.5]) for (let i = 0; i < 22; i++) {
        const bxPos = -15.5 + i * 1.48, sag = Math.sin((i / 21) * Math.PI) * -0.85;
        const tri = mesh(new THREE.ConeGeometry(0.21, 0.48, 3), M("bunt" + (i % 4), buntCols[i % 4]), bxPos, 8.6 + sag, bz);
        tri.rotation.x = Math.PI; tri.scale.z = 0.18; G.add(tri);
      }
      for (const px of [-16, 16]) for (const pz of [-7.5, 3.5]) G.add(cyl(steelD, 0.09, 0.11, 8.7, px, 4.35, pz));
      for (let i = 0; i < 30; i++) {
        const cf = mesh(new THREE.PlaneGeometry(0.36, 0.24),
          new THREE.MeshBasicMaterial({ color: buntCols[i % 4], side: THREE.DoubleSide }));
        cf.castShadow = false; cf.visible = false; cf.layers.set(NOINK);
        this.confetti.push(cf); G.add(cf);
      }
      R.add(G);
    }
    for (const fg of FOREGROUND) {
      const o = kitClone(kit, fg.kit, fg.s ?? 1);
      if (!o) continue;
      o.position.set(...fg.pos); o.rotation.y = fg.yaw ?? 0; o.visible = false;
      this.fgs.push({ o, a: fg.a, b: fg.b }); R.add(o);
    }
  }

  private shotSun(id: number, s: ShotDef, L: LightPreset) {
    let v = this.sunCache.get(id);
    if (v) return v;
    let fx = 0, fz = 0;
    for (let f = s.a; f < s.b; f += 3) {
      const c = camAt(id, f), x = c.look[0] - c.pos[0], z = c.look[2] - c.pos[2], n = Math.hypot(x, z) || 1;
      fx += x / n; fz += z / n;
    }
    const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
    const az = THREE.MathUtils.degToRad(SUN_SHOT[id]?.az ?? L.az), el = THREE.MathUtils.degToRad(SUN_SHOT[id]?.el ?? L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az), hz = fz * Math.cos(az) + fx * Math.sin(az);
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(id, v);
    return v;
  }
  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1], tau = s.tau(t), L = LIGHTS[s.light];
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 95);
    if (s.light === "golden") Rr = Math.max(Rr, 30);
    this.sun.position.copy(focus).addScaledVector(sunDir, 220); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 480; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);
    this.fill.intensity = 0;
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term; TONE.uBounce.value.set(...LOOK[s.light].bounce); TONE.uSat.value = LOOK[s.light].sat;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = this.fog; scene.background = null;
    const showSun = s.light === "golden";
    this.sunDisc.visible = this.sunHalo.visible = showSun;
    if (showSun) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900);
      this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7)));
      this.sunHalo.position.copy(this.sunDisc.position); this.sunHalo.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(24)));
      (this.sunHalo.material as THREE.SpriteMaterial).color.set(L.sunDisc).multiplyScalar(1.3);
    }
    const inSpace = id === 3 || id === 4 || id === 5 || id === 6 || id === 9;
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i], mat = m.material as THREE.MeshBasicMaterial;
      m.lookAt(cam.position.x, m.position.y, cam.position.z);
      mat.map = this.cloudMaps[s.light][i % 4];
      m.visible = !inSpace && id !== 8 && id !== 14;
    }
    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;

    // ---- sets per shot ----
    this.space.visible = inSpace;
    this.launch.visible = id === 2;
    this.town.visible = id === 1 || id === 10 || id === 11 || id === 12 || id === 13;
    this.control.visible = id === 8 || id === 9 || id === 14;
    this.poolSet.visible = id === 7;
    this.museum.visible = id === 15;
    this.globe.visible = id === 9; this.globe.scale.setScalar(0.78);
    const rd2 = this.control.getObjectByName("radioDesk"); if (rd2) rd2.visible = id === 14;
    this.station.visible = id === 1 || id === 3 || id === 4 || id === 5 || id === 6 || id === 9 || id === 10 || id === 15;
    this.capsule.visible = id === 3 || id === 5;
    this.shuttle.visible = id === 5 || id === 6;
    this.shieldPiece.visible = id === 4;
    this.parasol.visible = id === 4 || id === 5 || id === 6 || id === 9 || id === 10;
    this.ticket.visible = id === 1 || id === 13 || id === 14 || id === 15;
    this.earth.position.set(6, -52, -58);
    this.earth.rotation.y = 0.85 + t * 0.008;
    if (this.atmoGlow) (this.atmoGlow.material as THREE.MeshBasicMaterial).opacity = id === 6 ? 0.16 + smooth((tau - 25.53) / 1.2) * 0.3 : 0.16;
    if (this.sunBall) this.sunBall.visible = id === 6;
    this.stars.forEach((st2) => { st2.visible = inSpace; });

    // ---- hero posing per shot (anchors from words.json) ----
    const bob = Math.sin(t * 1.3) * 0.14;
    // default station state; shots override
    this.station.rotation.set(0, -0.32, 0.06);
    this.station.scale.setScalar(1);
    this.wingR.position.set(1.6, 0.5, 0); this.wingR.rotation.set(0, 0, -0.62);
    this.wingL.rotation.set(0, 0, 0.62);
    if (id === 1) { // hook: station streaks in fire over Esperance, ticket raised
      const fall = smooth((tau - 0.4) / 3.6);
      this.station.position.set(-13.5 + fall * 11, 9.2 - fall * 3.0, -15);
      this.station.rotation.set(0.15, -0.5, -0.42);
      this.station.scale.setScalar(0.62);
      this.parasol.visible = false;
      const raise = smooth((tau - 3.2) / 0.9);
      this.ticket.position.set(0.15, 1.0 + raise * 1.35, 3.1);
      this.ticket.rotation.set(-0.12, 0.18, Math.sin(t * 3) * 0.05 * raise);
      this.ticket.scale.setScalar(0.55);
    } else if (id === 2) { // Saturn V launch, last of its kind
      const lift = smooth((tau - 7.07) / 2.9);
      this.rocket.position.set(0, 1.7 + lift * lift * 8.5, -1.5);
      this.rocket.rotation.z = Math.sin(t * 2.2) * 0.008 * lift;
      this.flame.visible = tau > 6.7;
      this.flame.scale.set(1, 0.55 + lift * 0.9 + Math.sin(t * 31) * 0.08, 1);
      this.station.visible = false;
    } else if (id === 3) { // crews aboard, station in orbit over Earth
      this.station.position.set(-2.2, 3.9 + bob, -3.2);
      this.station.rotation.set(0.04, -0.34 + Math.sin(t * 0.4) * 0.05, 0.05); this.station.scale.setScalar(0.82);
      this.capsule.position.set(8.6, 3.1 + Math.sin(t * 1.1) * 0.2, -2.2);
      this.capsule.rotation.set(0, 0.4, -1.35);
      this.parasol.visible = false;
    } else if (id === 4) { // shield + wing tear away, parasol saves it
      const tear = smooth((tau - 14.75) / 1.1);
      const save = smooth((tau - 17.37) / 1.0);
      this.station.position.set(-2.2, 3.9 + bob - tear * 0.5 * (1 - save), -3.2);
      this.station.rotation.set(0.05, -0.34, 0.05 + tear * 0.16 * (1 - save) + Math.sin(t * 2.4) * 0.02 * tear * (1 - save)); this.station.scale.setScalar(0.82);
      this.wingR.position.set(1.6 + tear * 6.5, 0.5 + tear * 2.6, -tear * 2.2);
      this.wingR.rotation.set(tear * 0.9, tear * 0.6, tear * 1.5);
      this.shieldPiece.position.set(-2.5 - tear * 7.5, 5.6 + tear * 3.4, -3.4 - tear * 2.5);
      this.shieldPiece.rotation.set(tear * 1.8, tear * 0.9, tear * 2.4);
      this.parasol.position.set(-2.6, 5.05 + bob, -1.55);
      this.parasol.rotation.set(1.25, 0, 0.12);
      this.parasol.scale.setScalar(Math.max(0.001, save * 0.72));
    } else if (id === 5) { // boosted higher, shuttle rescue hoped for
      const boost = smooth((tau - 20.67) / 1.6);
      this.station.position.set(-2.6, 3.3 + boost * 1.9 + bob, -3.4);
      this.station.rotation.set(0.04, -0.34, 0.05);
      this.parasol.position.set(-3.0, 4.45 + boost * 1.9 + bob, -1.75);
      this.parasol.rotation.set(1.25, 0, 0.12); this.parasol.scale.setScalar(0.72); this.station.scale.setScalar(0.82);
      const leave = smooth((tau - 19.2) / 2.2);
      this.capsule.position.set(7.4 + leave * 6.5, 2.6 - leave * 1.6, -2.0);
      this.capsule.rotation.set(0, 0.4, -1.35 - leave * 0.5);
      const approach = smooth((tau - 21.9) / 1.4);
      this.shuttle.position.set(13.5 - approach * 4.5, 7.6 - approach * 0.8, -7.5);
      this.shuttle.rotation.set(0, -0.5, 0.14);
      this.shuttle.scale.setScalar(0.72);
    } else if (id === 6) { // shuttle delayed, solar activity puffs atmosphere, station sinks
      const puff = smooth((tau - 25.53) / 1.3);
      this.station.position.set(-2.2, 4.6 - puff * 1.7 + bob, -3.4);
      this.station.rotation.set(0.06, -0.34, 0.05 + puff * 0.13);
      this.parasol.position.set(-2.6, 5.75 - puff * 1.7 + bob, -1.75);
      this.parasol.rotation.set(1.25, 0, 0.12); this.parasol.scale.setScalar(0.72); this.station.scale.setScalar(0.82);
      const away = smooth((tau - 23.5) / 1.6);
      this.shuttle.position.set(9 + away * 8, 7.0 + away * 2.2, -7.5);
      this.shuttle.rotation.set(0, -0.5, 0.14 + away * 0.25);
      this.shuttle.scale.setScalar(0.72);
      this.earth.position.set(6, -52 + puff * 3.2, -58);
    } else if (id === 7) { // pool analogy: toy boat drags, ripples trail
      this.station.visible = false;
      const boat = this.poolSet.getObjectByName("toyBoat");
      if (boat) {
        const drag = smooth((tau - 27.71) / 3.4);
        boat.position.set(-2.6 + drag * 3.6, 1.55 + Math.sin(t * 3.4) * 0.05, -1.0);
        boat.rotation.z = Math.sin(t * 2.8) * 0.06;
      }
      for (let i = 0; i < 4; i++) {
        const rip = this.poolSet.getObjectByName("ripple" + i);
        if (rip) {
          const cyc = ((t * 0.32 + i / 4) % 1);
          rip.scale.setScalar(0.55 + cyc * 1.15);
          ((rip as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - cyc);
          rip.position.x = -3.4 + smooth((tau - 27.71) / 3.4) * 3.6 - i * 0.4;
        }
      }
    } else if (id === 8) { // control room: tilt, then only a nudge
      this.station.visible = false;
    } else if (id === 9) { // aimed over the Indian Ocean (globe + arc)
      const aim = smooth((tau - 37.67) / 1.5);
      this.station.position.set(-6.5 + aim * 4.5, 8.2 - aim * 1.4, -6.5);
      this.station.rotation.set(0.1, -0.5, -0.3);
      this.station.scale.setScalar(0.66);
      this.parasol.position.set(-6.8 + aim * 4.5, 8.95 - aim * 1.4, -5.4);
      this.parasol.rotation.set(1.25, 0, 0.12); this.parasol.scale.setScalar(0.66);
      this.globe.rotation.y = Math.sin(t * 0.5) * 0.14;
      this.space.visible = false; // control room set carries this shot
      this.stars.forEach((st2) => { st2.visible = false; });
    } else if (id === 10) { // held together, then burst apart in fire
      const burst = smooth((tau - 41.52) / 1.15);
      this.station.position.set(-6.0 + burst * 4.0, 8.6 - burst * 2.0, -13);
      this.station.rotation.set(0.15, -0.5, -0.42 - burst * 0.55);
      this.station.scale.setScalar(0.85);
      this.wingL.rotation.z = burst * 1.15;
      this.wingR.position.set(1.6 + burst * 4.6, 0.5 + burst * 1.9, -burst * 1.8);
      this.wingR.rotation.set(burst * 0.8, burst * 0.5, burst * 1.3);
      this.parasol.position.set(-6.3 + burst * 4.0, 9.35 - burst * 2.0, -11.9);
      this.parasol.rotation.set(1.25, 0, 0.12 + burst * 0.8);
      this.parasol.scale.setScalar(0.85 * (1 - burst * 0.55));
    } else if (id === 11 || id === 12) { // chunks scatter / debris trail
      this.station.visible = false;
    } else if (id === 13) { // ticket handed over
      this.station.visible = false;
      const hand = smooth((tau - 52.38) / 1.3);
      this.ticket.position.set(-1.05 + hand * 2.1, 2.35 + Math.sin(hand * Math.PI) * 0.55, 3.15);
      this.ticket.rotation.set(-0.1, 0.22 - hand * 0.4, Math.sin(t * 2.6) * 0.04);
      this.ticket.scale.setScalar(0.8);
    } else if (id === 14) { // unpaid ticket on radio desk, coins rain in
      this.station.visible = false;
      const paid = smooth((tau - 58.86) / 0.9);
      this.ticket.position.set(0.55, 2.5 + paid * 0.85, 1.6);
      this.ticket.rotation.set(-0.14, -0.16, Math.sin(t * 2.4) * 0.045);
      this.ticket.scale.setScalar(0.7);
    } else if (id === 15) { // museum: debris tank on pedestal, station ghost above
      this.station.position.set(-2.0, 10.3 + bob, -10.5);
      this.station.rotation.set(0.04, -0.34 + Math.sin(t * 0.45) * 0.06, 0.05);
      this.station.scale.setScalar(0.62);
      this.parasol.visible = false;
      this.ticket.position.set(3.35, 2.15 + Math.sin(t * 2.2) * 0.09, 2.2);
      this.ticket.rotation.set(-0.12, -0.3, 0.06);
      this.ticket.scale.setScalar(0.55);
    }

    // ---- fireballs: hook streak, breakup, scattered chunks ----
    this.fireballs.forEach((fb, i) => {
      const on = id === 1 || id === 10 || id === 11;
      fb.visible = on;
      if (!on) return;
      if (id === 1) {
        const u = (i / 16 + t * 0.22) % 1;
        fb.position.set(this.station.position.x - 3.2 - u * 9.5, this.station.position.y + 1.1 + u * 3.6 + Math.sin(i * 2.7) * 0.5, -13.6);
        fb.scale.set(1.7 * (1 - u * 0.5), 0.62, 0.62);
        (fb.material as THREE.MeshBasicMaterial).opacity = 0.92 * (1 - u);
      } else if (id === 10) {
        const burst = smooth((tau - 41.52) / 1.15);
        const a = i * 2.399;
        fb.position.set(this.station.position.x + Math.cos(a) * burst * (3.5 + (i % 5)),
          this.station.position.y + Math.sin(a) * burst * 2.6 - burst * burst * 2.2, -12.6 + Math.sin(i * 1.7) * 1.2);
        const sc2 = 0.45 + burst * 1.15;
        fb.scale.set(2.4 * sc2, 0.85 * sc2, 0.85 * sc2);
        (fb.material as THREE.MeshBasicMaterial).opacity = tau < 41.35 ? 0.55 : 0.95;
        if (tau < 41.35) fb.position.set(this.station.position.x - 3.4 - (i % 6) * 1.5, this.station.position.y + 1.15 + (i % 6) * 0.55, -12.7);
      } else { // 11: glowing chunks arc down across the outback
        const u = ((tau - 43.48) / 3.7 + i / 16) % 1;
        fb.position.set(-13 + u * 26 + Math.sin(i * 3.1) * 2.2, 10.5 - u * u * 9.6, -11 - (i % 4) * 2.4);
        fb.scale.set(1.9, 0.7, 0.7);
        (fb.material as THREE.MeshBasicMaterial).opacity = 0.95 * Math.sin(Math.min(1, u * 1.15) * Math.PI);
      }
    });

    // ---- debris on the ground ----
    const debrisSpots: [number, number, number][] = [
      [-6.8, 0, 1.2], [7.0, 0, 0.6], [-11.5, 0, -4.5], [11.8, 0, -5.0], [-4.2, 0, -6.8], [4.6, 0, -7.4],
      [-15, 0, -9], [15.5, 0, -10], [-8.6, 0, -12], [9.2, 0, -13], [-19, 0, -15], [20, 0, -16], [0.5, 0, -9.5], [-2.8, 0, 3.4],
    ];
    this.debris.forEach((D, i) => {
      if (id === 11) { // chunks land as booms rattle
        const land = smooth((tau - 44.1 - i * 0.16) / 0.55);
        const [x, y, z] = debrisSpots[i];
        D.visible = land > 0;
        D.position.set(x, y + (1 - land) * (5.5 + (i % 4)), z);
        D.rotation.set((1 - land) * 1.6, i * 0.7, (1 - land) * 1.1);
        D.scale.setScalar(0.92);
      } else if (id === 12) { // the long trail to the horizon
        D.visible = true;
        const spread = smooth((tau - 47.99) / 1.8);
        const [x, y, z] = debrisSpots[i];
        D.position.set(x * (0.55 + spread * 0.75), y, z - spread * (i % 5) * 2.6);
        D.rotation.set(0, i * 0.7, 0);
        D.scale.setScalar(0.92);
      } else if (id === 13 || id === 1) {
        D.visible = i < 6;
        const [x, y, z] = debrisSpots[i];
        D.position.set(x, y, z); D.rotation.set(0, i * 0.7, 0); D.scale.setScalar(0.92);
      } else if (id === 15) { // hero tank on the pedestal, friends beside it
        D.visible = i < 5;
        if (i === 0) { D.position.set(0, 1.22, -1.1); D.rotation.set(0, 0.5, 0); D.scale.setScalar(1.02); }
        else { D.position.set(-6.4 + i * 3.3, 0, 1.9); D.rotation.set(0, i * 0.8, 0); D.scale.setScalar(0.85); }
      } else D.visible = false;
    });

    // ---- launch smoke ----
    this.smoke.forEach((sm, i) => {
      sm.visible = id === 2 && tau > 6.55;
      if (!sm.visible) return;
      const u = Math.min(1, (tau - 6.55) / 3.6);
      const a = (i / 26) * Math.PI * 2;
      const rr = 2.3 + u * (5.2 + (i % 5) * 1.25);
      sm.position.set(Math.cos(a) * rr, 0.8 + u * (0.9 + (i % 4) * 0.45), -1.5 + Math.sin(a) * rr * 0.42);
      sm.scale.set(0.85 + u * 0.8, 0.5 + u * 0.4, 0.7 + u * 0.55);
    });

    // ---- trajectory arc dots (shot 9) ----
    this.arcDots.forEach((d, i) => {
      d.visible = id === 9;
      if (!d.visible) return;
      const u = i / 21;
      const shown = smooth((tau - 37.67) / 1.6);
      d.visible = u <= shown;
      d.position.set(-6.5 + u * 13.5, 8.2 - u * u * 4.8 + Math.sin(u * Math.PI) * 1.2, -6.2);
      d.scale.setScalar(0.75 + Math.sin(t * 6 - i * 0.7) * 0.3);
    });

    // ---- coins (shot 14) + confetti (shot 15) ----
    this.coins.forEach((cn, i) => {
      const paid = smooth((tau - 58.86) / 0.9);
      cn.visible = id === 14 && paid > 0;
      if (!cn.visible) return;
      const u = Math.min(1, Math.max(0, (tau - 58.86 - i * 0.055) / 0.85));
      cn.position.set(-4.6 + ((i * 53) % 92) / 10, 6.8 - u * u * 5.1, 1.4 + ((i * 37) % 30) / 12);
      cn.rotation.set(t * (3 + (i % 4)), i, 0.4);
    });
    this.confetti.forEach((cf, i) => {
      cf.visible = id === 15;
      if (!cf.visible) return;
      const cyc = ((t * 0.15 + i / 30) % 1);
      cf.position.set(-9.5 + ((i * 61) % 190) / 10, 7.8 - cyc * 7.4, -3 + ((i * 37) % 75) / 10);
      cf.rotation.set(t * (2 + (i % 5)), t * 3 + i, i);
    });

    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st = stage(id, t, { pos: cam.position, right }, 0);
    splashFx(tau, st); sparkFx(tau, st, 0);
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const tint = s.light === "golden" ? "#ffcf9e" : "#ffffff";
    let ai = 0;
    const used: Actor[] = [];
    for (const p of st.places) {
      const sc2 = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph2.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 3.5))) continue;
      const a = this.actor(ai++);
      const [w, h, k] = p.size ?? [300, 500, 0.5];
      a.r = this.pool.req(p.key, w, h, k, p.draw);
      a.mesh.visible = true;
      a.mesh.position.set(p.x, p.y, p.z);
      a.mesh.rotation.set(0, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
      a.mesh.scale.set(p.mirror ? -sc2 : sc2, sc2, sc2);
      if (a.mat.emissiveMap) a.mat.emissive.set(tint);
      a.mesh.castShadow = L.actorShadow;
      used.push(a);
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;
    let fi = 0;
    const fused: Fx[] = [];
    for (const p of st.fx) {
      if (!this.frustum.intersectsSphere(this.sph2.set(this.v.set(p.x, p.y, p.z), Math.max(p.w, p.h)))) continue;
      const e2 = this.fx(fi++);
      e2.r = this.pool.req(p.key, p.cw, p.ch, 1, p.draw);
      e2.use(!!p.soft);
      e2.mesh.visible = true;
      e2.mesh.position.set(p.x, p.y, p.z);
      if (p.flat) e2.mesh.rotation.set(-Math.PI / 2, 0, p.rot ?? 0);
      else { e2.mesh.quaternion.copy(cam.quaternion); e2.mesh.rotateZ(p.rot ?? 0); }
      e2.mesh.scale.set(p.w, p.h, 1);
      fused.push(e2);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;
    this.pool.flush();
    for (const a of used) a.bind();
    for (const e2 of fused) e2.bind();
    return focus;
  }
}
