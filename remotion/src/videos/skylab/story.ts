// Skylab Fall (1979). Timed to words.json (227 words, 64.432 s).
export const FPS = 30;
export const TOTAL = 1933;
export const D0 = 0.0;
export const PARK: V3 = [150, D0, -150];
export const POND_AT: V3 = [150, D0, -150];
export type V3 = [number, number, number];
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
export const EXPLODE = 41.52; // burst apart in fire
export const HIT = 43.78; // sonic booms
export const FLAK = 53.92; // ticket
export const PATCH = 31.60; // Luckily
export const KETTLE = 18.09; // parasol
export type Light = "day" | "golden";
export type Crowd = "none";
export type ShotDef = { id: number; a: number; b: number; light: Light; crowd: Crowd; tau: (t: number) => number; towns?: boolean };
export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: 159, light: "golden", crowd: "none", tau: (t) => t },
  { id: 2, a: 159, b: 305, light: "day", crowd: "none", tau: (t) => t },
  { id: 3, a: 305, b: 425, light: "day", crowd: "none", tau: (t) => t },
  { id: 4, a: 425, b: 552, light: "day", crowd: "none", tau: (t) => t },
  { id: 5, a: 552, b: 694, light: "day", crowd: "none", tau: (t) => t },
  { id: 6, a: 694, b: 809, light: "golden", crowd: "none", tau: (t) => t },
  { id: 7, a: 809, b: 948, light: "day", crowd: "none", tau: (t) => t },
  { id: 8, a: 948, b: 1069, light: "day", crowd: "none", tau: (t) => t },
  { id: 9, a: 1069, b: 1185, light: "day", crowd: "none", tau: (t) => t },
  { id: 10, a: 1185, b: 1304, light: "golden", crowd: "none", tau: (t) => t },
  { id: 11, a: 1304, b: 1416, light: "golden", crowd: "none", tau: (t) => t },
  { id: 12, a: 1416, b: 1534, light: "day", crowd: "none", tau: (t) => t },
  { id: 13, a: 1534, b: 1647, light: "day", crowd: "none", tau: (t) => t },
  { id: 14, a: 1647, b: 1791, light: "day", crowd: "none", tau: (t) => t },
  { id: 15, a: 1791, b: 1933, light: "golden", crowd: "none", tau: (t) => t },
];
export const XFADE: Record<number, number> = { 3: 8, 5: 8, 7: 8, 9: 8, 12: 8, 14: 8, 15: 8 };
export const FLASH_AT = 159;
export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => Shot };
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
const mix = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3, look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k, roll: a.roll + (b.roll - a.roll) * k,
});
const full = (c: Shot): Cam => ({ fov: 40, roll: 0, ...c });
const run = (keys: Key[], f: number) => {
  let cur = full(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? full(k.s(f)) : mix(cur, full(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};
const T = (f: number) => f / FPS;
const pushK = (f: number, f0: number, rate: number, punch = 0, n = 35) => {
  const x = Math.max(0, f - f0);
  let s = rate * x;
  if (punch > rate) for (let i = 0; i < Math.min(x, n); i++) s += (punch - rate) * Math.max(0, Math.min(1, (i + 0.5) / 8, (n - i - 0.5) / 8));
  return Math.exp(-s);
};
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): Shot =>
  ({ pos: [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k], look, ...rest });
const S1a=(f:number)=>dolly([7.6, 6.8, 20.5],[0, 3.6, 0],pushK(f,0,0.0017),{fov:45,roll:0});
const S1b=(f:number)=>dolly([-6.6, 6.4, 19.3],[0, 3.5, 0],pushK(f,79,0.0017),{fov:43,roll:0.035});
const S2a=(f:number)=>dolly([-12.0, 12.2, 32.0],[0, 9.0, 0],pushK(f,159,0.0017),{fov:45,roll:0});
const S2b=(f:number)=>dolly([10.4, 11.8, 30.2],[0, 8.9, 0],pushK(f,232,0.0017),{fov:43,roll:-0.035});
const S3a=(f:number)=>dolly([7.0, 7.0, 18.7],[0, 3.8, 0],pushK(f,305,0.0017),{fov:45,roll:0});
const S3b=(f:number)=>dolly([-6.0, 6.6, 17.6],[0, 3.7, 0],pushK(f,365,0.0017),{fov:43,roll:0.035});
const S4a=(f:number)=>dolly([-6.6, 7.0, 17.8],[0, 3.8, 0],pushK(f,425,0.0017),{fov:45,roll:0});
const S4b=(f:number)=>dolly([5.8, 6.6, 16.8],[0, 3.7, 0],pushK(f,488,0.0017),{fov:43,roll:-0.035});
const S5a=(f:number)=>dolly([7.0, 7.2, 18.7],[0, 4.0, 0],pushK(f,552,0.0017),{fov:45,roll:0});
const S5b=(f:number)=>dolly([-6.0, 6.8, 17.6],[0, 3.9, 0],pushK(f,623,0.0017),{fov:43,roll:0.035});
const S6a=(f:number)=>dolly([-7.0, 7.2, 18.7],[0, 4.0, 0],pushK(f,694,0.0017),{fov:45,roll:0});
const S6b=(f:number)=>dolly([6.0, 6.8, 17.6],[0, 3.9, 0],pushK(f,751,0.0017),{fov:43,roll:-0.035});
const S7a=(f:number)=>dolly([6.0, 5.6, 16.0],[0, 2.4, 0],pushK(f,809,0.0017),{fov:45,roll:0});
const S7b=(f:number)=>dolly([-5.2, 5.2, 15.1],[0, 2.3, 0],pushK(f,878,0.0017),{fov:43,roll:0.035});
const S8a=(f:number)=>dolly([-5.6, 5.8, 15.1],[0, 2.6, 0],pushK(f,948,0.0017),{fov:45,roll:0});
const S8b=(f:number)=>dolly([4.9, 5.4, 14.3],[0, 2.5, 0],pushK(f,1008,0.0017),{fov:43,roll:-0.035});
const S9a=(f:number)=>dolly([6.6, 6.8, 17.8],[0, 3.6, 0],pushK(f,1069,0.0017),{fov:45,roll:0});
const S9b=(f:number)=>dolly([-5.8, 6.4, 16.8],[0, 3.5, 0],pushK(f,1127,0.0017),{fov:43,roll:0.035});
const S10a=(f:number)=>dolly([-7.3, 7.2, 19.6],[0, 4.0, 0],pushK(f,1185,0.0017),{fov:45,roll:0});
const S10b=(f:number)=>dolly([6.3, 6.8, 18.5],[0, 3.9, 0],pushK(f,1244,0.0017),{fov:43,roll:-0.035});
const S11a=(f:number)=>dolly([6.6, 6.0, 17.8],[0, 2.8, 0],pushK(f,1304,0.0017),{fov:45,roll:0});
const S11b=(f:number)=>dolly([-5.8, 5.6, 16.8],[0, 2.7, 0],pushK(f,1360,0.0017),{fov:43,roll:0.035});
const S12a=(f:number)=>dolly([-7.6, 5.6, 20.5],[0, 2.4, 0],pushK(f,1416,0.0017),{fov:45,roll:0});
const S12b=(f:number)=>dolly([6.6, 5.2, 19.3],[0, 2.3, 0],pushK(f,1475,0.0017),{fov:43,roll:-0.035});
const S13a=(f:number)=>dolly([6.0, 5.6, 16.0],[0, 2.4, 0],pushK(f,1534,0.0017),{fov:45,roll:0});
const S13b=(f:number)=>dolly([-5.2, 5.2, 15.1],[0, 2.3, 0],pushK(f,1590,0.0017),{fov:43,roll:0.035});
const S14a=(f:number)=>dolly([-5.8, 5.6, 15.6],[0, 2.4, 0],pushK(f,1647,0.0017),{fov:45,roll:0});
const S14b=(f:number)=>dolly([5.0, 5.2, 14.7],[0, 2.3, 0],pushK(f,1719,0.0017),{fov:43,roll:-0.035});
const S15a=(f:number)=>dolly([6.6, 6.4, 17.8],[0, 3.2, 0],pushK(f,1791,0.0017),{fov:45,roll:0});
const S15b=(f:number)=>dolly([-5.8, 6.0, 16.8],[0, 3.1, 0],pushK(f,1862,0.0017),{fov:43,roll:0.035});
const CAMS: Record<number, Key[]> = {
 1:[{f:0,s:S1a},{f:79,dur:26,s:S1b}],
 2:[{f:159,s:S2a},{f:232,dur:26,s:S2b}],
 3:[{f:305,s:S3a},{f:365,dur:26,s:S3b}],
 4:[{f:425,s:S4a},{f:488,dur:26,s:S4b}],
 5:[{f:552,s:S5a},{f:623,dur:26,s:S5b}],
 6:[{f:694,s:S6a},{f:751,dur:26,s:S6b}],
 7:[{f:809,s:S7a},{f:878,dur:26,s:S7b}],
 8:[{f:948,s:S8a},{f:1008,dur:26,s:S8b}],
 9:[{f:1069,s:S9a},{f:1127,dur:26,s:S9b}],
 10:[{f:1185,s:S10a},{f:1244,dur:26,s:S10b}],
 11:[{f:1304,s:S11a},{f:1360,dur:26,s:S11b}],
 12:[{f:1416,s:S12a},{f:1475,dur:26,s:S12b}],
 13:[{f:1534,s:S13a},{f:1590,dur:26,s:S13b}],
 14:[{f:1647,s:S14a},{f:1719,dur:26,s:S14b}],
 15:[{f:1791,s:S15a},{f:1862,dur:26,s:S15b}],
};
const KICKS: [number, number][] = [[HIT, 0.45], [EXPLODE, 0.7]];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};
export const camAt = (id: number, f: number): Cam => {
  const c = run(CAMS[id], f), a = kickAt(SHOTS[id - 1].tau(T(f)));
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.004 };
};
export const keyEnd = (id: number, f: number) => {
  let e = 0;
  for (const k of CAMS[id]) if (f >= k.f) e = k.f + (k.cut ? 0 : k.dur ?? 24);
  return Math.max(f, e);
};
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = [
{f:0,cInf:6,focus:()=>[0,3.6,0]}, {f:159,cInf:0,focus:()=>[0,9.0,0]}, {f:305,cInf:5,focus:()=>[0,3.8,0]}, {f:425,cInf:6,focus:()=>[0,3.8,0]}, {f:552,cInf:5,focus:()=>[0,4.0,0]}, {f:694,cInf:5,focus:()=>[0,4.0,0]}, {f:809,cInf:7,focus:()=>[0,2.4,0]}, {f:948,cInf:7,focus:()=>[0,2.6,0]}, {f:1069,cInf:5,focus:()=>[0,3.6,0]}, {f:1185,cInf:6,focus:()=>[0,4.0,0]}, {f:1304,cInf:6,focus:()=>[0,2.8,0]}, {f:1416,cInf:0,focus:()=>[0,2.4,0]}, {f:1534,cInf:7,focus:()=>[0,2.4,0]}, {f:1647,cInf:7,focus:()=>[0,2.4,0]}, {f:1791,cInf:6,focus:()=>[0,3.2,0]},
];
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};
export const focusAt = (id: number, f: number): V3 => {
  const d = dofAt(f);
  return d.focus ? d.focus(f) : camAt(id, f).look;
};
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [];
