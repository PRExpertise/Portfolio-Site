// Rooftop stations. Every station group is placed at its cable point and yawed to the cable's
// heading, so in local space: the main cable runs along +Z at x = 0, y = 0, the return cable runs
// at x = +RET, and the camera looks in from −X.
import * as THREE from 'three';
import { PALETTE, Parts, lambert, mat4, v3, shade, rng, windowTexture, glowTexture } from './kit.js';
import { CAR } from './cablecar.js';
import { ROUTE } from './route.js';

const RET = ROUTE.returnOffset;
export const DECK_TOP = CAR.bottom - 0.12; // platform floor, just under a docked cabin
export const ROOF_Y = DECK_TOP - 1.6;      // building roof under the raised platform (keeps the parapet clear of the cabin)
export const FACADE = '#d6ae8a';           // shared tan wall colour, so the skyline reads as one city

/* ───────── Building with a facade texture, parapet and roof clutter ───────── */
/** The four walls of a tower as one draw call: the window repeat is baked into the UVs. */
function towerWalls(w, h, d) {
  const geo = new THREE.BoxGeometry(w, h, d), uv = geo.attributes.uv;
  const ry = h / 2.6, oy = Math.ceil(ry) - ry; // a full window row meets the roofline
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * ((i < 8 ? d : w) / 2.2), uv.getY(i) * ry + oy);
  const I = Array.from(geo.index.array);
  geo.setIndex([...I.slice(0, 12), ...I.slice(24)]); // faces run +X −X +Y −Y +Z −Z; the roof is its own part
  geo.clearGroups();
  return geo;
}

export function building({ x0, x1, z0, z1, wall = FACADE, roof: roofColor, seed, depth = 48, clutter = true }) {
  const g = new THREE.Group();
  const w = x1 - x0, d = z1 - z0;
  const body = new THREE.Mesh(towerWalls(w, depth, d), new THREE.MeshLambertMaterial({ color: wall, map: windowTexture() }));
  body.position.set((x0 + x1) / 2, ROOF_Y - depth / 2, (z0 + z1) / 2);
  body.receiveShadow = true;
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), lambert(roofColor ?? shade(wall, 0.8)));
  roof.position.set((x0 + x1) / 2, ROOF_Y, (z0 + z1) / 2);
  roof.receiveShadow = true;
  g.add(body, roof);

  const t = 0.2, ph = 0.42, py = ROOF_Y + ph / 2;
  g.add(new Parts()
    .box((x0 + x1) / 2, py, z0 + t / 2, w, ph, t)
    .box((x0 + x1) / 2, py, z1 - t / 2, w, ph, t)
    .box(x0 + t / 2, py, (z0 + z1) / 2, t, ph, d)
    .box(x1 - t / 2, py, (z0 + z1) / 2, t, ph, d)
    .mesh(lambert(shade(wall, 1.08))));

  // Clutter on the far strip of the roof, behind the platform.
  const r = rng(seed);
  const cx = x1 - 1.1;
  if (clutter && cx > 4.6) {
    const tz = z0 + 1.4 + r() * (d - 2.8);
    const tank = new Parts();
    for (const [lx, lz] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) tank.box(cx + lx, ROOF_Y + 0.3, tz + lz, 0.08, 0.6, 0.08);
    tank.add(new THREE.CylinderGeometry(0.62, 0.62, 1.1, 9), mat4(cx, ROOF_Y + 1.15, tz));
    tank.add(new THREE.ConeGeometry(0.68, 0.34, 9), mat4(cx, ROOF_Y + 1.87, tz));
    g.add(tank.mesh(lambert('#9a7b60')));
    const az = tz > (z0 + z1) / 2 ? z0 + 1.2 : z1 - 1.2;
    g.add(new Parts()
      .box(cx, ROOF_Y + 0.3, az, 0.9, 0.6, 0.75)
      .box(cx + 0.7, ROOF_Y + 0.45, az + 0.2 * (r() - 0.5), 0.12, 0.9, 0.12) // vent pipe
      .mesh(lambert('#cbc2b6')));
  }
  return g;
}

/* ───────── Raised platform, portal frames and canopy ───────── */
function platform({ z0 = -2.8, z1 = 2.8, canopy }) {
  const g = new THREE.Group();
  const deck = new Parts().box(1.3, (ROOF_Y + DECK_TOP) / 2, (z0 + z1) / 2, 5.8, DECK_TOP - ROOF_Y, z1 - z0);
  g.add(deck.mesh(lambert(PALETTE.deck)));
  g.add(new Parts().box(-1.5, DECK_TOP + 0.02, (z0 + z1) / 2, 0.18, 0.04, z1 - z0).mesh(lambert('#e9c46a'))); // edge line

  const frame = new Parts();
  const top = 0.95;
  for (const z of [z0 + 0.4, z1 - 0.4]) {
    frame.box(-1.45, (DECK_TOP + top) / 2, z, 0.14, top - DECK_TOP, 0.14);
    frame.box(RET + 1.45, (DECK_TOP + top) / 2, z, 0.14, top - DECK_TOP, 0.14);
    frame.box(RET / 2, top, z, RET + 3.04, 0.16, 0.16);
  }
  frame.box(RET + 1.45, DECK_TOP + 0.9, (z0 + z1) / 2, 0.06, 0.06, z1 - z0); // far-side rail
  g.add(frame.mesh(lambert(PALETTE.steel)));
  if (canopy) g.add(new Parts().box(RET / 2, top + 0.16, (z0 + z1) / 2, RET + 3.6, 0.16, z1 - z0 + 0.4).mesh(lambert(canopy)));
  return g;
}

/* ───────── Horizontal bullwheel the rope loops around ───────── */
function bullwheel(drive = false) {
  const g = new THREE.Group();
  const r = RET / 2;
  const rim = new THREE.TorusGeometry(r, 0.09, 5, 28).rotateX(Math.PI / 2);
  const p = new Parts().tint(PALETTE.steelDark).add(rim);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI;
    p.beam(v3(Math.cos(a) * r, 0, Math.sin(a) * r), v3(-Math.cos(a) * r, 0, -Math.sin(a) * r), 0.07);
  }
  p.add(new THREE.CylinderGeometry(0.2, 0.2, 0.3, 8));
  if (drive) {
    p.tint(PALETTE.cabin).add(new THREE.CylinderGeometry(.42, .42, .22, 12));
    p.tint('#e9c46a');
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      p.box(r * Math.sin(a), .085, r * Math.cos(a), .28, .04, .13, a);
    }
  }
  g.add(p.mesh());
  return g;
}

/* ───────── Steel lattice pylon rising out of the haze ───────── */
function latticePylon({ cx, cz, bottom, top, wBottom = 2.4, wTop = 0.7, levels = 12 }) {
  const p = new Parts();
  const corner = (y, sx, sz) => {
    const k = (top - y) / (top - bottom);
    const hw = wTop + (wBottom - wTop) * k;
    return v3(cx + sx * hw, y, cz + sz * hw);
  };
  const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [sx, sz] of C) p.beam(corner(bottom, sx, sz), corner(top, sx, sz), 0.16); // legs
  for (let l = 0; l < levels; l++) {
    const y0 = bottom + ((top - bottom) * l) / levels;
    const y1 = bottom + ((top - bottom) * (l + 1)) / levels;
    for (let f = 0; f < 4; f++) {
      const [ax, az] = C[f], [bx, bz] = C[(f + 1) % 4];
      p.beam(corner(y1, ax, az), corner(y1, bx, bz), 0.08);  // ring
      p.beam(corner(y0, ax, az), corner(y1, bx, bz), 0.06);  // X bracing
      p.beam(corner(y0, bx, bz), corner(y1, ax, az), 0.06);
    }
  }
  p.box(cx, top + 0.06, cz, wTop * 2 + 0.5, 0.12, wTop * 2 + 0.5); // head platform
  p.box(cx, top + 0.25, cz, 0.22, 0.3, 0.22);                        // bullwheel shaft
  return p.mesh(lambert(PALETTE.steel));
}

/* ───────── Hanging lantern with a warm light and halo ───────── */
function lantern() {
  const g = new THREE.Group();
  g.add(new Parts()
    .box(0, -0.1, 0, 0.03, 0.2, 0.03)                                    // hook
    .add(new THREE.ConeGeometry(0.22, 0.16, 4), mat4(0, -0.28, 0, 0, Math.PI / 4, 0)) // cap
    .box(0.13, -0.57, 0.13, 0.03, 0.42, 0.03).box(-0.13, -0.57, 0.13, 0.03, 0.42, 0.03)
    .box(0.13, -0.57, -0.13, 0.03, 0.42, 0.03).box(-0.13, -0.57, -0.13, 0.03, 0.42, 0.03)
    .box(0, -0.8, 0, 0.3, 0.05, 0.3)                                     // base
    .mesh(lambert('#2b2724')));
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.4, 0.24),
    new THREE.MeshStandardMaterial({ color: '#ffd9a0', emissive: PALETTE.lantern, emissiveIntensity: 2.2 }),
  );
  glass.position.y = -0.57;
  g.add(glass);
  const light = new THREE.PointLight(PALETTE.lantern, 9, 11, 1.6);
  light.position.y = -0.57;
  g.add(light);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: PALETTE.lantern, transparent: true, opacity: 0.85,
    depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  halo.position.y = -0.57;
  halo.scale.setScalar(1.9);
  g.add(halo);
  const base = light.intensity;
  return {
    group: g,
    update(t) { // gentle flame flicker
      const n = Math.sin(t * 13.1) * 0.5 + Math.sin(t * 7.3 + 1.7) * 0.3 + Math.sin(t * 23.7) * 0.2;
      light.intensity = base * (0.93 + 0.07 * n);
      halo.material.opacity = 0.78 + 0.07 * n;
    },
  };
}

export function place(group, S, heading) {
  group.position.copy(S);
  group.rotation.y = Math.atan2(heading.x, heading.z);
  return group;
}

// Open drive bay. Leave the near track uncovered so the trolley and hanger stay visible.
function driveBay(wz) {
  const p = new Parts(), gold = '#e9b346', steel = PALETTE.steelDark;
  for (const x of [-1.45, 1.3, RET + 1.45]) {
    p.tint(steel).box(x, .96, 0, .14, .22, 5.8);
    p.tint(gold).box(x, 1.1, 0, .19, .07, 5.8);
    for (let i = 0; i < 6; i++) {
      const z = -.8 * 3 + i * .8;
      p.tint(steel).beam(v3(x, 1.13, z), v3(x, 1.64, z + .4), .08)
        .beam(v3(x, 1.64, z + .4), v3(x, 1.13, z + .8), .08);
    }
    p.box(x, 1.65, 0, .12, .12, 4.96);
  }
  for (const z of [-2.4, 2.4]) {
    p.tint(steel).box(1.3, 1.65, z, 5.62, .12, .12);
    for (const x of [-1.45, 4.05]) {
      p.box(x, 1.31, z, .14, .65, .14);
      p.tint(gold).box(x, DECK_TOP + .33, z, .26, .66, .26);
    }
  }
  // Corrugated service roof over the return line and a ribbed electric motor on the bridge.
  p.tint(PALETTE.steel).box(2.7, 1.76, 0, 3.12, .1, 5.38);
  for (let i = -6; i <= 6; i++) p.box(2.7, 1.83, i * .41, 3.12, .07, .055);
  p.tint(steel).box(1.3, 1.77, -1.52, 1.04, .16, 1.46);
  p.tint(PALETTE.cabin).add(new THREE.CylinderGeometry(.38, .38, 1.23, 12), mat4(1.3, 2.2, -1.52, Math.PI / 2));
  for (let i = 0; i < 6; i++) p.tint(PALETTE.cabinDark)
    .add(new THREE.CylinderGeometry(.42, .42, .055, 12), mat4(1.3, 2.2, -1.94 + .16 * i, Math.PI / 2));
  p.tint(steel).beam(v3(1.3, 2.2, -2.1), v3(1.3, 2.2, wz), .15)
    .beam(v3(1.3, .12, wz), v3(1.3, 2.2, wz), .2);
  p.tint(gold).box(1.3, 2.2, wz, .6, .52, .62);
  // Inspection walkway and handrail beside the wheel.
  p.tint(steel).box(-.62, -.51, wz + 1.45, .87, .13, 3.7);
  for (let i = 0; i < 5; i++) p.tint(gold).box(-1, -.04, wz - .34 + i * .9, .065, .95, .065);
  p.box(-1, .43, wz + 1.46, .075, .075, 3.67);
  // Suspend the platform end from the gantry, clear of the outgoing cable.
  p.tint(steel).beam(v3(-1, -.51, -2.4), v3(-1.45, .95, -2.4), .09)
    .box(-.62, -.61, wz, 1.2, .12, .15);
  for (let i = 0; i < 14; i++) p.tint(i % 2 ? steel : gold)
    .box(-1.61, DECK_TOP - .16, -2.6 + i * .4, .04, .3, .4);
  for (let i = 0; i < 5; i++) p.tint(steel).box(-1.63, DECK_TOP - .94, -2.6 + i * 1.3, .11, 1.25, .12);
  return p.mesh();
}

/** Station 0: rooftop platform, lattice pylon carrying the bullwheel, and a warm lantern. */
export function makeDeparture(S, heading) {
  const g = new THREE.Group();
  g.add(building({ x0: -2.6, x1: 6.6, z0: -3.5, z1: 3.5, seed: 3 }));
  g.add(platform({}));
  const wz = -ROUTE.leadIn;
  g.add(latticePylon({ cx: RET / 2, cz: wz, bottom: -36, top: -0.42 }));
  g.add(driveBay(wz));
  const wheel = bullwheel(true);
  wheel.position.set(RET / 2, 0, wz);
  g.add(wheel);
  const lamp = lantern();
  lamp.group.position.set(-2.15, 0.62, -2.4);
  g.add(lamp.group);
  g.add(new Parts().box(-1.8, 0.66, -2.4, 0.72, 0.06, 0.06).mesh(lambert('#2b2724'))); // lantern bracket
  return { group: place(g, S, heading), wheel, lamp, movers: [wheel] };
}

/** Placeholder rooftops: the shared tan block with a platform whose canopy carries the stop's colour. */
export function makeRooftop(S, heading, color, { seed = 1, last = false } = {}) {
  const g = new THREE.Group();
  g.add(building({ x0: -2.6, x1: 6.6, z0: -3.5, z1: last ? 6.8 : 3.5, seed }));
  g.add(platform({ canopy: color }));
  let wheel = null;
  if (last) { // end of the line: the rope turns around a second bullwheel
    const z = ROUTE.tail;
    g.add(new Parts()
      .box(RET / 2 - 0.5, (ROOF_Y - 0.2) / 2, z, 0.16, -ROOF_Y - 0.2, 0.16)
      .box(RET / 2 + 0.5, (ROOF_Y - 0.2) / 2, z, 0.16, -ROOF_Y - 0.2, 0.16)
      .box(RET / 2, -0.22, z, 1.4, 0.1, 0.5)
      .mesh(lambert(PALETTE.steel)));
    wheel = bullwheel();
    wheel.position.set(RET / 2, 0, z);
    g.add(wheel);
  }
  return { group: place(g, S, heading), wheel, movers: wheel ? [wheel] : [] };
}
