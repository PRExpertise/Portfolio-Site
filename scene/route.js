// The ropeway: station positions, the sagging cable curves, and the stop → curve mapping.
import * as THREE from 'three';
import { PALETTE } from './kit.js';

// Cable height at each station (0 = departure). The car docks exactly at these points.
export const STATIONS = [
  [0, 14, 0],
  [26, 16.5, -6],
  [52, 13.5, 3],
  [79, 17, -5],
  [105, 14.5, 4],
  [131, 17.5, -3],
  [157, 15.5, 5],
].map((p) => new THREE.Vector3(...p));

export const ROUTE = {
  flat: 3.6,          // cable runs level this far either side of a station (through the platform)
  sagRatio: 0.07,     // catenary dip = this × horizontal span between platforms
  spanSag: { 4: 0.09 }, // deeper dip on single spans, keyed by the station they leave (4 → the climb to the tower)
  returnOffset: 2.6,  // gap to the parallel return cable
  leadIn: 5.5,        // departure pylon / bullwheel sits this far behind station 0
  tail: 5,            // end bullwheel sits this far past the last station
  cableRadius: 0.045,
};

const horiz = (v) => new THREE.Vector3(v.x, 0, v.z).normalize();
/** Horizontal side vector for a heading. The return cable runs on the opposite (far) side. */
export const sideOf = (f) => new THREE.Vector3(-f.z, 0, f.x);

/** `park[i]`: how far (world units along the cable) short of station i the car stops, e.g. to hold
 *  it just before a rooftop instead of docking on it. 0 (the default) docks at the station. */
export function buildRoute(stations = STATIONS, cfg = ROUTE, { park = [] } = {}) {
  const n = stations.length;
  const spanDir = (i) => horiz(new THREE.Vector3().subVectors(stations[i + 1], stations[i]));
  const headings = stations.map((_, i) => {
    if (i === 0) return spanDir(0);
    if (i === n - 1) return spanDir(n - 2);
    return spanDir(i - 1).add(spanDir(i)).normalize();
  });

  const main = [], back = [], stationIndex = [];
  const push = (p, f) => {
    main.push(p.clone());
    back.push(p.clone().addScaledVector(sideOf(f), -cfg.returnOffset));
  };

  push(stations[0].clone().addScaledVector(headings[0], -cfg.leadIn), headings[0]);
  for (let i = 0; i < n; i++) {
    const S = stations[i], f = headings[i];
    push(S.clone().addScaledVector(f, -cfg.flat), f);
    push(S.clone().addScaledVector(f, -cfg.flat / 2), f);
    stationIndex.push(main.length);
    push(S, f);
    push(S.clone().addScaledVector(f, cfg.flat / 2), f);
    push(S.clone().addScaledVector(f, cfg.flat), f);
    if (i === n - 1) break;
    // Catenary: three points on a parabola between this platform's exit and the next one's entry.
    const A = S.clone().addScaledVector(f, cfg.flat);
    const B = stations[i + 1].clone().addScaledVector(headings[i + 1], -cfg.flat);
    const sag = (cfg.spanSag?.[i] ?? cfg.sagRatio) * Math.hypot(B.x - A.x, B.z - A.z);
    for (const s of [0.25, 0.5, 0.75]) {
      const p = A.clone().lerp(B, s);
      p.y -= 4 * sag * s * (1 - s);
      push(p, spanDir(i));
    }
  }
  push(stations[n - 1].clone().addScaledVector(headings[n - 1], cfg.tail), headings[n - 1]);

  const DIV = 4000;
  const mainCurve = new THREE.CatmullRomCurve3(main, false, 'centripetal');
  const backCurve = new THREE.CatmullRomCurve3(back, false, 'centripetal');
  mainCurve.arcLengthDivisions = DIV;
  const lengths = mainCurve.getLengths(DIV);
  const length = lengths[DIV];
  const stationU = stationIndex.map((j) => lengths[Math.round((j / (main.length - 1)) * DIV)] / length);

  // Where the car stops for each stop: the station itself, or `park[i]` short of it.
  const stopU = stationU.map((u, i) => u - (park[i] ?? 0) / length);

  /** Fractional stop index (0 … n-1) → arc-length parameter u on the main cable. */
  const uAt = (p) => {
    const i = Math.min(Math.max(Math.floor(p), 0), n - 2);
    const f = Math.min(Math.max(p - i, 0), 1);
    return stopU[i] + (stopU[i + 1] - stopU[i]) * f;
  };
  /** Cable length (world units) covered by one stop of progress at p. */
  const unitsPerStop = (p) => {
    const i = Math.min(Math.max(Math.floor(p), 0), n - 2);
    return (stopU[i + 1] - stopU[i]) * length;
  };

  return { mainCurve, backCurve, stationU, stopU, headings, length, uAt, unitsPerStop };
}

/** Both ropes. Cut into lengths along the ride, so only the stretch on screen is drawn. */
export function makeCables(route) {
  const SEG = 640, SIDES = 5, CUTS = 8; // ~0.3 units per segment: the sag bends less than 0.001 within one
  const mat = new THREE.MeshLambertMaterial({ color: PALETTE.cable });
  const g = new THREE.Group();
  for (const c of [route.mainCurve, route.backCurve]) {
    const tube = new THREE.TubeGeometry(c, SEG, ROUTE.cableRadius, SIDES, false);
    const pos = tube.attributes.position, per = tube.index.count / CUTS;
    for (let k = 0; k < CUTS; k++) {
      const part = new THREE.BufferGeometry();
      part.setAttribute('position', pos);
      part.setAttribute('normal', tube.attributes.normal);
      part.setIndex(new THREE.BufferAttribute(tube.index.array.slice(k * per, (k + 1) * per), 1));
      const ring = (SIDES + 1) * (SEG / CUTS), box = new THREE.Box3(), p = new THREE.Vector3();
      for (let i = k * ring; i < (k + 1) * ring + SIDES + 1; i++) box.expandByPoint(p.fromBufferAttribute(pos, i));
      part.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      g.add(new THREE.Mesh(part, mat));
    }
  }
  return g;
}
