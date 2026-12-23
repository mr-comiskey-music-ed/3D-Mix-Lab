/**
 * The "sticker" look for the mix room (2026 redesign).
 *
 *  - The room is a pale, all-grey box whose surfaces and edges go smoothly out of focus toward
 *    the back wall, so it reads as a space in your head rather than a real room.
 *  - Each sound is a glossy, see-through squircle with an ink outline and faint meridian lines.
 *    Distortion makes the edge spiky and staticky; reverb leaves a blurry trail toward the back.
 *  - Sounds that aren't playing right now almost disappear.
 *  - Names sit on top in pills that dodge each other; a name behind another sound moves into
 *    the part of its bubble you can still see, or takes on a tint of the sound in front.
 */
import React from 'react';
import { SoundBubble, ViewMode } from '../types';
import { BANDS, Camera, DR, Vec3, fractionOfHz } from './roomMath';

export const INK = '#0f1533';
export const BRAND = '#127a52';
const MUTED = '#5d5a6b';

/** How square the bubbles are (2 = ellipse, higher = squarer). */
export const SQ_N = 3.4;

// ---------- Squircles ----------
/**
 * A squircle centered on (0,0). `spike` (0–1) turns the edge into a spiky, staticky one for
 * distortion; `seed` keeps each sound's spikes its own.
 */
export function squircle(rx: number, ry: number, spike = 0, seed = 0): string {
  const m = spike ? Math.max(48, Math.min(120, Math.round((rx + ry) * 0.45) * 2)) : 72;
  let d = '';
  for (let i = 0; i <= m; i++) {
    const t = (i / m) * 2 * Math.PI;
    const c = Math.cos(t);
    const s = Math.sin(t);
    let k = 1;
    if (spike) {
      const r = Math.sin(seed * 13.1 + i * 7.7) * 0.5 + 0.5;
      k = i % 2 ? 1 + spike * (0.07 + 0.06 * r) : 1 - spike * 0.02;
    }
    const x = rx * k * Math.sign(c) * Math.pow(Math.abs(c), 2 / SQ_N);
    const y = ry * k * Math.sign(s) * Math.pow(Math.abs(s), 2 / SQ_N);
    d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d + 'Z';
}

/** Is a screen point inside a (rotated) squircle? */
export function insideSquircle(cx: number, cy: number, rx: number, ry: number, rotDeg: number, px: number, py: number) {
  const r = (-rotDeg * Math.PI) / 180;
  const dx = px - cx;
  const dy = py - cy;
  const u = (dx * Math.cos(r) - dy * Math.sin(r)) / Math.max(1, rx);
  const v = (dx * Math.sin(r) + dy * Math.cos(r)) / Math.max(1, ry);
  return Math.pow(Math.abs(u), SQ_N) + Math.pow(Math.abs(v), SQ_N) <= 1;
}


// ---------- Squircle volumes in 3D ----------
/**
 * Every sound is a rounded box (a superellipsoid) that always faces the front of the room.
 * We project its surface through the camera, so in the 3D and bird's-eye views you see the same
 * shape from an angle: the outline comes from the projected points, and the meridian lines are
 * real curves on the surface, drawn only where they face the camera.
 */
export interface Volume {
  /** Silhouette, in screen pixels. */
  path: string;
  hull: [number, number][];
  /** Visible surface lines, with their strength. */
  lines: { d: string; op: number }[];
  cx: number;
  cy: number;
  bw: number;
  bh: number;
}

const E = 2 / SQ_N;
const sp = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), E);

function hull2(points: [number, number][]): [number, number][] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: [number, number][] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

/** Evenly spaced points around a closed polygon. */
function resample(poly: [number, number][], m: number): [number, number][] {
  const seg = poly.map((p, i) => {
    const q = poly[(i + 1) % poly.length];
    return Math.hypot(q[0] - p[0], q[1] - p[1]);
  });
  const total = seg.reduce((a, b) => a + b, 0) || 1;
  const out: [number, number][] = [];
  let i = 0;
  let acc = 0;
  for (let k = 0; k < m; k++) {
    const t = (k / m) * total;
    while (i < poly.length - 1 && acc + seg[i] < t) acc += seg[i++];
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const f = seg[i] ? (t - acc) / seg[i] : 0;
    out.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]);
  }
  return out;
}

/**
 * The white shine on a sound, worked out from its real shape.
 *
 * A light fixed in the room (up and to the left) reflects toward your eye wherever the surface faces
 * H, the direction halfway between the light and the eye. The shine's outline is every point that faces
 * a few degrees away from H. On this rounded box each facing direction belongs to exactly one point, so
 * we take a ring of directions around H, find the point that faces each one, and project those points:
 * a small spot on a tightly rounded corner, a long streak along a long curved edge, and it always sits
 * on the surface. Flat faces spread the shine out, so it is tightened until it stays a highlight.
 */
const SHINE_LIGHT: Vec3 = (() => {
  const v: Vec3 = [-0.6, 0.79, -0.04];
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
})();
export interface Shine {
  /** Brightest point, in screen pixels. */
  x: number;
  y: number;
  path: string;
  op: number;
}
export function shineOf(cam: Camera, C: Vec3, [a, b, c]: Vec3): Shine | null {
  const unit = (v: Vec3): Vec3 => {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  const dot = (p: Vec3, q: Vec3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const V = unit([cam.pos[0] - C[0], cam.pos[1] - C[1], cam.pos[2] - C[2]]);
  const H = unit([SHINE_LIGHT[0] + V[0], SHINE_LIGHT[1] + V[1], SHINE_LIGHT[2] + V[2]]);
  const S: Vec3 = [a, b, c];
  // The surface is |x/a|^N + |y/b|^N + |z/c|^N = 1. Its normal at a point leans along
  // sign(x)|x/a|^(N-1)/a, so the point that faces n has |x/a| proportional to (|n_x| a)^(1/(N-1)).
  const pointFacing = (n: Vec3): Vec3 => {
    const u = n.map((v, i) => Math.pow(Math.abs(v) * S[i], 1 / (SQ_N - 1)));
    const mu = Math.pow(u.reduce((t, v) => t + Math.pow(v, SQ_N), 0) || 1, -1 / SQ_N);
    return [C[0] + Math.sign(n[0]) * a * mu * u[0], C[1] + Math.sign(n[1]) * b * mu * u[1], C[2] + Math.sign(n[2]) * c * mu * u[2]];
  };
  const faces = (P: Vec3, n: Vec3) => dot(n, unit([cam.pos[0] - P[0], cam.pos[1] - P[1], cam.pos[2] - P[2]])) > 0.08;
  const peak = pointFacing(H);
  if (!faces(peak, H)) return null;
  // two directions at right angles to H
  const ref: Vec3 = Math.abs(H[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const e1 = unit([H[1] * ref[2] - H[2] * ref[1], H[2] * ref[0] - H[0] * ref[2], H[0] * ref[1] - H[1] * ref[0]]);
  const e2: Vec3 = [H[1] * e1[2] - H[2] * e1[1], H[2] * e1[0] - H[0] * e1[2], H[0] * e1[1] - H[1] * e1[0]];
  const dir = (rho: number, t: number): Vec3 => {
    const cr = Math.cos(rho);
    const sr = Math.sin(rho);
    return unit([0, 1, 2].map((i) => cr * H[i] + sr * (Math.cos(t) * e1[i] + Math.sin(t) * e2[i])) as Vec3);
  };
  const p0 = cam.project(peak);
  const size = Math.min(Math.abs(cam.project([C[0] + a, C[1], C[2]]).x - cam.project([C[0] - a, C[1], C[2]]).x), Math.abs(cam.project([C[0], C[1] + b, C[2]]).y - cam.project([C[0], C[1] - b, C[2]]).y)) || 1;
  const pts: [number, number][] = [];
  for (let k = 0; k < 32; k++) {
    const t = (k / 32) * 2 * Math.PI;
    // where the ring would run round onto the far side, keep it on the side you can see
    let r = 0.17;
    let n = dir(r, t);
    let P = pointFacing(n);
    for (let j = 0; j < 6 && !faces(P, n); j++) {
      r *= 0.6;
      n = dir(r, t);
      P = pointFacing(n);
    }
    const q = cam.project(P);
    pts.push([q.x, q.y]);
  }
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  // A tight curve gives a small bright glint; a flatter part spreads the same light into a wide,
  // soft sheen (as glossy plastic does), so it gets fainter as it gets bigger.
  const op = Math.max(0.22, Math.min(0.85, 0.85 * Math.pow((0.32 * size) / Math.max(1, span), 0.9)));
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('') + 'Z';
  return { x: p0.x, y: p0.y, path, op };
}

export function volumeOf(cam: Camera, C: Vec3, [a, b, c]: Vec3, spike = 0, seed = 0, withLines = true): Volume {
  const P = (th: number, ph: number): Vec3 => {
    const ct = Math.cos(th);
    return [C[0] + a * sp(ct) * sp(Math.cos(ph)), C[1] + b * sp(Math.sin(th)), C[2] + c * sp(ct) * sp(Math.sin(ph))];
  };
  // silhouette
  const raw: [number, number][] = [];
  const NT = 16;
  const NP = 32;
  for (let i = 0; i <= NT; i++) {
    const th = -Math.PI / 2 + (i / NT) * Math.PI;
    for (let j = 0; j < NP; j++) {
      const q = cam.project(P(th, (j / NP) * 2 * Math.PI));
      raw.push([q.x, q.y]);
    }
  }
  let hull = hull2(raw);
  const xs = hull.map((p) => p[0]);
  const ys = hull.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const bw = (Math.max(...xs) - Math.min(...xs)) / 2;
  const bh = (Math.max(...ys) - Math.min(...ys)) / 2;
  let outlinePts = resample(hull, 96);
  if (spike) {
    const m = Math.max(48, Math.min(120, Math.round((bw + bh) * 0.45) * 2));
    outlinePts = resample(hull, m).map(([x, y], i) => {
      const r = Math.sin(seed * 13.1 + i * 7.7) * 0.5 + 0.5;
      const k = i % 2 ? 1 + spike * (0.07 + 0.06 * r) : 1 - spike * 0.02;
      return [cx + (x - cx) * k, cy + (y - cy) * k] as [number, number];
    });
  }
  const path = outlinePts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('') + 'Z';

  // surface lines: two pairs of meridians and three latitudes, front-facing parts only
  const lines: { d: string; op: number }[] = [];
  if (withLines) {
    const normal = (p: Vec3): Vec3 => {
      const f = (v: number, s: number) => (Math.sign(v) * Math.pow(Math.abs(v) / s, SQ_N - 1)) / s;
      return [f(p[0] - C[0], a), f(p[1] - C[1], b), f(p[2] - C[2], c)];
    };
    const visible = (p: Vec3) => {
      const n = normal(p);
      return n[0] * (cam.pos[0] - p[0]) + n[1] * (cam.pos[1] - p[1]) + n[2] * (cam.pos[2] - p[2]) > 0;
    };
    const trace = (fn: (t: number) => Vec3, t0: number, t1: number, op: number) => {
      let d = '';
      let pen = false;
      for (let i = 0; i <= 48; i++) {
        const p = fn(t0 + ((t1 - t0) * i) / 48);
        if (!visible(p)) {
          pen = false;
          continue;
        }
        const q = cam.project(p);
        d += `${pen ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
        pen = true;
      }
      if (d) lines.push({ d, op });
    };
    // Meridians, top to bottom over the front face. Seen straight on they sit at 38% and 75%
    // of the width (cos φ = w^(N/2)); φ < 0 is the side facing the listener.
    [
      [0.38, 0.45],
      [0.75, 0.25],
    ].forEach(([w, op]) => {
      const ph = Math.acos(Math.pow(w, SQ_N / 2));
      [-ph, -(Math.PI - ph)].forEach((phi) => trace((th) => P(th, phi), -Math.PI / 2, Math.PI / 2, op));
    });
    // Latitudes: the equator, and halfway up and down, all the way around (back half hidden)
    const half = Math.asin(Math.pow(0.5, SQ_N / 2));
    [
      [0, 0.45],
      [half, 0.25],
      [-half, 0.25],
    ].forEach(([th, op]) => trace((t) => P(th, t), 0, 2 * Math.PI, op));
  }
  return { path, hull: outlinePts, lines, cx, cy, bw, bh };
}

export function insidePoly(poly: [number, number][], x: number, y: number) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export const hashId = (id: string) => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h) % 1000;
};

// ---------- Filters shared by the stage ----------
/** Blur filters: `${uid}-b0..8` (reverb trails, shadows), `${uid}-s0..SL-1` (room depth). */
export const ROOM_SLICES = 12;
export function StickerDefs({ uid }: { uid: string }) {
  return (
    <>
      {Array.from({ length: 9 }, (_, i) => (
        <filter key={`b${i}`} id={`${uid}-b${i}`} x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation={i * 1.6} />
        </filter>
      ))}
      <filter id={`${uid}-far`} x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation={0.9} />
      </filter>
    </>
  );
}

// ---------- The room ----------
const SURF = {
  floor: '#f2f2f6',
  ceil: '#f7f7fa',
  sideA: '#efeff4',
  sideB: '#f4f4f8',
  back: '#fbfbfd',
  grid: INK,
  gridOp: 0.1,
};

interface RoomProps {
  cam: Camera;
  view: ViewMode;
  HR: number;
  uid: string;
  width: number;
  height: number;
  /** Labels from roomGrid (used in 3D and bird's-eye). */
  labels: { x: number; y: number; text: string; size: number; weight: number; o: number; anchor: 'start' | 'middle' | 'end' }[];
}

const pts = (cam: Camera, a: Vec3[]) =>
  a
    .map((p) => {
      const q = cam.project(p);
      return `${q.x.toFixed(1)},${q.y.toFixed(1)}`;
    })
    .join(' ');

/**
 * The room as a pale box that blurs smoothly toward the back wall. Edges are drawn after all
 * the fills so the grid never breaks them up.
 */
export const StickerRoom = React.memo(function StickerRoom({ cam, view, HR, uid, width, height, labels }: RoomProps) {
  const P = (p: Vec3) => cam.project(p);
  const bandY = [0, ...BANDS.map((b) => fractionOfHz(b.hi) * HR)];
  const SL = view === 'top' ? 1 : ROOM_SLICES;
  const fills: React.ReactNode[] = [];
  const edges: React.ReactNode[] = [];
  const clips: React.ReactNode[] = [];
  const line = (a: Vec3, b: Vec3, key: string, stroke: string, op: number, w = 1) => {
    const A = P(a);
    const B = P(b);
    return <line key={key} x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke={stroke} strokeOpacity={op} strokeWidth={w} strokeLinecap="round" />;
  };
  // A side wall is drawn when the camera sees its inside (in 3D that depends on the angle).
  const walls =
    view === 'front' ? [-1, 1] : view === '3d' ? [-1, 1].filter((x) => (x > 0 ? cam.pos[0] < x : cam.pos[0] > x)) : [];
  // The ceiling shows when the camera is below it (the 3D view from low down).
  const ceiling = view === 'front' || (view === '3d' && cam.pos[1] < HR);
  const blurOf = (k: number) => (view === 'top' ? 0 : (2.9 * k) / SL);

  // Bird's-eye: the floor plan with its three zones.
  if (view === 'top') {
    const zones = [0, 0.33, 0.66, 1];
    for (let i = 0; i < 3; i++) {
      const z0 = zones[i] * DR;
      const z1 = zones[i + 1] * DR;
      fills.push(<polygon key={`z${i}`} points={pts(cam, [[-1, 0, z0], [1, 0, z0], [1, 0, z1], [-1, 0, z1]])} fill={i % 2 ? SURF.sideA : SURF.floor} />);
      if (i) fills.push(line([-1, 0, z0], [1, 0, z0], `zl${i}`, SURF.grid, 0.18));
    }
    [-0.5, 0, 0.5].forEach((x) => fills.push(line([x, 0, 0], [x, 0, DR], `xl${x}`, SURF.grid, x === 0 ? 0.16 : 0.08)));
    edges.push(<polygon key="out" points={pts(cam, [[-1, 0, 0], [1, 0, 0], [1, 0, DR], [-1, 0, DR]])} fill="none" stroke={INK} strokeWidth={2.5} strokeLinejoin="round" />);
  } else {
    // Each surface is drawn whole (so it has no seams), once per blur level. Layer k shows only
    // what lies at depth z_k or further back, and each layer is drawn over the one before, so
    // every spot ends up with the blur of its own depth. Neighbouring levels differ by a fraction
    // of a pixel, so the steps can't be seen.
    // Each layer is opaque (on the stage's white) so it replaces the one under it rather than adding to it.
    const surf: React.ReactNode[] = [<rect key="bg" x={-50} y={-50} width={width + 100} height={height + 100} fill="#fff" />];
    surf.push(<polygon key="back" points={pts(cam, [[-1, 0, DR], [1, 0, DR], [1, HR, DR], [-1, HR, DR]])} fill={SURF.back} />);
    bandY.slice(1, -1).forEach((y, i) => surf.push(line([-1, y, DR], [1, y, DR], `bg${i}`, SURF.grid, SURF.gridOp * 1.2)));
    surf.push(<polygon key="f" points={pts(cam, [[-1, 0, 0], [1, 0, 0], [1, 0, DR], [-1, 0, DR]])} fill={SURF.floor} />);
    [0.25, 0.5, 0.75].forEach((f) => surf.push(line([-1, 0, f * DR], [1, 0, f * DR], `fl${f}`, SURF.grid, SURF.gridOp * 1.2)));
    if (ceiling) surf.push(<polygon key="c" points={pts(cam, [[-1, HR, 0], [1, HR, 0], [1, HR, DR], [-1, HR, DR]])} fill={SURF.ceil} />);
    walls.forEach((x) => {
      BANDS.forEach((_, i) =>
        surf.push(
          <polygon
            key={`w${x}${i}`}
            points={pts(cam, [[x, bandY[i + 1], 0], [x, bandY[i + 1], DR], [x, bandY[i], DR], [x, bandY[i], 0]])}
            fill={i % 2 ? SURF.sideA : SURF.sideB}
          />
        )
      );
      bandY.slice(1, -1).forEach((y, i) => surf.push(line([x, y, 0], [x, y, DR], `g${x}${i}`, SURF.grid, SURF.gridOp)));
    });
    const corners: [number, number][] = view === 'front' ? [[-1, 0], [1, 0], [-1, HR], [1, HR]] : [[-1, 0], [1, 0], [1, HR], [-1, HR]];
    const inkOp = (X: number, Y: number) => (view === '3d' && Y === HR && !walls.includes(X) && !ceiling ? 0.35 : 1);
    // Ink lines thicken a little as they blur, so the frame stays readable at the back.
    const inkOf = (w: number) => [
      ...corners.map(([X, Y], i) => line([X, Y, 0], [X, Y, DR], `c${i}`, INK, inkOp(X, Y), w)),
      <polygon key="backedge" points={pts(cam, [[-1, 0, DR], [1, 0, DR], [1, HR, DR], [-1, HR, DR]])} fill="none" stroke={INK} strokeWidth={w} strokeLinejoin="round" />,
    ];

    // The part of the room at depth z or further back, a little past its outer edges so blur isn't cut off.
    const m = 0.12;
    const mY = HR * 0.12;
    const behind = (z: number) => {
      const zb = DR + m;
      const q = [pts(cam, [[-1 - m, -mY, DR], [1 + m, -mY, DR], [1 + m, HR + mY, DR], [-1 - m, HR + mY, DR]])];
      q.push(pts(cam, [[-1 - m, 0, z], [1 + m, 0, z], [1 + m, 0, zb], [-1 - m, 0, zb]]));
      if (ceiling) q.push(pts(cam, [[-1 - m, HR, z], [1 + m, HR, z], [1 + m, HR, zb], [-1 - m, HR, zb]]));
      walls.forEach((x) => q.push(pts(cam, [[x, -mY, z], [x, HR + mY, z], [x, HR + mY, zb], [x, -mY, zb]])));
      return q;
    };
    for (let k = 0; k < SL; k++) {
      const z = (k / SL) * DR;
      const bl = blurOf(k);
      const f = bl > 0.05 ? `url(#${uid}-s${k})` : undefined;
      const clip = k ? `url(#${uid}-z${k})` : undefined;
      fills.push(
        <g key={`s${k}`} clipPath={clip}>
          <g filter={f}>
            {surf}
            {inkOf(2.5 + 0.9 * bl)}
          </g>
        </g>
      );
      if (k)
        clips.push(
          <clipPath key={k} id={`${uid}-z${k}`}>
            {behind(z).map((q, i) => (
              <polygon key={i} points={q} />
            ))}
          </clipPath>
        );
    }
    if (view === '3d') {
      edges.push(
        <polygon
          key="front"
          points={pts(cam, [[-1, 0, 0], [1, 0, 0], [1, HR, 0], [-1, HR, 0]])}
          fill="none"
          stroke={INK}
          strokeOpacity={0.35}
          strokeWidth={1.5}
          strokeLinejoin="round"
        />
      );
    }
  }

  // Labels: band names down the left, what each band sounds like down the right.
  const out: React.ReactNode[] = [];
  if (view === 'front') {
    const x0 = P([-1, 0, 0]).x;
    const x1 = P([1, 0, 0]).x;
    BANDS.forEach((b, i) => {
      const y = P([-1, (bandY[i] + bandY[i + 1]) / 2, 0]).y;
      out.push(
        <g key={`bl${i}`}>
          <text x={x0 - 12} y={y - 1} textAnchor="end" fontWeight={700} fontSize={14} fill={INK}>
            {b.name.replace('Lows/Bass', 'Lows')}
          </text>
          <text x={x0 - 12} y={y + 13} textAnchor="end" fontSize={11} fill={MUTED}>
            {b.hz}
          </text>
          <text x={x1 + 12} y={y - 1} fontWeight={700} fontSize={13} fill={INK}>
            {b.good.replace('Presence/Clarity', 'Presence')}
          </text>
          {b.bad && (
            <text x={x1 + 12} y={y + 13} fontSize={11} fill={MUTED}>
              vs. {b.bad.replace('Harshness', 'Harsh')}
            </text>
          )}
        </g>
      );
    });
  } else if (view === '3d') {
    // Band names outside the room's outer vertical edge on the camera's side; pan along the front.
    // From high up, height can't be read, so they fade out on the way to overhead.
    const fromLeft = cam.pos[0] <= 0;
    const X = fromLeft ? -1 : 1;
    const midY = HR / 2;
    const edgeZ = [0, DR].reduce((best, z) => {
      const a = P([X, midY, z]).x;
      const b2 = P([X, midY, best]).x;
      return fromLeft ? (a < b2 ? z : best) : a > b2 ? z : best;
    }, DR);
    const up = (cam.pos[1] - HR * 0.45) / 3.6; // sin(pitch)
    const bandOp = Math.max(0, Math.min(1, (0.93 - up) / 0.12));
    const dx = fromLeft ? -12 : 12;
    const anchor = fromLeft ? 'end' : 'start';
    // Low or high angles squeeze the bands together: drop the Hz line first, then the names.
    const ys = BANDS.map((_, i) => P([X, (bandY[i] + bandY[i + 1]) / 2, edgeZ]).y);
    const gap = Math.min(...ys.slice(1).map((y, i) => Math.abs(y - ys[i])));
    const showHz = gap >= 25;
    if (bandOp > 0.02 && gap >= 13)
      BANDS.forEach((b, i) => {
        const q = P([X, (bandY[i] + bandY[i + 1]) / 2, edgeZ]);
        out.push(
          <g key={`bl${i}`} opacity={bandOp}>
            <text x={q.x + dx} y={q.y} textAnchor={anchor} fontWeight={700} fontSize={12.5} fill={INK}>
              {b.name.replace('Lows/Bass', 'Lows')}
            </text>
            {showHz && (
              <text x={q.x + dx} y={q.y + 12} textAnchor={anchor} fontSize={10.5} fill={MUTED}>
                {b.hz}
              </text>
            )}
          </g>
        );
      });
    ([['Left', -1], ['Center', 0], ['Right', 1]] as [string, number][]).forEach(([t, x]) => {
      const q = P([x * 0.86, 0, 0]);
      out.push(
        <text key={t} x={q.x} y={q.y + 20} textAnchor="middle" fontWeight={600} fontSize={12} fill={INK}>
          {t}
        </text>
      );
    });
  } else {
    labels.forEach((l, i) =>
      out.push(
        <text key={`l${i}`} x={l.x} y={l.y} textAnchor={l.anchor} fontSize={l.size} fontWeight={l.weight >= 600 ? 700 : 500} fill={l.weight >= 600 ? INK : MUTED} fillOpacity={Math.min(1, l.o + 0.15)}>
          {l.text}
        </text>
      )
    );
  }

  return (
    <svg width={width} height={height} className="absolute inset-0 pointer-events-none" style={{ fontFamily: "'Rubik', system-ui, sans-serif" }} aria-hidden>
      <defs>
        {Array.from({ length: SL }, (_, k) => (
          <filter key={k} id={`${uid}-s${k}`} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation={blurOf(k).toFixed(2)} />
          </filter>
        ))}
        {clips}
      </defs>
      {fills}
      {edges}
      {out}
    </svg>
  );
});

// ---------- One sound ----------
export interface TrailStep {
  x: number;
  y: number;
  rx: number;
  ry: number;
  op: number;
  blur: number;
  /** Size relative to the bubble itself. */
  s: number;
}
export interface StickerShape {
  b: SoundBubble;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rot: number;
  depth: number;
  floor: { x: number; y: number; rx: number; ry: number; rot: number } | null;
  trail: TrailStep[];
  /** The bubble as the camera sees it. */
  vol: Volume;
  /** The white shine, on the surface (follows the camera in 3D). */
  shine?: Shine | null;
}

/** Reverb trail: blurred copies of the bubble, growing as they recede toward the back wall. */
export function reverbTrail(cam: Camera, C: Vec3, rx: number, ry: number, reverb: number, view: ViewMode): TrailStep[] {
  if (reverb <= 0) return [];
  const R = reverb / 100;
  const p = cam.project(C);
  const zEnd = Math.min(DR, C[2] + R * (DR - C[2]));
  const n = Math.max(2, Math.round(reverb / 14));
  const out: TrailStep[] = [];
  for (let j = n; j >= 1; j--) {
    const zz = C[2] + ((zEnd - C[2]) * j) / n;
    const q = cam.project([C[0], C[1], zz]);
    const k = q.s / p.s;
    const grow = 1 + (0.32 * j) / n;
    out.push({
      x: q.x,
      y: q.y - (view === 'top' ? 0 : ry * 0.5 * (j / n) * R),
      rx: rx * k * grow,
      ry: ry * k * grow,
      s: k * grow,
      op: 0.34 - (0.18 * j) / n,
      blur: Math.min(8, 2 + Math.round((6 * j) / n)),
    });
  }
  return out;
}

export const StickerSound = React.memo(function StickerSound({
  d,
  dimmed,
  softDim = false,
  selected,
  uid,
  maskId,
}: {
  d: StickerShape;
  dimmed: boolean;
  /** Song stopped: a not-playing sound is half faded (its color shows), not nearly gone. */
  softDim?: boolean;
  selected: boolean;
  uid: string;
  maskId?: string;
}) {
  const { b, vol } = d;
  const { cx, cy, bw, bh } = vol;
  const shadow = d.floor && (
    <ellipse
      cx={d.floor.x}
      cy={d.floor.y}
      rx={d.floor.rx * 0.9}
      ry={Math.max(4, d.floor.ry)}
      transform={`rotate(${d.floor.rot.toFixed(2)} ${d.floor.x.toFixed(1)} ${d.floor.y.toFixed(1)})`}
      fill={INK}
      fillOpacity={dimmed ? 0.03 : 0.2}
      filter={`url(#${uid}-b4)`}
    />
  );
  if (dimmed && softDim) {
    return (
      <g pointerEvents="none">
        {shadow}
        <path d={vol.path} fill={b.color} fillOpacity={0.3} stroke={INK} strokeOpacity={0.5} strokeWidth={1.8} strokeDasharray="6 4" strokeLinejoin="round" />
      </g>
    );
  }
  if (dimmed) {
    return (
      <g pointerEvents="none">
        {shadow}
        <path d={vol.path} fill="#b8bccb" fillOpacity={0.06} stroke="#8d92a6" strokeOpacity={0.28} strokeWidth={1.4} strokeDasharray="5 4" />
      </g>
    );
  }
  const S = b.saturation / 100;
  const seed = hashId(b.id);
  const clipId = `${uid}-clip-${b.id}`;
  const gradId = `${uid}-grad-${b.id}`;
  const shine = d.shine;
  const glow = shine ?? { x: cx - bw * 0.42, y: cy - bh * 0.55 };
  return (
    <g pointerEvents="none" mask={maskId ? `url(#${maskId})` : undefined}>
      <defs>
        <radialGradient
          id={gradId}
          cx={`${Math.round(Math.max(15, Math.min(85, 50 + ((glow.x - cx) / Math.max(1, bw)) * 40)))}%`}
          cy={`${Math.round(Math.max(15, Math.min(85, 50 + ((glow.y - cy) / Math.max(1, bh)) * 40)))}%`}
          r="80%"
        >
          <stop offset="0" stopColor={b.color} stopOpacity={0.74} />
          <stop offset="1" stopColor={b.color} stopOpacity={0.92} />
        </radialGradient>
        <clipPath id={clipId}>
          <path d={vol.path} />
        </clipPath>
      </defs>
      {shadow}
      {d.trail.map((t, i) => (
        <path
          key={i}
          d={vol.path}
          transform={`translate(${t.x.toFixed(1)} ${t.y.toFixed(1)}) scale(${t.s.toFixed(3)}) translate(${(-cx).toFixed(1)} ${(-cy).toFixed(1)})`}
          fill={b.color}
          fillOpacity={t.op}
          filter={`url(#${uid}-b${t.blur})`}
        />
      ))}
      <g filter={d.depth > 70 ? `url(#${uid}-far)` : undefined}>
        <path d={vol.path} fill={`url(#${gradId})`} stroke={INK} strokeWidth={selected ? 4 : 2.2} strokeLinejoin="round" />
        <g clipPath={`url(#${clipId})`}>
          <g fill="none" stroke="#fff" strokeWidth={1.1}>
            {vol.lines.map((l, i) => (
              <path key={i} d={l.d} strokeOpacity={l.op} />
            ))}
          </g>
          {shine && (
            <path d={shine.path} fill="#fff" fillOpacity={shine.op} filter={shine.op < 0.6 ? `url(#${uid}-b2)` : undefined} />
          )}
          {S > 0.04 && (
            <g fill={INK} fillOpacity={0.35}>
              {Array.from({ length: Math.round(12 + S * 40) }, (_, j) => {
                const a = (((Math.sin(j * 12.9898 + seed) * 43758.5453) % 1) + 1) % 1;
                const c = (((Math.sin(j * 78.233 + seed) * 12345.678) % 1) + 1) % 1;
                return <rect key={j} x={cx + (a * 2 - 1) * bw * 0.9} y={cy + (c * 2 - 1) * bh * 0.9} width={2.2} height={2.2} />;
              })}
            </g>
          )}
        </g>

      </g>
    </g>
  );
});

// ---------- Names ----------
export interface LabelSpot {
  /** The name as drawn: shortened (e.g. "E Guit") when the full name doesn't fit. */
  text?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fs: number;
  /** The sound in front whose tint this name takes (it couldn't get clear of it). */
  behind?: string;
  dim: boolean;
}

/**
 * Where each sound's name goes. `order` is the paint order (first = underneath). Playing sounds
 * place first, nearest first; a name whose middle is covered by a playing sound in front moves
 * into the part of its own bubble you can still see; if there's none, it tries just above or
 * below, then keeps its spot and takes on a tint of the sound in front.
 */
/** Shorter names used when a label doesn't fit on its bubble (busy diagrams). */
// Vocals are never shortened ("Vox"), so their names always match the instrument panel.
const SHORT_NAMES: [RegExp, string][] = [
  [/electric guitar/i, 'E Guit'],
  [/acoustic guitar/i, 'A Guit'],
  [/stereo guitar/i, 'Guits'],
  [/electric bass|bass guitar/i, 'Bass'],
  [/upright\/double bass/i, 'Upright'],
  [/808 \/ sub bass/i, '808'],
  [/electric piano/i, 'E Piano'],
  [/brass\/horn section|horn section/i, 'Horns'],
  [/string section/i, 'Strings'],
  [/strings & pads/i, 'Strings'],
  [/synth chords/i, 'Synth'],
  [/synth \(generic\)/i, 'Synth'],
  [/atmosphere pad/i, 'Pad'],
  [/ambient sound/i, 'Ambience'],
  [/tambourine/i, 'Tamb'],
  [/saxophone/i, 'Sax'],
  [/crash\/ride/i, 'Cymbals'],
  [/kick drum/i, 'Kick'],
  [/snare drum/i, 'Snare'],
  [/tom drum/i, 'Tom'],
  [/downlifter fx/i, 'Downlifter'],
  [/riser fx/i, 'Riser'],
  [/percussion/i, 'Perc'],
];
export function shortName(name: string): string {
  let out = name;
  for (const [re, rep] of SHORT_NAMES) out = out.replace(re, rep);
  return out.replace(/\(rhythm\)/i, '(Rhy)');
}

export function placeLabels(order: StickerShape[], isDim: (b: SoundBubble) => boolean, scaleOf: (d: StickerShape) => number): Record<string, LabelSpot> {
  const idx = new Map(order.map((d, i) => [d.b.id, i]));
  const placed: { x: number; y: number; w: number; h: number }[] = [];
  const out: Record<string, LabelSpot> = {};
  // Bounding box first: most points are nowhere near most sounds, and the polygon test is the costly part.
  const inside = (o: StickerShape, x: number, y: number) =>
    Math.abs(x - o.vol.cx) <= o.vol.bw && Math.abs(y - o.vol.cy) <= o.vol.bh && insidePoly(o.vol.hull, x, y);
  const sorted = [...order].sort((a, b) => Number(isDim(a.b)) - Number(isDim(b.b)) || idx.get(b.b.id)! - idx.get(a.b.id)!);
  sorted.forEach((o) => {
    const dim = isDim(o.b);
    const i = idx.get(o.b.id)!;
    const fs = Math.max(11, Math.min(14, 13 * scaleOf(o)));
    const h = fs * 1.7;
    const front = order.filter((q, j) => j > i && !isDim(q.b));
    const ox = o.vol.cx;
    const oy = o.vol.cy;
    const orx = o.vol.bw;
    const ory = o.vol.bh;
    // Find a spot for a label of width w. "ideal" = centred on its own bubble and no wider than it.
    const place = (w: number): { pos: [number, number]; ideal: boolean } => {
      const free = (X: number, Y: number) => !placed.some((p) => Math.abs(p.x - X) < (p.w + w) / 2 + 3 && Math.abs(p.y - Y) < (p.h + h) / 2 + 2);
      const covered = (X: number, Y: number) =>
        front.some((q) => [[X - w / 2, Y], [X + w / 2, Y], [X, Y - h / 2], [X, Y + h / 2], [X, Y]].some(([a, c]) => inside(q, a, c)));
      // Crowded = the label had to move, or it runs well past its bubble into a neighbour.
      const spills = order.some(
        (q) => q !== o && !isDim(q.b) && [[ox - w / 2, oy], [ox + w / 2, oy], [ox - w / 4, oy], [ox + w / 4, oy]].some(([a, c]) => inside(q, a, c))
      );
      const fits = w <= orx * 2 + 6 || !spills;
      if (!dim && covered(ox, oy)) {
        const g: [number, number][] = [];
        for (let a = -8; a <= 8; a++) for (let c = -8; c <= 8; c++) g.push([a / 10, c / 10]);
        g.sort((p, q) => Math.hypot(p[0], p[1]) - Math.hypot(q[0], q[1]));
        for (const [u, v] of g) {
          const X = ox + u * orx;
          const Y = oy + v * ory;
          if (inside(o, X, Y) && !covered(X, Y) && free(X, Y)) return { pos: [X, Y], ideal: false };
        }
      }
      const cand: [number, number][] = [[0, 0], [0, -1], [0, 1], [0, -2], [0, 2], [-0.6, 0], [0.6, 0], [-0.6, -1], [0.6, -1], [-0.6, 1], [0.6, 1]];
      for (const [dx, dy] of cand) {
        const X = ox + dx * w;
        const Y = oy + dy * (h + 3);
        if (free(X, Y)) return { pos: [X, Y], ideal: fits && dx === 0 && dy === 0 && !(!dim && covered(ox, oy)) };
      }
      return { pos: [ox, oy], ideal: false };
    };
    const widthOf = (t: string) => t.length * fs * 0.6 + 16;
    let text = o.b.name;
    let w = widthOf(text);
    const full = place(w);
    let pos = full.pos;
    const short = shortName(o.b.name);
    if (short !== text) {
      if (!full.ideal) {
        text = short;
        w = widthOf(short);
        pos = place(w).pos;
      }
    }
    placed.push({ x: pos[0], y: pos[1], w, h });
    const over = dim
      ? undefined
      : order
          .filter((q, j) => j > i && !isDim(q.b) && inside(q, pos[0], pos[1]))
          .sort((a, b) => idx.get(b.b.id)! - idx.get(a.b.id)!)[0];
    out[o.b.id] = { x: pos[0], y: pos[1], w, h, fs, behind: over?.b.color, dim, text };
  });
  return out;
}

export function StickerLabel({ name, spot, softDim = false }: { name: string; spot: LabelSpot; softDim?: boolean }) {
  const { x, y, w, h, fs, behind } = spot;
  // Stopped: a not-playing name keeps readable text (dashed, lighter pill) instead of fading out.
  const soft = spot.dim && softDim;
  const dim = spot.dim && !softDim;
  const fill = dim ? '#eef0f5' : soft ? '#f6f7fa' : behind ? `color-mix(in srgb, ${behind} 32%, white)` : '#fff';
  return (
    <g opacity={dim ? 0.45 : 1} pointerEvents="none">
      <rect
        x={x - w / 2}
        y={y - h / 2}
        width={w}
        height={h}
        rx={h / 2}
        fill={fill}
        stroke={dim ? '#9aa0b4' : INK}
        strokeOpacity={dim ? 0.35 : soft ? 0.5 : 1}
        strokeWidth={behind ? 1.4 : 1.8}
        strokeDasharray={behind || dim || soft ? '3 2' : undefined}
      />
      <text x={x} y={y + fs * 0.35} textAnchor="middle" fontWeight={700} fontSize={fs} fill={dim ? '#7c8197' : soft ? '#4a4f68' : INK}>
        {spot.text ?? name}
      </text>
    </g>
  );
}
