// Rooftop 1: The Study Loft (home & education).
//
// createStudyLoft() builds only the room, in its own space:
//   floor top at y = 0, desk wall (wall A) along x = +H, bed + window wall (wall B) along z = +H,
//   open towards −X and −Z, so a camera looking along the room's diagonal sees into the corner.
// makeStudyLoft() sets it on a tan building at a station, turned towards the camera, and adds the
// terrace the cable car glides past, its railing, and a compact steel pylon carrying the cables on.
//
// Every prop is a Box/Cylinder/Cone/Plane primitive. Parts are tinted and merged, so each zone
// is one draw call; only the glowing and textured bits (screen, bulb, timetable) are separate.
import * as THREE from 'three';
import { PALETTE, Parts, mat4, v3, shade, rng, glowTexture } from './kit.js';
import { building, place, ROOF_Y } from './stations.js';

/** The five IGCSE subjects: book spines on the desk, timetable cells, and the card's pills. */
export const SUBJECTS = [
  { label: 'ESL',       color: '#b84a39' },
  { label: 'Maths',     color: '#3e5c7a' },
  { label: 'Physics',   color: '#d3a13b' },
  { label: 'Chemistry', color: '#4e8a80' },
  { label: 'Biology',   color: '#6f8a43' },
];

export const LOFT = {
  plaster: '#f2e9dc',     // interior walls
  oak: '#9a7b5c',         // floor
  walnut: '#5a4231',      // desk, shelf, bed frame, trim
  boards: '#8a6b52',      // overhang planks
  green: '#2a4b38',       // blanket, plant
  greenLight: '#3f6a4f',
  terracotta: '#b84a39',  // rug stripes, pins
  pot: '#b4583e',
  cork: '#b98a5c',
  paper: '#f6ecd5',
  note: '#f1d77e',
  pages: '#f4ecdc',
  bedding: '#efe5d3',
  pillow: '#f5ebdd',
  rug: '#d6c2a0',
  mug: '#c8452f',         // the cable car's red
  lampArm: '#2f2a26',
  lampShade: '#c9853a',
  chairSeat: '#7a5f4a',
  laptop: '#cfc8bd',
  lampLight: '#ffc978',
  lampIntensity: 1.2,     // breathes ±0.05
  lampDistance: 4.5,
  screen: '#fff6e5',
  screenIntensity: 0.4,
  steam: '#fff4e2',
};

// Where the room sits on its rooftop (station space: cable along +Z at x = 0, camera at −X).
export const LOFT_LAYOUT = {
  x: 4.1, z: -1.8,                         // left of the docking point, behind the terrace
  yaw: THREE.MathUtils.degToRad(31),       // both back walls meet the camera at ~45°
  building: { x0: -2.4, x1: 7.6, z0: -5.4, z1: 4.0, roof: '#c4b49f' },
  pylon: { x: 6.95, z: 3.35 },             // far back-right corner
  // Close-up while docked: the camera looks straight down the room's open diagonal into the back
  // corner with a wider lens. Its eye ends up ~1.3 below the cables and just inside the main one,
  // so both cables stay above the frame and the dive in passes well under them; the car is beside
  // and behind the eye, out of frame. distance: eye → aim point; elevation: degrees looking down;
  // the aim point sits aimHeight above the floor, aimBack from the room's centre towards its back
  // corner; fov: vertical degrees (the ride's default is 45).
  shot: { distance: 4.75, elevation: 25, aimHeight: 1.2, aimBack: 0.6, fov: 63 },
};

const H = 2.1;          // half the room's inner width
const WALL_H = 2.3;
const WT = 0.14;        // wall thickness
const DESK = { x: H - 0.36, z: -0.55, w: 1.5, d: 0.68, h: 0.78 }; // centre, width along z, depth along x
const WIN = { x: 0.35, w: 0.85, y0: 1.05, y1: 1.85 };           // window in wall B

/* ───────── Floor, the two back walls (one with a window), trim and the timber overhang ───────── */
function shell() {
  const p = new Parts();
  const full = 2 * H + WT;
  p.tint(LOFT.oak).box(WT / 2, -0.06, WT / 2, full, 0.12, full);
  p.tint(shade(LOFT.oak, 0.82));
  for (let z = -H + 0.3; z < H - 0.05; z += 0.3) p.box(0, 0.002, z, 2 * H, 0.004, 0.012); // plank seams
  p.tint(LOFT.walnut) // fascia along the two open edges
    .box(-H - 0.015, -0.06, WT / 2, 0.03, 0.13, full + 0.03)
    .box(WT / 2 - 0.015, -0.06, -H - 0.015, full + 0.03, 0.13, 0.03);

  p.tint(LOFT.plaster);
  p.box(H + WT / 2, WALL_H / 2, WT / 2, WT, WALL_H, full);           // wall A, runs into the corner
  const bz = H + WT / 2;
  const seg = (xa, xb, ya, yb) => p.box((xa + xb) / 2, (ya + yb) / 2, bz, xb - xa, yb - ya, WT);
  const wl = WIN.x - WIN.w / 2, wr = WIN.x + WIN.w / 2;
  seg(-H, wl, 0, WALL_H);                                             // wall B around the window
  seg(wr, H, 0, WALL_H);
  seg(wl, wr, 0, WIN.y0);
  seg(wl, wr, WIN.y1, WALL_H);

  p.tint(LOFT.walnut);
  p.box(H - 0.012, 0.045, 0, 0.024, 0.09, 2 * H)                      // baseboards
    .box(0, 0.045, H - 0.012, 2 * H, 0.09, 0.024);
  p.box(H + WT / 2, WALL_H + 0.05, WT / 2, WT + 0.06, 0.1, full + 0.06) // top plates
    .box(-0.015, WALL_H + 0.05, bz, 2 * H + 0.03, 0.1, WT + 0.06);
  // Window frame, mullion, transom and a sill that sticks out on the inside.
  const wy = (WIN.y0 + WIN.y1) / 2, wh = WIN.y1 - WIN.y0;
  p.box(WIN.x, WIN.y0 - 0.025, H + (WT - 0.06) / 2, WIN.w + 0.14, 0.05, WT + 0.1)
    .box(WIN.x, WIN.y1 + 0.025, H - 0.01, WIN.w + 0.1, 0.05, 0.05)
    .box(wl - 0.025, wy, H - 0.01, 0.05, wh, 0.05)
    .box(wr + 0.025, wy, H - 0.01, 0.05, wh, 0.05)
    .box(WIN.x, wy, bz, 0.03, wh, 0.03)
    .box(WIN.x, wy + 0.06, bz, WIN.w, 0.03, 0.03);

  // Partial roof: rafters poking out over the room from both walls, planks on top.
  const ry = WALL_H + 0.145, back = H + WT + 0.08, reach = 1.0;
  for (let z = -H + 0.2; z < H - reach + 0.1; z += 0.55) p.box((H - reach + back) / 2, ry, z, back - (H - reach), 0.09, 0.06);
  for (let x = -H + 0.2; x < H - reach - 0.1; x += 0.55) p.box(x, ry, (H - reach + back) / 2, 0.06, 0.09, back - (H - reach));
  p.tint(LOFT.boards);
  const by = WALL_H + 0.215, plank = 0.55;
  p.box((H - plank + back) / 2, by, (-H - 0.05 + back) / 2, back - (H - plank), 0.045, back + H + 0.05)
    .box((-H - 0.05 + H - plank) / 2, by, (H - plank + back) / 2, (H - plank) + H + 0.05, 0.045, back - (H - plank));

  const m = p.mesh();
  m.name = 'shell';
  return m;
}

/* ───────── Zone A: desk, chair, laptop, articulated lamp, mug with steam, five subject books ───────── */
function deskZone() {
  const g = new THREE.Group();
  g.name = 'zone-a-desk';
  const { x, z, w, d, h } = DESK;
  const p = new Parts();

  // Flat woven rug under the desk and chair.
  const rx = 0.95, rw = 1.75, rd = 1.55;
  p.tint(LOFT.rug).box(rx, 0.007, z, rw, 0.014, rd);
  p.tint(LOFT.terracotta).box(rx, 0.008, z - rd / 2 + 0.14, rw, 0.016, 0.09).box(rx, 0.008, z + rd / 2 - 0.14, rw, 0.016, 0.09);
  p.tint(LOFT.green).box(rx, 0.008, z - rd / 2 + 0.26, rw, 0.016, 0.035).box(rx, 0.008, z + rd / 2 - 0.26, rw, 0.016, 0.035);

  // Desk: top, two legs on the left, a drawer pedestal on the right, a back rail between.
  p.tint(LOFT.walnut).box(x, h - 0.025, z, d, 0.05, w);
  const legZ = z - w / 2 + 0.05, pz = z + w / 2 - 0.21, pw = 0.38;
  for (const lx of [x - d / 2 + 0.05, x + d / 2 - 0.05]) p.box(lx, (h - 0.05) / 2, legZ, 0.05, h - 0.05, 0.05);
  p.box(x, (h - 0.05) / 2, pz, d - 0.06, h - 0.05, pw);
  p.box(x + d / 2 - 0.04, h - 0.14, (legZ + pz - pw / 2) / 2, 0.03, 0.16, pz - pw / 2 - legZ);
  const front = x - (d - 0.06) / 2;
  for (const dy of [0.2, 0.47]) {
    p.tint(shade(LOFT.walnut, 1.3)).box(front - 0.006, dy, pz, 0.012, 0.22, pw - 0.06);
    p.tint('#c9a86a').box(front - 0.016, dy + 0.06, pz, 0.012, 0.02, 0.1);
  }

  // Laptop base (the lid is its own group so it can lean back on its hinge).
  const lx = x - 0.12, lz = z - 0.12;
  p.tint(LOFT.laptop).box(lx, h + 0.011, lz, 0.24, 0.022, 0.34);
  p.tint('#a39b90').box(lx - 0.03, h + 0.0225, lz, 0.1, 0.003, 0.27);

  // Mug in the cable car's red, with coffee and a handle.
  const mx = x - 0.2, mz = z + 0.28;
  p.tint(LOFT.mug)
    .add(new THREE.CylinderGeometry(0.05, 0.045, 0.1, 10), mat4(mx, h + 0.05, mz))
    .add(new THREE.TorusGeometry(0.03, 0.009, 4, 8), mat4(mx, h + 0.055, mz + 0.052, 0, Math.PI / 2, 0));
  p.tint('#4a3022').add(new THREE.CylinderGeometry(0.043, 0.043, 0.004, 10), mat4(mx, h + 0.092, mz));

  // Five IGCSE books stacked on the desk corner, spines towards the chair.
  const r = rng(4);
  const bx = x + 0.08, bz = z + 0.55;
  let by = h;
  const books = SUBJECTS.map((s, i) => {
    const p = new Parts();
    const t = 0.042 + (i % 3) * 0.008, yaw = (r() - 0.5) * 0.3;
    const bw = 0.22 - i * 0.008, bd = 0.3 - i * 0.01;
    p.tint(s.color).box(bx, by + t / 2, bz, bw, t, bd, yaw);
    p.tint(LOFT.pages).box(bx + 0.004, by + t / 2, bz, bw - 0.006, t - 0.014, bd + 0.003, yaw);
    by += t;
    const book = p.mesh();
    g.add(book);
    return book;
  });
  g.add(p.mesh());

  // Laptop lid: hinged at the back edge of the base, leaned back, pale screen facing the chair.
  const lid = new THREE.Group();
  lid.position.set(lx + 0.12, h + 0.022, lz);
  lid.rotation.z = -0.28;
  lid.add(new Parts().tint(LOFT.laptop).box(0.007, 0.115, 0, 0.014, 0.23, 0.34).mesh());
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.3, 0.19),
    new THREE.MeshLambertMaterial({ color: '#d8d1c4', emissive: LOFT.screen, emissiveIntensity: LOFT.screenIntensity }),
  );
  screen.position.set(-0.001, 0.12, 0);
  screen.rotation.y = -Math.PI / 2;
  lid.add(screen);
  g.add(lid);

  // Articulated desk lamp: base, two arms, a cone shade aimed at the desk, warm bulb + light.
  const lb = v3(x + 0.14, h, z - 0.58);
  const elbow = v3(lb.x + 0.02, h + 0.44, lb.z + 0.05);
  const head = v3(lb.x - 0.2, h + 0.52, lb.z + 0.2);
  const aim = v3(x - 0.22, h, z - 0.22);
  g.add(new Parts().tint(LOFT.lampArm)
    .add(new THREE.CylinderGeometry(0.08, 0.09, 0.03, 10), mat4(lb.x, h + 0.015, lb.z))
    .beam(v3(lb.x, h + 0.03, lb.z), elbow, 0.028)
    .beam(elbow, head, 0.024)
    .box(elbow.x, elbow.y, elbow.z, 0.05, 0.05, 0.05)
    .box(head.x, head.y, head.z, 0.045, 0.045, 0.045)
    .mesh());
  const dir = aim.clone().sub(head).normalize();
  const shadeMesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.1, 0.16, 10, 1, true),
    new THREE.MeshLambertMaterial({ color: LOFT.lampShade, side: THREE.DoubleSide, flatShading: true }),
  );
  shadeMesh.quaternion.setFromUnitVectors(v3(0, -1, 0), dir); // opening faces the desk
  shadeMesh.position.copy(head).addScaledVector(dir, 0.07);
  shadeMesh.castShadow = true;
  g.add(shadeMesh);
  const bulbAt = head.clone().addScaledVector(dir, 0.12);
  const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.035, 0), new THREE.MeshBasicMaterial({ color: '#ffe3ad' }));
  bulb.position.copy(bulbAt);
  g.add(bulb);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: LOFT.lampLight, transparent: true, opacity: 0.55,
    depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  halo.position.copy(bulbAt);
  halo.scale.setScalar(0.5);
  g.add(halo);
  const light = new THREE.PointLight(LOFT.lampLight, LOFT.lampIntensity, LOFT.lampDistance, 1);
  light.position.copy(bulbAt);
  g.add(light);

  // Desk chair, pulled out and angled towards the open side.
  const chair = new Parts().tint(LOFT.lampArm)
    .add(new THREE.CylinderGeometry(0.025, 0.025, 0.36, 6), mat4(0, 0.24, 0))
    .box(-0.21, 0.58, 0, 0.035, 0.22, 0.05);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    chair.beam(v3(0, 0.06, 0), v3(Math.cos(a) * 0.25, 0.025, Math.sin(a) * 0.25), 0.035);
  }
  chair.tint(LOFT.chairSeat).box(0, 0.45, 0, 0.44, 0.07, 0.44).box(-0.22, 0.8, 0, 0.06, 0.36, 0.42);
  const chairMesh = chair.mesh();
  chairMesh.position.set(0.85, 0, z + 0.08);
  chairMesh.rotation.y = 0.5;
  g.add(chairMesh);

  // Steam: three faint puffs rising from the mug, growing, fading, looping.
  const steamAt = v3(mx, h + 0.11, mz);
  const steam = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.03, 0),
      new THREE.MeshBasicMaterial({ color: LOFT.steam, transparent: true, opacity: 0, depthWrite: false }),
    );
    g.add(m);
    return m;
  });

  function update(t) {
    light.intensity = LOFT.lampIntensity + Math.sin(t * 2.5) * 0.05;
    halo.material.opacity = 0.5 + Math.sin(t * 2.5) * 0.03;
    steam.forEach((m, i) => {
      const k = (t * 0.32 + i / 3) % 1; // 0 → 1, then back to the mug
      m.position.set(
        steamAt.x + Math.sin(t * 1.3 + i * 2.1) * 0.025 * k,
        steamAt.y + k * 0.42,
        steamAt.z + Math.cos(t * 1.1 + i) * 0.02 * k,
      );
      m.scale.setScalar(0.6 + k * 1.4);
      m.material.opacity = 0.38 * Math.sin(Math.PI * k);
    });
  }
  return { group: g, books, steam, light, update };
}

/* ───────── Zone B: corkboard with notes + timetable, floating bookshelf ───────── */
function timetableTexture() {
  const c = document.createElement('canvas');
  c.width = 160; c.height = 120;
  const g = c.getContext('2d');
  g.fillStyle = '#fbf5e8'; g.fillRect(0, 0, 160, 120);
  g.fillStyle = LOFT.walnut; g.fillRect(0, 0, 160, 15);
  const x0 = 20, y0 = 20, cols = 5, rows = 5;
  const cw = (160 - x0 - 4) / cols, rh = (120 - y0 - 4) / rows;
  const week = [[0, 1, 2, 3, 4], [1, 3, 0, 4, 2], [2, 4, 1, 0, 3], [3, 0, 4, 2, 1], [4, 2, 3, 1, 0]];
  for (let rI = 0; rI < rows; rI++) {
    g.fillStyle = LOFT.walnut; g.globalAlpha = 0.7;
    g.fillRect(5, y0 + rI * rh + rh / 2 - 1.5, 10, 3); // time labels
    for (let k = 0; k < cols; k++) {
      if ((rI * 3 + k) % 7 === 5) continue;              // a few free periods
      g.globalAlpha = 0.85;
      g.fillStyle = SUBJECTS[week[rI][k]].color;
      g.fillRect(x0 + k * cw + 2, y0 + rI * rh + 2, cw - 4, rh - 4);
    }
  }
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function studyWall() {
  const g = new THREE.Group();
  g.name = 'zone-b-study-wall';
  const p = new Parts();
  const fx = H; // wall A's inner face

  // Corkboard above the desk: cork panel in a walnut frame.
  const cz = DESK.z, cy = 1.6, cw = 1.25, ch = 0.72;
  p.tint(LOFT.cork).box(fx - 0.015, cy, cz, 0.03, ch, cw);
  p.tint(LOFT.walnut)
    .box(fx - 0.03, cy + ch / 2 + 0.025, cz, 0.06, 0.05, cw + 0.1)
    .box(fx - 0.03, cy - ch / 2 - 0.025, cz, 0.06, 0.05, cw + 0.1)
    .box(fx - 0.03, cy, cz - cw / 2 - 0.025, 0.06, ch, 0.05)
    .box(fx - 0.03, cy, cz + cw / 2 + 0.025, 0.06, ch, 0.05);
  // Tilted cream and yellow notes, each with a pin.
  const notes = [ // dz, dy, width, height, colour, tilt
    [-0.43, 0.13, 0.17, 0.21, LOFT.paper, 0.07],
    [-0.19, -0.1, 0.15, 0.15, LOFT.note, -0.12],
    [-0.45, -0.18, 0.16, 0.12, LOFT.note, 0.05],
    [-0.04, 0.18, 0.13, 0.13, LOFT.paper, -0.08],
    [-0.07, -0.2, 0.12, 0.1, LOFT.paper, 0.1],
  ];
  for (const [dz, dy, nw, nh, c, tilt] of notes) {
    p.tint(c).boxR(fx - 0.033, cy + dy, cz + dz, 0.004, nh, nw, tilt, 0, 0);
    p.tint(LOFT.terracotta).box(fx - 0.04, cy + dy + nh / 2 - 0.025, cz + dz, 0.012, 0.018, 0.018);
  }
  p.tint(LOFT.green).box(fx - 0.04, cy + 0.14, cz + 0.21, 0.012, 0.018, 0.018).box(fx - 0.04, cy + 0.14, cz + 0.51, 0.012, 0.018, 0.018);

  // Floating shelf near the corner: upright books and one leaning against them.
  const s0 = 0.72, s1 = 1.78, sy = 1.62, sd = 0.22, top = sy + 0.0225;
  p.tint(LOFT.walnut)
    .box(fx - sd / 2, sy, (s0 + s1) / 2, sd, 0.045, s1 - s0)
    .box(fx - 0.07, sy - 0.08, s0 + 0.12, 0.12, 0.12, 0.03)
    .box(fx - 0.07, sy - 0.08, s1 - 0.12, 0.12, 0.12, 0.03);
  const upright = [[0.05, 0.25, LOFT.terracotta], [0.04, 0.22, '#3e5c7a'], [0.06, 0.27, '#d9cbb0'],
    [0.045, 0.2, LOFT.green], [0.05, 0.24, '#d3a13b'], [0.035, 0.21, '#6f8a43']];
  let zc = s0 + 0.08;
  for (const [t, hb, c] of upright) {
    p.tint(c).box(fx - 0.1, top + hb / 2, zc + t / 2, 0.16, hb, t);
    zc += t + 0.004;
  }
  const a = 0.38, lh = 0.23, lt = 0.045; // leaning book: its top corner rests on the last upright
  p.tint('#8a5a8c').boxR(fx - 0.1, top + (lh / 2) * Math.cos(a) + (lt / 2) * Math.sin(a), zc + (lh / 2) * Math.sin(a) + (lt / 2) * Math.cos(a), 0.16, lh, lt, -a, 0, 0);
  g.add(p.mesh());

  // Weekly timetable pinned on the right of the corkboard, coloured by subject.
  const tt = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.3), new THREE.MeshLambertMaterial({ map: timetableTexture() }));
  tt.position.set(fx - 0.034, cy + 0.0, cz + 0.36);
  tt.rotation.y = -Math.PI / 2;
  tt.receiveShadow = true;
  g.add(tt);
  return g;
}

/* ───────── Zone C: low bed with a forest-green blanket, potted plant ───────── */
function teenCorner() {
  const g = new THREE.Group();
  g.name = 'zone-c-corner';
  const p = new Parts();

  // Bed along wall B, head in the corner.
  const x0 = H - 1.98, x1 = H - 0.04, z0 = H - 0.97, z1 = H - 0.02;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, L = x1 - x0, W = z1 - z0;
  p.tint(LOFT.walnut).box(cx, 0.2, cz, L, 0.2, W);
  for (const lx of [x0 + 0.05, x1 - 0.05]) for (const lz of [z0 + 0.05, z1 - 0.05]) p.box(lx, 0.05, lz, 0.07, 0.1, 0.07);
  p.box(x1 - 0.025, 0.42, cz, 0.05, 0.64, W + 0.02); // headboard
  p.tint(LOFT.bedding).box(cx - 0.02, 0.38, cz, L - 0.1, 0.16, W - 0.06);
  const bl = 1.3; // blanket over the foot two-thirds, draped over the open side and the foot
  p.tint(LOFT.green)
    .box(x0 + bl / 2, 0.475, cz - 0.01, bl, 0.035, W)
    .box(x0 + bl / 2, 0.38, z0 + 0.005, bl, 0.2, 0.02)
    .box(x0 + 0.005, 0.38, cz, 0.02, 0.2, W);
  p.tint('#e7d9c1').box(x0 + bl + 0.06, 0.477, cz - 0.01, 0.12, 0.03, W - 0.04); // folded sheet
  p.tint(LOFT.pillow).boxR(x1 - 0.24, 0.53, cz, 0.3, 0.12, 0.62, 0, 0.06, 0.14);

  // Woven stripes continue around the blanket's folded edge.
  for (const x of [.28, .36, .49]) p.tint(LOFT.rug)
    .box(x, .495, cz - .01, .035, .006, W)
    .box(x, .387, z0 - .008, .035, .21, .008);

  // Low reading shelf and a framed sunset cut from flat layers of colour.
  p.tint(LOFT.walnut).box(-1.04, .4, 2.04, 1.42, .78, .05);
  for (const x of [-1.73, -.35]) p.box(x, .4, 1.86, .05, .78, .39);
  for (const y of [.08, .42, .79]) p.box(-1.04, y, 1.86, 1.46, .055, .42);
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 8; i++) {
      const x = (row ? -1.62 : -1.17) + i * .105, h = .21 + (i * 7 % 5) * .018;
      const base = .108 + row * .34;
      p.tint(SUBJECTS[(i + row) % SUBJECTS.length].color).box(x, base + h / 2, 1.83, .097, h, .29);
      p.tint(LOFT.pages).box(x, base + .055, 1.682, .07, .018, .01);
    }
  }
  p.tint(LOFT.walnut).box(-1.04, 1.49, 2.065, .95, 1.02, .065);
  p.tint(LOFT.paper).box(-1.04, 1.49, 2.026, .88, .95, .02);
  p.tint(LOFT.pot).box(-1.04, 1.49, 2.01, .73, .8, .02);
  p.tint(LOFT.note).add(new THREE.CylinderGeometry(.16, .16, .016, 24), mat4(-1.13, 1.61, 1.99, Math.PI / 2));
  for (let i = 0; i < 9; i++) {
    const h = .12 + (i * 3 % 7) * .037;
    p.tint(LOFT.green).box(-1.36 + i * .08, 1.09 + h / 2, 1.978, .08, h, .02);
  }

  // Snake plant in a terracotta pot, left of the desk.
  const px = H - 0.3, pz = DESK.z - DESK.w / 2 - 0.3;
  p.tint(LOFT.pot)
    .add(new THREE.CylinderGeometry(0.15, 0.11, 0.28, 8), mat4(px, 0.14, pz))
    .add(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 8), mat4(px, 0.28, pz));
  p.tint('#4a3a2c').add(new THREE.CylinderGeometry(0.14, 0.14, 0.01, 8), mat4(px, 0.3, pz));
  const r = rng(9);
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + r() * 0.4, lean = 0.12 + r() * 0.22, len = 0.42 + r() * 0.24;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(a) * lean, 0, -Math.cos(a) * lean));
    const base = v3(px + Math.cos(a) * 0.05, 0.3, pz + Math.sin(a) * 0.05);
    const c = base.clone().add(v3(0, len / 2, 0).applyQuaternion(q));
    p.tint(k % 2 ? LOFT.greenLight : LOFT.green)
      .add(new THREE.ConeGeometry(0.045, len, 4), new THREE.Matrix4().compose(c, q, v3(1, 1, 0.45)));
  }
  g.add(p.mesh());
  return g;
}

/** The room on its own, floor at y = 0. Returns the group, the desk lamp light and an update(t). */
export function createStudyLoft() {
  const group = new THREE.Group();
  group.name = 'study-loft';
  const desk = deskZone();
  group.add(shell(), desk.group, studyWall(), teenCorner());
  return { group, books: desk.books, lampLight: desk.light, update: desk.update, movers: [...desk.books, ...desk.steam] };
}

/* ───────── Rooftop pieces around the room ───────── */
function terrace(B) {
  const p = new Parts();
  const r = rng(5);
  const xa = B.x0 + 0.22, xb = 0.95, za = B.z0 + 0.22, zb = B.z1 - 0.22;
  const nx = Math.round((xb - xa) / 0.78), nz = Math.round((zb - za) / 0.78);
  const sx = (xb - xa) / nx, sz = (zb - za) / nz;
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    p.tint(shade('#cdc3b5', 0.95 + r() * 0.08))
      .box(xa + (i + 0.5) * sx, ROOF_Y + 0.03, za + (k + 0.5) * sz, sx - 0.05, 0.06, sz - 0.05);
  }
  p.tint(LOFT.walnut).box(xb + 0.05, ROOF_Y + 0.04, (za + zb) / 2, 0.1, 0.08, zb - za); // timber edge
  return p.mesh(null, { cast: false });
}

function railing(B) {
  const p = new Parts().tint(PALETTE.steelDark);
  const y0 = ROOF_Y + 0.42, hgt = 0.5, t = 0.1;
  const run = (a, b) => {
    const n = Math.max(1, Math.round(a.distanceTo(b) / 0.9));
    for (let i = 0; i <= n; i++) {
      const q = a.clone().lerp(b, i / n);
      p.box(q.x, y0 + hgt / 2, q.z, 0.04, hgt, 0.04);
    }
    p.beam(v3(a.x, y0 + hgt, a.z), v3(b.x, y0 + hgt, b.z), 0.045);
    p.beam(v3(a.x, y0 + hgt / 2, a.z), v3(b.x, y0 + hgt / 2, b.z), 0.025);
  };
  // Front edge only: past the building's ends the cable swings towards the front and dips, so a
  // railing along the short ends would sit in the cabin's path.
  const xf = B.x0 + t;
  run(v3(xf, 0, B.z0 + t), v3(xf, 0, B.z1 - t));
  return p.mesh();
}

/**
 * Compact lattice column with a truss arm reaching over both cables. Rope guides hang from the
 * arm: rollers either side of the main cable (the car's trolley passes between them) and a saddle
 * under the return cable. `main` / `back`: where each cable actually crosses the arm (local space);
 * the spline wanders a few centimetres here, so the guides follow it instead of assuming x = 0.
 */
export const GUIDE_GAP = 0.28; // roller centre ↔ main cable; the trolley needs ±0.17 as it yaws past
export function pylon(px, pz, main, back) {
  const p = new Parts();
  const bottom = ROOF_Y + 0.16, top = 1.2, hw = 0.26;
  p.tint(PALETTE.steelDark).box(px, ROOF_Y + 0.08, pz, hw * 2 + 0.34, 0.16, hw * 2 + 0.34);
  p.tint(PALETTE.steel);
  const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const at = (y, sx, sz) => v3(px + sx * hw, y, pz + sz * hw);
  for (const [sx, sz] of C) p.beam(at(bottom, sx, sz), at(top, sx, sz), 0.09);
  const levels = 6;
  for (let l = 0; l < levels; l++) {
    const y0 = bottom + ((top - bottom) * l) / levels, y1 = bottom + ((top - bottom) * (l + 1)) / levels;
    for (let f = 0; f < 4; f++) {
      const [ax, az] = C[f], [bx, bz] = C[(f + 1) % 4];
      p.beam(at(y1, ax, az), at(y1, bx, bz), 0.05);
      p.beam(at(y0, ax, az), at(y1, bx, bz), 0.035);
    }
  }
  p.box(px, top + 0.05, pz, hw * 2 + 0.16, 0.1, hw * 2 + 0.16); // cap

  // Truss arm towards the camera side.
  const xa = px - hw, xb = -0.55, yT = top, yB = top - 0.3, dz = 0.11;
  for (const s of [-1, 1]) {
    p.beam(v3(px + hw, yT, pz + s * dz), v3(xb, yT, pz + s * dz), 0.06);
    p.beam(v3(xa, yB, pz + s * dz), v3(xb, yB, pz + s * dz), 0.06);
    const n = Math.round((xa - xb) / 0.5);
    for (let i = 0; i < n; i++) {
      const x0 = xa - ((xa - xb) * i) / n, x1 = xa - ((xa - xb) * (i + 1)) / n;
      p.beam(v3(x0, yB, pz + s * dz), v3(x1, yT, pz + s * dz), 0.035);
      p.beam(v3(x1, yB, pz + s * dz), v3(x1, yT, pz + s * dz), 0.03);
    }
  }
  p.box(xb, (yT + yB) / 2, pz, 0.06, yT - yB + 0.06, dz * 2 + 0.06);
  p.beam(v3(px - hw, ROOF_Y + 2.4, pz), v3(px - 2.6, yB, pz), 0.07); // knee brace

  // Rope guides.
  p.tint(PALETTE.steelDark);
  const roller = new THREE.CylinderGeometry(0.05, 0.05, 0.14, 8);
  for (const [c, gap] of [[main, GUIDE_GAP], [back, 0.2]]) {
    p.box(c.x, yB - 0.03, pz, gap * 2 + 0.12, 0.05, 0.1);
    for (const s of [-1, 1]) {
      const gx = c.x + s * gap, y0 = c.y - 0.08, y1 = yB - 0.05;
      p.box(gx, (y0 + y1) / 2, pz, 0.04, y1 - y0, 0.08);
      p.add(roller, mat4(gx, c.y, pz));
    }
  }
  p.box(back.x, back.y - 0.075, pz, 0.46, 0.06, 0.12); // saddle under the return cable (no car runs on it)
  return p.mesh();
}

/** Where a cable crosses the plane z = pz near this station, in the station group's local space. */
export function cableCrossing(curve, u0, inv, pz) {
  let best = null;
  for (let u = Math.max(0, u0 - 0.05); u <= Math.min(1, u0 + 0.05); u += 0.0002) {
    const p = curve.getPointAt(u).applyMatrix4(inv);
    if (!best || Math.abs(p.z - pz) < Math.abs(best.z - pz)) best = p;
  }
  return best;
}

/**
 * Rooftop 1, ready to add to the scene: building, terrace, railing, pylon and the loft.
 * `route` + `stop` let the pylon's rope guides sit exactly on the cables.
 */
export function makeStudyLoft(S, heading, { route, stop }, L = LOFT_LAYOUT) {
  const g = new THREE.Group();
  const B = L.building;
  g.add(building({ ...B, seed: 21, clutter: false }));
  g.add(terrace(B), railing(B));
  const loft = createStudyLoft();
  loft.group.position.set(L.x, ROOF_Y + 0.12, L.z);
  loft.group.rotation.y = L.yaw;
  g.add(loft.group);
  place(g, S, heading);
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert(), u0 = route.stationU[stop];
  g.add(pylon(L.pylon.x, L.pylon.z,
    cableCrossing(route.mainCurve, u0, inv, L.pylon.z),
    cableCrossing(route.backCurve, u0, inv, L.pylon.z)));
  g.updateMatrixWorld(true);

  const towardOpenCorner = v3(-1, 0, -1).normalize().applyAxisAngle(v3(0, 1, 0), L.yaw);
  const target = v3(L.x, ROOF_Y + 0.12 + L.shot.aimHeight, L.z).addScaledVector(towardOpenCorner, -L.shot.aimBack);
  const e = THREE.MathUtils.degToRad(L.shot.elevation);
  const eye = target.clone()
    .addScaledVector(towardOpenCorner, L.shot.distance * Math.cos(e))
    .add(v3(0, L.shot.distance * Math.sin(e), 0));
  return {
    group: g, loft, books: loft.books, update: loft.update, movers: loft.movers,
    shot: { eye: g.localToWorld(eye), target: g.localToWorld(target), fov: L.shot.fov },
  };
}
