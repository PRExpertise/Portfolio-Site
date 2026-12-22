// Shared building blocks: palette, materials, geometry merging and small shape helpers.
import * as THREE from 'three';

export const PALETTE = {
  sky: '#eadbc8',        // background + fog (cream-peach haze)
  cabin: '#c8452f',      // cable car body
  cabinDark: '#9e3424',
  roof: '#f3e5cd',       // cabin roof, sills, trims
  trim: '#2f2a26',       // hanger, skirt, trolley plates
  glass: '#46555e',
  steel: '#62676a',      // pylon, portals
  steelDark: '#3d4144',
  cable: '#34302d',
  sand: '#dcc6aa',       // neutral wall colour stops are tinted from
  deck: '#8c6d53',       // platform floor
  lantern: '#ffb35c',
  cityA: '#a99b8c',      // taupe
  cityB: '#9dab95',      // sage
  cloud: '#fff8ee',
};

export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// Small seeded RNG so procedural details stay put between reloads.
export function rng(seed = 1) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const mix = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
export const shade = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();

const matCache = new Map();
/** Flat-shaded Lambert, cached by colour so identical parts share one material. */
export function lambert(color) {
  if (!matCache.has(color)) matCache.set(color, new THREE.MeshLambertMaterial({ color, flatShading: true }));
  return matCache.get(color);
}

export function mat4(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(
    v3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    v3(sx, sy, sz),
  );
}

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UP = v3(0, 1, 0);

/**
 * Merge geometries (each with its own matrix) into one non-indexed geometry: one draw call.
 * If any part carries a colour, the result gets per-vertex colours (white for parts without one).
 */
export function merge(parts) {
  const prepared = parts.map(({ geo, matrix }) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (matrix) g.applyMatrix4(matrix);
    return g;
  });
  const count = prepared.reduce((n, g) => n + g.attributes.position.array.length, 0);
  const pos = new Float32Array(count), nor = new Float32Array(count);
  const tinted = parts.some((p) => p.color);
  const col = tinted ? new Float32Array(count) : null;
  let o = 0;
  prepared.forEach((g, i) => {
    const n = g.attributes.position.array.length;
    pos.set(g.attributes.position.array, o);
    nor.set(g.attributes.normal.array, o);
    if (tinted) {
      const c = parts[i].color ?? WHITE;
      for (let k = o; k < o + n; k += 3) { col[k] = c.r; col[k + 1] = c.g; col[k + 2] = c.b; }
    }
    o += n;
    g.dispose();
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (tinted) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}
const WHITE = new THREE.Color('#ffffff');

let tintedMat = null;
/** Flat-shaded Lambert that takes its colour from the geometry (see Parts.tint). */
export function tintedLambert() {
  return (tintedMat ??= new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
}

/**
 * Collects boxes, beams and arbitrary geometry, then bakes them into a single mesh.
 * Call tint(colour) before parts to colour them; a tinted Parts needs no material in mesh().
 */
export class Parts {
  constructor() { this.list = []; this.col = null; }
  tint(c) { this.col = c == null ? null : new THREE.Color(c); return this; }
  box(x, y, z, w, h, d, ry = 0) {
    this.list.push({ geo: UNIT_BOX, matrix: mat4(x, y, z, 0, ry, 0, w, h, d), color: this.col });
    return this;
  }
  /** A box rotated on all three axes (radians, XYZ order). */
  boxR(x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    this.list.push({ geo: UNIT_BOX, matrix: mat4(x, y, z, rx, ry, rz, w, h, d), color: this.col });
    return this;
  }
  /** A square-section beam from point a to point b. */
  beam(a, b, t = 0.08) {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize());
    const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, v3(t, len, t));
    this.list.push({ geo: UNIT_BOX, matrix: m, color: this.col });
    return this;
  }
  add(geo, matrix) { this.list.push({ geo, matrix, color: this.col }); return this; }
  mesh(material = null, { cast = true, receive = true } = {}) {
    const geo = merge(this.list);
    const m = new THREE.Mesh(geo, material ?? (geo.attributes.color ? tintedLambert() : lambert('#ffffff')));
    m.castShadow = cast;
    m.receiveShadow = receive;
    return m;
  }
}

/** Shared centred outline for flat faces and extruded boxes. */
export function roundedRect(w, d, r) {
  const s = new THREE.Shape();
  const x0 = -w / 2, x1 = w / 2, y0 = -d / 2, y1 = d / 2;
  s.moveTo(x0 + r, y0);
  s.lineTo(x1 - r, y0); s.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x1, y1 - r); s.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false);
  s.lineTo(x0 + r, y1); s.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x0, y0 + r); s.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

export function roundedBox(w, h, d, r, seg = 3) {
  const g = new THREE.ExtrudeGeometry(roundedRect(w, d, r), { depth: h, bevelEnabled: false, curveSegments: seg });
  g.rotateX(-Math.PI / 2); // extrude upward
  g.translate(0, -h / 2, 0);
  return g;
}

let winCanvas = null;
/** Greyscale facade texture (windows + floor bands). Tinted by the material colour. */
export function windowTexture(repeatX, repeatY) {
  if (!winCanvas) {
    winCanvas = document.createElement('canvas');
    winCanvas.width = winCanvas.height = 64;
    const g = winCanvas.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#ece5db'; g.fillRect(0, 58, 64, 6);
    g.fillStyle = '#9d948b'; g.fillRect(19, 16, 26, 32);
    g.fillStyle = '#b9b0a6'; g.fillRect(19, 16, 26, 5);
  }
  const t = new THREE.CanvasTexture(winCanvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.offset.y = Math.ceil(repeatY) - repeatY; // a full window row meets the roofline
  t.anisotropy = 4;
  return t;
}

let glowTex = null;
/** Soft radial glow for lantern halos. */
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}
