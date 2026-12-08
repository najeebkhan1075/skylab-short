// Our cast as lit flat sprites in the 3D world. Each frame every character asks for a drawing (a key + a draw call);
// the pool keeps one canvas per distinct drawing, so townsfolk in step share canvases (7 head shapes x 4
// outfits). Characters are yaw-only billboards shaded by cardShade() (scene tint, bright floor, side gradient toward
// the sun, painted crescent in the drawing); standing ones get a soft multiply contact blob. Effects are unlit cards.
// Cards, effects and blobs live on the NOINK layer so the world ink pass never outlines their quads.
import * as THREE from "three";
import {
  Pen, INK, bodyFront, bodySide, swingKid, soldier, townsfolk, OFFICER, KID, PARENT, fxNote, fxBurst, fxPuff, fxStars, fxCreak, fxRing, fxBlob, fxShadow, fxContact, fxPlank, fxDrum, fxSplash,
  Outfit, Expr, FrontOpts, SideOpts,
} from "./toon";
import {
  FPS, D0, POND_AT, SHOTS, smooth, clamp01, EXPLODE,
} from "./story";
import { LIGHTS } from "./lights";
import { NOINK } from "./ink";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";

// ---------------- canvas pool ----------------
type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
export type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };
const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { cv, tex, w, h };
};
export class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void) {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) { const l = want.get(r.key); if (l) l.push(r); else want.set(r.key, [r]); }
    for (const [key, e] of this.live) if (!want.has(key)) { this.live.delete(key); this.free.push(e); }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0], i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, e.w, e.h); g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

// ---------------- sprite meshes ----------------
const blank = (() => { const c = document.createElement("canvas"); c.width = c.height = 2; return new THREE.CanvasTexture(c); })();
export const SU = 0.00216; // metres per design unit: 1000 units = 2.16 m
export const SU_SWING = 2.3 / 1830; // swing canvas: rope of 1830 units = 2.3 m
const BODY = (() => { const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU); g.translate(0, (975 - 500) * SU, 0); return g; })();
const CARD = new THREE.PlaneGeometry(1, 1);
/** world roots that hold actors (to find the scene's sun when world.ts does not pass it) */
const ROOTS = new Set<THREE.Object3D>();

/** lit flat character: cardShade() material, receives shadows (dims to the bright floor only), casts its silhouette
 *  when world.ts says so (golden). Drawn after the contact blobs (renderOrder 1). */
export class Actor {
  mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; dmat: THREE.MeshDepthMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry = BODY) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px sky-depth seams on blurred far cards (POST)
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    // rim width is in output pixels: tell the card shader the render height (1920 = 1080 x 1920 frame)
    this.mesh.onBeforeRender = (r) => { const rt = r.getRenderTarget(); CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920; };
    this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ"; this.mesh.renderOrder = 1; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
    ROOTS.add(parent);
  }
  bind() { const t = this.r?.tex; if (t) { this.mat.map = t; this.dmat.map = t; } }
}
/** unlit effect card: hard cut-out (ink drawings), soft see-through (dust, mist) or a multiply ground blob */
export class Fx {
  mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; soft: THREE.MeshBasicMaterial; blob: THREE.MeshBasicMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false; // A2C + MSAA left 1 px sky-depth seams on blurred far cards (POST)
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(blank);
    this.mesh = new THREE.Mesh(CARD, this.mat);
    this.mesh.visible = false; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(soft: boolean) { this.mesh.material = soft ? this.soft : this.mat; }
  bind() {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      // no mipmaps: at grazing views the mip chain averages the blob with its white surround and it fades out
      if (t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      this.blob.map = t; this.mesh.material = this.blob; this.mesh.renderOrder = 0.5;
    }
    else { this.mat.map = t; this.soft.map = t; this.mesh.renderOrder = 0; }
  }
}

// ---------------- placements ----------------
export type Place = {
  key: string; draw: (p: Pen) => void; x: number; y: number; z: number;
  scale?: number; mirror?: boolean; yaw?: number; geo?: "body" | "swing"; roll?: number; size?: [number, number, number];
};
export type FxPlace = { key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; y: number; z: number; w: number; h: number; flat?: boolean; rot?: number; soft?: boolean };
/** sun = world direction TOWARD the sun (optional: when absent the scene's shadow-casting light is used) */
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };

const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const q = (v: number, n = 120) => Math.round(v * n) / n;
const SOLDIER = [0, 1, 2, 3].map((v) => soldier(v));
const BARE = [0, 1, 2, 3].map((v) => soldier(v, { hat: null }));
const FOLK = [0, 1, 2, 3, 4, 5].map((v) => townsfolk(v));
const vOf = (i: number) => (i * 7 + (i >> 2)) % 4;
/** head-shape seed: 7 shapes, so marching soldiers in step still share canvases */
const seedOf = (i: number) => ((i * 5 + 3) % 7) + 1;
/** drawing resolution by distance: [canvas w, h, scale from the 600 x 1000 design]; sized for the 1440 x 2560 final */
const tier = (d: number): [number, number, number] =>
  d < 3.2 ? [1800, 3000, 3.0] : d < 6.5 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];

// ---------------- light ----------------
const SUN = new THREE.Vector3(0.5, 0.75, -0.4).normalize();
const tmp = new THREE.Vector3();
let LNAME: "day" | "golden" = "day";
const sunOf = (root: THREE.Object3D) => {
  let s: THREE.DirectionalLight | null = null;
  root.traverse((o) => { if (!s && o instanceof THREE.DirectionalLight && o.castShadow) s = o; });
  return s as THREE.DirectionalLight | null;
};
/** the sun of the world that is calling: the attached root whose sun target sits on this camera's view axis */
const findSun = (cam: CamInfo, out: THREE.Vector3) => {
  if (cam.sun) return out.copy(cam.sun).normalize();
  let best: THREE.DirectionalLight | null = null, err = Infinity;
  for (const r of ROOTS) {
    if (!r.parent) continue;
    const s = sunOf(r);
    if (!s) continue;
    const d = tmp.copy(s.target.position).sub(cam.pos), e = Math.abs(d.dot(cam.right)) / (d.length() || 1);
    if (e < err) { err = e; best = s; }
  }
  return best ? out.copy(best.position).sub(best.target.position).normalize() : out;
};
/** canvas angle the sun comes FROM on an upright card facing the camera, in 45-degree steps (small texture cache) */
const light2D = (cam: CamInfo, mirror: boolean) => {
  const sx = SUN.dot(cam.right) * (mirror ? -1 : 1), sy = -SUN.y;
  return Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) * (Math.PI / 4);
};

/** front / side view and mirroring for someone at (x, z) walking along (dx, dz); fs = foreshortening of the walk */
const viewOf = (cam: CamInfo, x: number, z: number, dx: number, dz: number) => {
  const tx = cam.pos.x - x, tz = cam.pos.z - z, tl = Math.hypot(tx, tz) || 1;
  const c = (tx * dx + tz * dz) / tl;
  return { side: c < 0.57, mirror: dx * cam.right.x + dz * cam.right.z < 0, fs: Math.round(Math.sqrt(Math.max(0, 1 - c * c)) * 20) / 20 };
};

// ---------------- life: blinks and reaction timing ----------------
/** reference expression and action changes land 0-3 f before the word onset */
const LEAD = 2 / FPS;
/** eyelid 0 open .. 1 shut. Reference: gaps 0.5-2.3 s, 4-frame blink half / shut / shut / half, plus a blink across
 *  every expression swap (the shut frames hide the swap) */
const LID = [0.5, 1, 1, 0.5];
const SWAPS: Record<number, number[]> = { 8: [33.47], 10: [41.52], 14: [58.86] };
const lidAt = (t: number, i: number, swaps: number[] = []) => {
  const f = Math.round(t * FPS);
  for (const ts of swaps) { const k = f - Math.round((ts - LEAD) * FPS) + 1; if (k >= 0 && k < 4) return LID[k]; }
  let s = Math.round(-60 * hh(i, 9));
  for (let n = 0; s <= f && n < 400; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID[k];
    s += Math.round(15 + 54 * hh(i * 31 + n, 13)); // next blink 0.5-2.3 s later
  }
  return 0;
};
const fkey = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === "number" ? q(v) : v));

type Who = { i: number; o: Outfit; okey: string };
/** one character drawing in the 600 x 1000 design space, sized by distance, lit from the scene's sun */
const person = (cam: CamInfo, who: Who, x: number, y: number, z: number, view: { side: boolean; mirror: boolean }, fo: FrontOpts, so: SideOpts, scale = 1): Place & { tierKey: string } => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2, z)) / scale;
  const [w, h, k] = tier(d);
  const mirror = view.side && view.mirror, light = light2D(cam, mirror), seed = seedOf(who.i);
  const f2: FrontOpts = { ...fo, light, seed }, s2: SideOpts = { ...so, light, seed };
  const key = view.side ? `S|${who.okey}|${fkey(s2)}` : `F|${who.okey}|${fkey(f2)}`;
  return {
    key, x, y, z, scale, mirror, tierKey: `${w}`,
    draw: (p) => (view.side ? bodySide(p, who.o, s2) : bodyFront(p, who.o, f2)),
    size: [w, h, k],
  };
};

/** ground shadow under a standing / sitting card (review rounds 2-4), multiply, blue-violet: a TIGHT contact pool right under
 *  the feet (~.5 on screen at the core) so nobody floats, plus by day (cards cast no real shadow) a lighter soft tail
 *  stretched AWAY from the sun, length ~1.6 m / tan(sun elevation), capped. Golden: world.ts casts real card shadows. */
const CONTACT: Record<"day" | "golden", [number, number, number]> = { day: [0.2, 0.21, 0.33], golden: [0.24, 0.2, 0.33] };
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
const blob = (out: Stage, x: number, y: number, z: number, sc = 1, k = 1) => {
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  if (LNAME === "day") {
    const el = Math.asin(Math.min(0.99, Math.max(0.1, SUN.y)));
    const len = Math.min(2.4, Math.max(0.5, 1.6 / Math.tan(el))) * sc, h = len + 0.55 * sc, c = 0.3 * h; // feet at v = .2 of the card
    const tc = hexOf(TAIL, k);
    out.fx.push({ key: `blob|shadow|${tc}`, cw: 128, ch: 256, draw: (p) => fxShadow(p, tc), x: x + ox * c, y: y + 0.018, z: z + oz * c,
      w: 0.72 * sc, h, flat: true, rot });
  }
  const cc = hexOf(CONTACT[LNAME], k);
  out.fx.push({ key: `blob|contact|${cc}`, cw: 128, ch: 128, draw: (p) => fxContact(p, cc), x: x + ox * 0.03 * sc, y: y + 0.022, z: z + oz * 0.03 * sc,
    w: 0.52 * sc, h: 0.4 * sc, flat: true, rot });
};

// ---------------- crowd by shot ----------------
export type Stage = { places: Place[]; fx: FxPlace[] };

// Skylab cast: astronauts in white, mission controllers, Esperance
// townsfolk, the shire officer with the ticket, a NASA man in a suit,
// and the California radio host. Station/rocket/town are 3D in world.ts.
const ASTRO=(v=0)=>soldier(v,{hat:"cap",cap:"#f7f2e4",jacket:"#f2ead8",pants:"#e8e0cc",boots:"#8a8f9a",rifle:false,belt:"#c0353a",buttons:"#2c4a7c"});
const CTRL=(v=0)=>soldier(v,{hat:"hair",hair:["#3a2a1c","#1c1c22","#6e4a2a","#8a8f9a"][v%4],jacket:["#d8e2ea","#e8d9b8","#c9d4dc","#f2e3c2"][v%4],pants:"#3b3f52",rifle:false,belt:null,buttons:"#c0353a"});
const OFFICER2=()=>soldier(1,{hat:"cap",cap:"#243a5e",jacket:"#2c4a7c",pants:"#243a5e",rifle:false,belt:"#1c2c48",buttons:"#e8c45a",moustache:"#3a2a1c"});
const NASAMAN=()=>soldier(2,{hat:"hair",hair:"#3a2a1c",jacket:"#5a6474",pants:"#3d444c",rifle:false,belt:null,buttons:"#e8b93a"});
const HOST=()=>soldier(3,{hat:"cap",cap:"#c0353a",jacket:"#e8762a",pants:"#2c4a7c",rifle:false,belt:null,buttons:"#f7f2e4"});
const TOWN=(v=0)=>soldier(v,{hat:v%2?"cap":"hair",cap:["#e8b93a","#3e7d4a","#c25a7a"][v%3],hair:["#5a3b2a","#1c1c22","#8a5a2a"][v%3],
  jacket:["#3f6fb5","#b5653f","#5d7a3a","#c25a7a","#2f5f6a","#e8b93a"][v%6],pants:"#3b3f52",boots:"#4a3426",rifle:false,belt:null});
const put=(t:number,cam:CamInfo,out:Stage,i:number,o:Outfit,okey:string,x:number,y:number,z:number,expr:any,mode:any="stand",scale=1.05,wave?:number,roll=0,phaseOff=0)=>{
  out.places.push({...person(cam,{i,o,okey},x,y,z,{side:false,mirror:false},
    {mode,expr,blink:lidAt(t,i),look:0,phase:((t*1.15+phaseOff)%1+1)%1,...(wave!==undefined?{wave}:{})},{},scale),roll});
  if(y<0.15&&mode!=="sit") blob(out,x,y,z,scale);
};
const towns=(t:number,cam:CamInfo,out:Stage,list:[number,number,number][],expr:any="smile",scale=1.0,wave=false)=>{
  list.forEach(([x,y,z],i)=>put(t,cam,out,500+i,TOWN(i),`town${i%6}`,x,y,z,expr,"stand",scale,wave?Math.sin(t*5+i)*0.4+0.5:undefined,0,i*0.13));
};
const ctrls=(t:number,cam:CamInfo,out:Stage,list:[number,number,number][],expr:any="neutral",scale=1.05)=>{
  list.forEach(([x,y,z],i)=>put(t,cam,out,300+i,CTRL(i),`ctrl${i%4}`,x,y,z,expr,"stand",scale,undefined,0,i*0.11));
};
export const stage=(id:number,t:number,cam:CamInfo,_x:number):Stage=>{
  const out:Stage={places:[],fx:[]};const s=SHOTS[id-1],tau=s.tau(t);LNAME=s.light;findSun(cam,SUN);
  if(id===1){ // hook: Esperance street, station streaks overhead, officer ready with ticket
    towns(t,cam,out,[[-5.2,0,1.8],[5.2,0,1.8],[-3.4,0,-2.6],[3.6,0,-2.6]],tau<1.6?"shock":"nervous",1.08);
    put(t,cam,out,61,OFFICER2(),"officer",-1.7,0,2.6,tau<3.2?"shock":"stern","stand",1.18,Math.sin(t*6)*0.5+0.5);
    put(t,cam,out,62,NASAMAN(),"nasaman",2.1,0,2.6,tau<3.5?"nervous":"dazed","stand",1.14);
  } else if(id===2){ // launch: crowd watches Saturn V rise
    towns(t,cam,out,[[-6.4,0,6.2],[-3.6,0,6.8],[3.6,0,6.8],[6.4,0,6.2],[-5.2,0,4.6],[5.2,0,4.6]],tau<7.1?"nervous":"smile",1.18,true);
    ctrls(t,cam,out,[[-1.8,0,7.0],[1.8,0,7.0]],"smile",1.2);
  } else if(id===3){ // three crews aboard: astronauts float by the station
    put(t,cam,out,71,ASTRO(0),"astro0",-3.3,1.7+Math.sin(t*1.6)*0.25,2.6,"smile","fall",1.12,Math.sin(t*5)*0.4+0.5,0.35);
    put(t,cam,out,72,ASTRO(1),"astro1",0.4,5.6+Math.sin(t*1.6+2)*0.25,2.4,"smile","fall",1.16,Math.sin(t*5+1)*0.4+0.5,-0.2);
    put(t,cam,out,73,ASTRO(2),"astro2",3.4,1.6+Math.sin(t*1.6+4)*0.25,2.6,"grin","fall",1.12,Math.sin(t*5+2)*0.4+0.5,-0.4);
  } else if(id===4){ // damage then parasol rescue
    const saved=smooth((tau-17.4)/0.9);
    put(t,cam,out,71,ASTRO(0),"astro0",-3.4,1.8+Math.sin(t*1.7)*0.2,2.6,saved>0.5?"relief":"shock","fall",1.14,Math.sin(t*6)*0.5+0.5,0.3);
    put(t,cam,out,72,ASTRO(1),"astro1",3.5,1.9+Math.sin(t*1.7+2)*0.2,2.6,saved>0.5?"smile":"nervous","fall",1.14,Math.sin(t*6+1)*0.5+0.5,-0.3);
  } else if(id===5){ // last crew leaves, boosted higher, shuttle hope
    put(t,cam,out,71,ASTRO(0),"astro0",-3.5,2.2+Math.sin(t*1.5)*0.2,2.6,"smile","fall",1.1,Math.sin(t*5)*0.4+0.5,0.3);
    put(t,cam,out,72,ASTRO(1),"astro1",3.6,2.4+Math.sin(t*1.5+2)*0.2,2.6,tau<22.2?"neutral":"smile","fall",1.1,Math.sin(t*5+1)*0.4+0.5,-0.3);
  } else if(id===6){ // shuttle delayed, sun puffs the atmosphere
    put(t,cam,out,71,ASTRO(0),"astro0",-3.5,1.9+Math.sin(t*1.6)*0.2,2.6,tau<24.0?"nervous":"shock","fall",1.12,Math.sin(t*6)*0.5+0.5,0.3);
    put(t,cam,out,72,ASTRO(1),"astro1",3.6,2.1+Math.sin(t*1.6+2)*0.2,2.6,tau<25.5?"nervous":"shock","fall",1.12,Math.sin(t*6+1)*0.5+0.5,-0.3);
  } else if(id===7){ // hand trailing in water analogy at a pool
    put(t,cam,out,77,PARENT,"parent",2.9,0,5.4,"smile","stand",1.14,Math.sin(t*4)*0.35+0.5);
    out.places.push(person(cam,{i:78,o:KID,okey:"kid"},-2.9,0,5.4,{side:false,mirror:false},
      {mode:"stand",expr:tau<29.1?"neutral":"grin",blink:lidAt(t,78),look:0.4,phase:(t*1.15)%1,wave:Math.sin(t*3.2)*0.5+0.5},{},1.08));
  } else if(id===8){ // luckily tilt / unluckily only nudge: control room
    const unlucky=smooth((tau-33.47)/0.8);
    ctrls(t,cam,out,[[-5.2,0,-1.8],[5.2,0,-1.8],[-3.0,0,-3.0],[3.0,0,-3.0]],unlucky>0.5?"nervous":"smile",1.06);
    put(t,cam,out,81,CTRL(1),"ctrlLead",-2.2,0,2.4,unlucky>0.5?"stern":"smile","stand",1.16,Math.sin(t*6)*0.5+0.5);
    put(t,cam,out,82,CTRL(2),"ctrl2b",2.4,0,2.4,unlucky>0.5?"nervous":"neutral","stand",1.12);
  } else if(id===9){ // aimed at the Indian Ocean: controllers + globe
    ctrls(t,cam,out,[[-5.0,0,1.6],[5.0,0,1.6]],tau<37.7?"nervous":"neutral",1.08);
    put(t,cam,out,81,CTRL(1),"ctrlLead",0,0,3.0,tau<38.5?"stern":"relief","stand",1.14,Math.sin(t*5)*0.4+0.5);
  } else if(id===10){ // burst apart in fire over Western Australia
    const burst=smooth((tau-41.52)/0.7);
    towns(t,cam,out,[[-5.4,0,2.0],[5.4,0,2.0],[-3.2,0,-2.4],[3.4,0,-2.4]],burst>0.5?"shock":"nervous",1.1);
    put(t,cam,out,61,OFFICER2(),"officer",0,0,2.8,burst>0.5?"shock":"stern","stand",1.16,Math.sin(t*7)*0.5+0.5);
  } else if(id===11){ // sonic booms, glowing chunks scatter
    const boom=smooth((tau-43.78)/0.6);
    towns(t,cam,out,[[-5.6,0,1.8],[-2.8,0,2.8],[2.8,0,2.8],[5.6,0,1.8],[-4.4,0,-2.2],[4.4,0,-2.2]],boom>0.5?"shock":"nervous",1.1);
  } else if(id===12){ // debris trail, nobody hurt: relief in the outback
    const relief=smooth((tau-50.38)/0.8);
    towns(t,cam,out,[[-5.4,0,2.2],[5.4,0,2.2],[-3.0,0,-1.6],[3.2,0,-1.6]],relief>0.5?"relief":"nervous",1.1,relief>0.5);
    put(t,cam,out,61,OFFICER2(),"officer",0,0,2.9,relief>0.5?"smile":"stern","stand",1.15,Math.sin(t*5)*0.4+0.5);
  } else if(id===13){ // the ticket ceremony in Esperance
    towns(t,cam,out,[[-5.8,0,0.8],[5.8,0,0.8],[-4.2,0,-2.6],[4.2,0,-2.6]],"smile",1.08,true);
    put(t,cam,out,61,OFFICER2(),"officer",-2.3,0,2.6,tau<52.4?"stern":"grin","stand",1.2,Math.sin(t*5)*0.4+0.5);
    put(t,cam,out,62,NASAMAN(),"nasaman",2.3,0,2.6,tau<53.9?"neutral":"dazed","stand",1.16);
  } else if(id===14){ // never paid, then radio listeners pay
    const paid=smooth((tau-58.86)/0.8);
    put(t,cam,out,91,HOST(),"host",-2.4,0,2.4,paid>0.5?"grin":"smile","stand",1.18,Math.sin(t*6)*0.5+0.5);
    towns(t,cam,out,[[-5.6,0,0.6],[5.6,0,0.6],[2.8,0,2.6],[5.0,0,2.4]],paid>0.5?"smile":"neutral",1.08,true);
    put(t,cam,out,61,OFFICER2(),"officer",0.4,0,2.9,paid>0.5?"grin":"stern","stand",1.14,Math.sin(t*5)*0.4+0.5);
  } else if(id===15){ // museum callback, grandest litter, bill settled
    towns(t,cam,out,[[-5.6,0,1.6],[5.6,0,1.6],[-3.6,0,-2.2],[3.8,0,-2.2]],"smile",1.1,true);
    put(t,cam,out,61,OFFICER2(),"officer",-2.4,0,2.7,"grin","stand",1.16,Math.sin(t*5)*0.4+0.5);
    put(t,cam,out,91,HOST(),"host",2.4,0,2.7,"grin","stand",1.16,Math.sin(t*5+1)*0.4+0.5);
    put(t,cam,out,71,ASTRO(0),"astro0",0,4.6+Math.sin(t*1.6)*0.2,-1.2,"smile","fall",1.05,Math.sin(t*5+2)*0.4+0.5,0.25);
  }
  return out;
};
export const splashFx=(tau:number,out:Stage)=>{const u=(tau-41.52)/1.4;if(u<0||u>=1)return;out.fx.push({key:`ring${q(u,24)}`,cw:256,ch:256,draw:(p)=>fxRing(p,q(u,24)),x:0,y:6.4,z:-3,w:3+u*7,h:1.6+u*3.4,flat:false});};
export const sparkFx=(_tau:number,_out:Stage,_bx:number)=>{};
export { FPS };
