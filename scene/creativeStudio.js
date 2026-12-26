// Rooftop 2: The Creative Studio (video, 3D, design, sound, pitching), on the next tower along the cable.
//
// Station space, as for every rooftop: the main cable runs along +Z at x = 0, the camera looks in
// from −X (the front), +Z is screen right. The roof splits into four parts:
//   front strip (x < walkway)  concrete walkway the cable car docks beside, kept clear
//   back-left                  the pavilion: an asymmetric pitched roof on exposed timber trusses, its
//                              long front slope glazed in pale-cream skylight panels (one propped open
//                              over the desk), a board back wall and a slatted left gable. Inside:
//                              Zone A, the edit & audio desk, and Zone B, the Blender + Affinity corner
//   front-right                Zone C, a round timber stage with the MUN lectern, facing the car
//   back-right corner          the steel pylon carrying both cables (the Study Loft's design)
// Past ±3.6 of the stop the cable swings towards the back, so the pavilion starts well behind it.
//
// Motion (update): the editing timeline's playhead sweeps four bars of the soundtrack (78 BPM) and locks
// to the track while it plays; the Blender mesh turns and hovers; the speaker cones pump with the
// track's low end (a gentle sine if the browser gives no audio data) and rest when it is paused.
import * as THREE from 'three';
import { PALETTE, Parts, mat4, v3, shade, rng, glowTexture, clamp } from './kit.js';
import { building, place, ROOF_Y } from './stations.js';
import { pylon, cableCrossing } from './studyLoft.js';

/** Folio's brand palette (from the Folio ad's DESIGN.md): the easel poster, the chair, the placard ink. */
export const FOLIO = {
  moss: '#35422d', clay: '#694737', straw: '#b9b28b',
  paper: '#eee6d6', sheet: '#f5eddf', ink: '#29251d',
};

export const STUDIO = {
  timber: '#a9805a',      // trusses, posts, easel
  timberDark: '#6d4c35',  // ridge, glazing bars, fascia
  deck: '#b8936b',        // studio floor
  board: '#7d5d45',       // back wall cladding
  slat: '#8c6748',        // left gable slats
  roofing: '#5e4636',     // back roof slope
  walnut: '#5a4231',      // desk, shelf
  espresso: '#3b2a20',    // lectern, speaker cabinets
  glass: '#fbf1dc',       // skylight panes: pale cream
  glassOpacity: 0.28,
  brass: '#c39a55',       // speaker cones, knobs
  keysWhite: '#f3ead8',
  keysDark: '#3a2a20',
  concrete: '#c4bdb1',    // walkway pavers
  stageTop: '#a67c52',
  stageRug: '#b84a39',    // the cable car family red
  screenGlow: '#ffe6c0',
  bias: '#ffb866',        // warm glow behind the monitor
  spot: '#ffd9a0',        // stage light
  blender: '#e87d0d',     // the one "selected" vertex
};

/** Card pills. Each dot matches its prop: first timeline clip, selected vertex, poster moss, brass cones, stage rug. */
export const STUDIO_SKILLS = [
  { label: 'Video Editing', color: '#e0a14a' },
  { label: 'Blender',       color: STUDIO.blender },
  { label: 'Affinity',      color: FOLIO.moss },
  { label: 'GarageBand',    color: STUDIO.brass },
  { label: 'MUN (UNSC)',    color: STUDIO.stageRug },
];

/** The soundtrack's tempo: the timeline shows four bars and its playhead keeps time with the track. */
export const TRACK = { bpm: 78, beatsPerBar: 4, barsShown: 4 };

export const STUDIO_LAYOUT = {
  building: { x0: -2.4, x1: 7.8, z0: -5.2, z1: 4.4, roof: '#c9baa5' },
  walkway: 1.25,                                     // concrete from the front edge to here: the car's side
  deck: { x0: 1.5, x1: 7.45, z0: -4.95, z1: 0.95, h: 0.14 },
  pavilion: { x: 4.9, z: -2.0 },                     // centre of the pavilion (it spans 4.9 × 5.6)
  stage: { x: 3.15, z: 2.7 },
  pylon: { x: 7.1, z: 3.6 },
  // Close-up (station space; y is height above the roof). The car stops short of this roof (`park`
  // on its stop in main.js), so nothing sits between the camera and the studio. A side-on view from
  // off the front edge, just under the cables: it looks straight into the pavilion's open front, the
  // glazed roof from above, with the stage and pylon to the right. The parked car is out of frame.
  // On phones the card covers the bottom half, so the shot backs off further from the front edge,
  // drops a little and uses a wider lens to take in the pavilion and the stage.
  shot: {
    eye: [-4.7, 2.75, -0.2], target: [4.6, 1.07, -0.45], fov: 49,
    portrait: { eye: [-8.3, 3.2, 0.3], target: [4.2, 0.38, -0.18], fov: 69 },
  },
};

/* ───────── Pavilion geometry (its own space: floor at y = 0, front at −X, left at −Z) ───────── */
const PAV = { D: 4.9, W: 5.6, ridgeX: 0.95, eave: 2.45, ridge: 3.6, back: 2.8, bays: 6 };
const XF = -PAV.D / 2, XB = PAV.D / 2;
const SF = (PAV.ridge - PAV.eave) / (PAV.ridgeX - XF);   // front slope, rise per unit x
const SB = (PAV.back - PAV.ridge) / (XB - PAV.ridgeX);   // back slope (negative)
const roofAt = (x) => (x <= PAV.ridgeX ? PAV.eave + (x - XF) * SF : PAV.ridge + (x - PAV.ridgeX) * SB);
const rafterZ = (i) => -PAV.W / 2 + 0.06 + (i * (PAV.W - 0.12)) / PAV.bays;
const DESK = { x: XB - 0.12 - 0.38, z: 0.3, w: 2.1, d: 0.76, h: 0.76 };
const HATCH_BAY = 3; // the skylight pane propped open over the desk

/** A box from (ax, ay) to (bx, by) in the XY plane at depth z: long along the line, h across it, d along z. */
function plank(p, ax, ay, bx, by, z, h, d, lift = 0) {
  const a = Math.atan2(by - ay, bx - ax);
  return p.boxR((ax + bx) / 2 - Math.sin(a) * lift, (ay + by) / 2 + Math.cos(a) * lift, z,
    Math.hypot(bx - ax, by - ay), h, d, 0, 0, a);
}

let glassMat = null;
const skylightGlass = () => (glassMat ??= new THREE.MeshLambertMaterial({
  color: STUDIO.glass, emissive: '#3b3324', transparent: true, opacity: STUDIO.glassOpacity,
  depthWrite: false, side: THREE.DoubleSide,
}));

function pavilionShell() {
  const p = new Parts();
  const { W } = PAV;

  // A video camera aimed across the deck at the lectern.
  const x = -1.3, z = 1.98;
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3;
    const foot = v3(x + .52 * Math.cos(a), .03, z + .52 * Math.sin(a));
    p.tint(FOLIO.ink).beam(foot, v3(x, 1.17, z), .052)
      .box(foot.x, .04, foot.z, .09, .08, .09);
  }
  p.tint(FOLIO.ink).box(x, 1.2, z, .25, .14, .24)
    .box(x, 1.45, z, .32, .34, .49).box(x, 1.74, z, .07, .07, .38)
    .box(x, 1.67, z + .11, .065, .14, .065);
  p.tint(STUDIO.brass).box(x, 1.28, z, .3, .04, .31);
  for (const [offset, radius, color] of [[.3, .12, FOLIO.ink], [.39, .13, STUDIO.stageRug], [.48, .16, FOLIO.ink]]) {
    p.tint(color).add(new THREE.CylinderGeometry(radius, radius, .1, 10), mat4(x, 1.46, z + offset, Math.PI / 2));
  }
  p.tint(FOLIO.sheet).box(x - .165, 1.46, z - .05, .02, .13, .2);
  // Absorber panels beside the mixing desk.
  for (let i = 0; i < 5; i++) p.tint(i % 2 ? STUDIO.espresso : FOLIO.moss)
    .box(XB - .09, 1.35, 1.63 + i * .225, .12, 1.68, .18);

  // Back wall: vertical boards, battens on the inside face.
  p.tint(STUDIO.board).box(XB + 0.05, PAV.back / 2, 0, 0.1, PAV.back, W + 0.1);
  p.tint(shade(STUDIO.board, 0.8));
  for (let z = -W / 2 + 0.22; z < W / 2 - 0.1; z += 0.3) p.box(XB - 0.012, PAV.back / 2, z, 0.025, PAV.back, 0.045);

  // Left gable: slats up to the roof line, so the low sun throws stripes across the floor.
  p.tint(STUDIO.slat);
  for (let x = XF + 0.12; x < XB - 0.04; x += 0.16) {
    const h = roofAt(x) - 0.07;
    p.box(x, h / 2, -W / 2, 0.07, h, 0.045);
  }
  p.box(0, 0.05, -W / 2, PAV.D, 0.1, 0.08);

  // Two corner posts and a deep glulam beam: the front stays open from end to end.
  p.tint(STUDIO.timber);
  for (const z of [-W / 2 + 0.06, W / 2 - 0.06]) p.box(XF + 0.06, (PAV.eave - 0.2) / 2, z, 0.12, PAV.eave - 0.2, 0.12);
  p.box(XB - 0.06, PAV.back / 2, W / 2 - 0.06, 0.12, PAV.back, 0.12);
  p.box(XF + 0.06, PAV.eave - 0.13, 0, 0.13, 0.24, W + 0.14);

  // Trusses: a long front rafter and a short steep back one, collar ties on every other pair.
  const over = 0.38, tipF = v3(XF - over, PAV.eave - over * SF), tipB = v3(XB + 0.32, PAV.back + 0.32 * SB);
  for (let i = 0; i <= PAV.bays; i++) {
    const z = rafterZ(i);
    p.beam(v3(tipF.x, tipF.y, z), v3(PAV.ridgeX, PAV.ridge, z), 0.09);
    p.beam(v3(PAV.ridgeX, PAV.ridge, z), v3(tipB.x, tipB.y, z), 0.09);
    if (i % 2 === 0) {
      const hc = 3.0, xa = XF + (hc - PAV.eave) / SF, xb = PAV.ridgeX + (hc - PAV.ridge) / SB;
      p.box((xa + xb) / 2, hc, z, xb - xa, 0.08, 0.06);
    }
  }

  p.tint(STUDIO.timberDark);
  p.box(PAV.ridgeX, PAV.ridge + 0.04, 0, 0.13, 0.15, W + 0.3);                   // ridge beam
  p.box(tipF.x - 0.02, tipF.y + 0.03, 0, 0.05, 0.16, W + 0.22);                  // front fascia
  for (const z of [-W / 2 - 0.02, W / 2 + 0.02]) {                               // barge boards
    plank(p, tipF.x, tipF.y, PAV.ridgeX, PAV.ridge, z, 0.17, 0.05, 0.03);
    plank(p, PAV.ridgeX, PAV.ridge, tipB.x, tipB.y, z, 0.17, 0.05, 0.03);
  }
  // Glazing bar across the middle of the front slope, flashing along its top.
  const mid = (s) => v3(XF + (PAV.ridgeX - XF) * s, PAV.eave + (PAV.ridge - PAV.eave) * s);
  const gb = mid(0.5);
  plank(p, gb.x - 0.03, gb.y - 0.03 * SF, gb.x + 0.03, gb.y + 0.03 * SF, 0, 0.05, W - 0.1, 0.06);

  // Back slope: solid roofing with standing seams.
  p.tint(STUDIO.roofing);
  plank(p, PAV.ridgeX, PAV.ridge, tipB.x, tipB.y, 0, 0.05, W + 0.12, 0.07);
  p.tint(shade(STUDIO.roofing, 1.25));
  for (let z = -W / 2 + 0.25; z < W / 2 - 0.1; z += 0.42) plank(p, PAV.ridgeX + 0.05, PAV.ridge + 0.05 * SB, tipB.x, tipB.y, z, 0.03, 0.025, 0.105);

  const m = p.mesh();
  m.name = 'pavilion-shell';
  return m;
}

/** Front-slope glass (one draw call) plus the pane propped open over the desk, on its stay. */
function skylight() {
  const g = new THREE.Group();
  const glass = new Parts();
  const fx = XF, fy = PAV.eave, rx = PAV.ridgeX, ry = PAV.ridge;
  const L = Math.hypot(rx - fx, ry - fy), th = Math.atan2(ry - fy, rx - fx);
  const nx = -Math.sin(th), ny = Math.cos(th), lift = 0.06;
  const at = (s) => v3(fx + (rx - fx) * s + nx * lift, fy + (ry - fy) * s + ny * lift);
  for (let i = 0; i < PAV.bays; i++) {
    const z0 = rafterZ(i) + 0.045, z1 = rafterZ(i + 1) - 0.045, zc = (z0 + z1) / 2;
    for (const [s0, s1] of [[0.02, 0.493], [0.507, 0.985]]) {
      if (i === HATCH_BAY && s0 > 0.5) continue;
      const c = at((s0 + s1) / 2);
      glass.boxR(c.x, c.y, zc, (s1 - s0) * L, 0.016, z1 - z0, 0, 0, th);
    }
  }
  const gm = glass.mesh(skylightGlass(), { cast: false, receive: false });
  gm.name = 'skylight-glass';
  gm.renderOrder = 2;
  g.add(gm);

  // The open hatch: hinged at its top edge, lifted ~24° on a thin steel stay.
  const z0 = rafterZ(HATCH_BAY) + 0.045, z1 = rafterZ(HATCH_BAY + 1) - 0.045, zc = (z0 + z1) / 2, wz = z1 - z0;
  const Lh = (0.985 - 0.507) * L, open = 0.42;
  const hinge = at(0.985);
  const hatch = new THREE.Group();
  hatch.position.set(hinge.x, hinge.y, zc);
  hatch.rotation.z = th - open;
  const pane = new THREE.Mesh(new THREE.BoxGeometry(Lh, 0.016, wz), skylightGlass());
  pane.position.x = -Lh / 2;
  pane.renderOrder = 2;
  hatch.add(pane);
  hatch.add(new Parts().tint(STUDIO.timberDark)
    .box(-Lh / 2, 0.01, -wz / 2 + 0.02, Lh, 0.04, 0.04).box(-Lh / 2, 0.01, wz / 2 - 0.02, Lh, 0.04, 0.04)
    .box(-Lh + 0.02, 0.01, 0, 0.04, 0.04, wz).box(-0.02, 0.01, 0, 0.04, 0.04, wz)
    .mesh());
  g.add(hatch);
  const a = th - open, lower = v3(hinge.x - Lh * Math.cos(a), hinge.y - Lh * Math.sin(a), z0 + 0.03);
  const base = at(0.6);
  g.add(new Parts().tint(PALETTE.steelDark).beam(v3(base.x, base.y - 0.02, z0 + 0.03), lower, 0.018).mesh());
  return g;
}

/* ───────── Zone A screen: an editing timeline drawn on a canvas; the playhead is a separate line ───────── */
const SCR = { w: 1024, h: 388 };
const TLX = [96, 1010];                                        // timeline lanes, px
const ROWS = { ruler: [192, 206], v2: [210, 234], v1: [238, 276], a1: [282, 326], a2: [330, 364] };
const VIEW = { x: 372, y: 14, w: 280, h: 158 };                // program monitor
/** The edit on the timeline: five clips; the viewer shows a frame of whichever one is under the playhead. */
const CLIPS = [
  { from: 0.0,  to: 0.21, color: '#e0a14a', shot: 'skyline' },
  { from: 0.21, to: 0.4,  color: PALETTE.cabin, shot: 'car' },
  { from: 0.4,  to: 0.62, color: FOLIO.moss, shot: 'folio' },
  { from: 0.62, to: 0.81, color: '#3f8f97', shot: 'mesh' },
  { from: 0.81, to: 1.0,  color: '#8a5a8c', shot: 'title' },
];
const tlX = (f) => TLX[0] + f * (TLX[1] - TLX[0]);

function rr(g, x, y, w, h, r) {
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h);
  g.fill();
}

function drawStatic(g) {
  g.fillStyle = '#1b1714'; g.fillRect(0, 0, SCR.w, SCR.h);
  // Media bin, viewer frame, inspector.
  g.fillStyle = '#25201c'; rr(g, 12, 14, 344, 158, 6); rr(g, 668, 14, 344, 158, 6);
  CLIPS.concat(CLIPS[0]).forEach((c, i) => {
    const x = 26 + (i % 3) * 108, y = 26 + Math.floor(i / 3) * 72;
    g.globalAlpha = 0.85; g.fillStyle = c.color; rr(g, x, y, 96, 52, 4);
    g.globalAlpha = 1; g.fillStyle = '#4a4038'; g.fillRect(x, y + 58, 40 + (i * 13) % 40, 5);
  });
  const r = rng(12);
  for (let k = 0; k < 6; k++) {
    g.fillStyle = '#4a4038'; g.fillRect(684, 32 + k * 22, 70 + r() * 60, 6);
    g.fillStyle = '#3a322b'; g.fillRect(830, 34 + k * 22, 166, 3);
    g.fillStyle = '#e9dcc4'; g.beginPath(); g.arc(840 + r() * 150, 35.5 + k * 22, 4.5, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = '#26201c'; g.fillRect(0, 178, SCR.w, 10);
  for (let k = 0; k < 7; k++) { g.fillStyle = k === 2 ? '#e0a14a' : '#5a5048'; g.fillRect(14 + k * 16, 181, 8, 4); }

  // Track headers and lanes.
  const lanes = [['v2', '#e9dcc4'], ['v1', '#e0a14a'], ['a1', FOLIO.straw], ['a2', '#5fa8a0']];
  for (const [k, c] of lanes) {
    const [y0, y1] = ROWS[k];
    g.fillStyle = '#2a241f'; g.fillRect(12, y0, 78, y1 - y0);
    g.fillStyle = c; g.fillRect(20, y0 + (y1 - y0) / 2 - 3, 6, 6);
    g.fillStyle = '#4a4038'; g.fillRect(32, y0 + (y1 - y0) / 2 - 2, 34, 4);
    g.fillStyle = '#211c18'; g.fillRect(TLX[0], y0, TLX[1] - TLX[0], y1 - y0);
  }
  // Ruler: four bars of four beats.
  const beats = TRACK.barsShown * TRACK.beatsPerBar;
  g.fillStyle = '#8a7d70';
  for (let b = 0; b <= beats; b++) {
    const h = b % TRACK.beatsPerBar === 0 ? 13 : 5;
    g.fillRect(tlX(b / beats) - 0.75, ROWS.ruler[1] - h, 1.5, h);
  }

  // V1: the edit. V2: two title cards.
  const clip = ([y0, y1], f0, f1, col) => {
    const x = tlX(f0) + 1.5, w = tlX(f1) - tlX(f0) - 3;
    g.fillStyle = col; rr(g, x, y0 + 2, w, y1 - y0 - 4, 4);
    g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x, y0 + 2, w, 7);
    return [x, w];
  };
  CLIPS.forEach((c) => {
    const [x] = clip(ROWS.v1, c.from, c.to, c.color);
    g.fillStyle = 'rgba(255,248,236,.35)';
    for (let k = 0; k < 3; k++) g.fillRect(x + 4 + k * 22, ROWS.v1[0] + 12, 18, 20);
  });
  clip(ROWS.v2, 0.03, 0.17, '#e9dcc4');
  clip(ROWS.v2, 0.84, 0.97, '#e9dcc4');

  // A1: the soundtrack, its waveform peaking on each beat. A2: a whoosh on every cut.
  const [ay0, ay1] = ROWS.a1, amid = (ay0 + ay1) / 2;
  g.fillStyle = '#3d3a2a'; rr(g, tlX(0) + 1.5, ay0 + 2, TLX[1] - TLX[0] - 3, ay1 - ay0 - 4, 4);
  g.fillStyle = '#d6cfa6';
  const wr = rng(31);
  for (let x = TLX[0] + 4; x < TLX[1] - 4; x += 3) {
    const beat = ((x - TLX[0]) / (TLX[1] - TLX[0])) * beats;
    const env = 0.35 + 0.65 * Math.exp(-(beat % 1) * 3.2);
    const h = (ay1 - ay0 - 10) * 0.5 * env * (0.6 + wr() * 0.4);
    g.fillRect(x, amid - h, 2, h * 2);
  }
  for (const f of [0.21, 0.4, 0.62, 0.81]) {
    const [x, w] = clip(ROWS.a2, f - 0.035, f + 0.035, '#2f5552');
    g.fillStyle = '#8fd0c6';
    for (let k = 0; k < w - 6; k += 3) {
      const h = 9 * Math.sin((k / (w - 6)) * Math.PI);
      g.fillRect(x + 3 + k, (ROWS.a2[0] + ROWS.a2[1]) / 2 - h, 2, h * 2);
    }
  }
}

function drawViewer(g, i) {
  const { x, y, w, h } = VIEW, c = CLIPS[i];
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  const text = (s, font, col, ty) => { g.fillStyle = col; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x + w / 2, ty); };
  if (c.shot === 'skyline') {
    const sky = g.createLinearGradient(0, y, 0, y + h);
    sky.addColorStop(0, '#f2c48f'); sky.addColorStop(1, '#eadbc8');
    g.fillStyle = sky; g.fillRect(x, y, w, h);
    g.fillStyle = '#f9e6bd'; g.beginPath(); g.arc(x + 196, y + 56, 22, 0, Math.PI * 2); g.fill();
    const r = rng(5);
    for (let bx = x - 6; bx < x + w; bx += 30 + r() * 18) {
      const bh = 40 + r() * 70, bw = 24 + r() * 16;
      g.fillStyle = '#d6ae8a'; g.fillRect(bx, y + h - bh, bw, bh);
      g.fillStyle = '#8f7360';
      for (let wy = y + h - bh + 8; wy < y + h - 6; wy += 12) for (let wx = bx + 5; wx < bx + bw - 5; wx += 9) g.fillRect(wx, wy, 4, 6);
    }
  } else if (c.shot === 'car') {
    g.fillStyle = '#eadbc8'; g.fillRect(x, y, w, h);
    g.strokeStyle = PALETTE.cable; g.lineWidth = 2;
    g.beginPath(); g.moveTo(x, y + 34); g.quadraticCurveTo(x + w / 2, y + 62, x + w, y + 40); g.stroke();
    g.beginPath(); g.moveTo(x + 140, y + 48); g.lineTo(x + 140, y + 74); g.stroke();
    g.fillStyle = PALETTE.roof; rr(g, x + 110, y + 72, 60, 10, 4);
    g.fillStyle = PALETTE.glass; g.fillRect(x + 114, y + 82, 52, 18);
    g.fillStyle = PALETTE.cabin; rr(g, x + 112, y + 100, 56, 26, 5);
  } else if (c.shot === 'folio') {
    g.fillStyle = FOLIO.moss; g.fillRect(x, y, w, h);
    text('Folio', 'bold 44px Georgia, serif', FOLIO.sheet, y + h / 2 - 6);
    g.fillStyle = FOLIO.straw; g.fillRect(x + w / 2 - 28, y + h / 2 + 26, 56, 3);
  } else if (c.shot === 'mesh') {
    g.fillStyle = '#2b2b2b'; g.fillRect(x, y, w, h);
    const cx = x + w / 2, cy = y + h / 2, R = 52;
    const pts = [...Array(6)].map((_, k) => [cx + R * Math.cos(k * Math.PI / 3 + Math.PI / 6), cy + R * Math.sin(k * Math.PI / 3 + Math.PI / 6)]);
    g.strokeStyle = '#e9dcc4'; g.lineWidth = 1.6; g.beginPath();
    pts.forEach(([px, py], k) => { const [qx, qy] = pts[(k + 1) % 6]; g.moveTo(px, py); g.lineTo(qx, qy); g.moveTo(px, py); g.lineTo(cx, cy); if (k % 2 === 0) { const [sx, sy] = pts[(k + 2) % 6]; g.moveTo(px, py); g.lineTo(sx, sy); } });
    g.stroke();
    g.fillStyle = STUDIO.blender; g.beginPath(); g.arc(pts[0][0], pts[0][1], 4, 0, Math.PI * 2); g.fill();
  } else {
    g.fillStyle = '#8a5a8c'; g.fillRect(x, y, w, h);
    text('Rooftops', 'bold 34px system-ui, sans-serif', '#fbf1e4', y + h / 2 - 8);
    text('composed in GarageBand', '13px system-ui, sans-serif', 'rgba(251,241,228,.8)', y + h / 2 + 22);
  }
  g.restore();
  g.strokeStyle = '#3a322b'; g.lineWidth = 2; g.strokeRect(x - 1, y - 1, w + 2, h + 2);
}

function screenCanvas() {
  const c = document.createElement('canvas');
  c.width = SCR.w; c.height = SCR.h;
  const g = c.getContext('2d');
  drawStatic(g);
  drawViewer(g, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  let shown = 0;
  return {
    tex,
    show(i) { if (i === shown) return; shown = i; drawViewer(g, i); tex.needsUpdate = true; },
  };
}

/** A plane bent around a vertical axis, keeping its arc length; the edges come towards the viewer (+Z). */
function curvedPlane(w, h, R, seg = 28) {
  const geo = new THREE.PlaneGeometry(w, h, seg, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const a = pos.getX(i) / R;
    pos.setX(i, R * Math.sin(a));
    pos.setZ(i, R * (1 - Math.cos(a)));
  }
  geo.computeVertexNormals();
  return geo;
}

/* ───────── Zone A: walnut desk, curved ultrawide, MIDI keyboard, studio monitors, chair ───────── */
const MON = { w: 1.06, h: 0.4, R: 1.5, lift: 0.2 };

function speaker(side) {
  const g = new THREE.Group();
  g.add(new Parts().tint(STUDIO.espresso).box(0, 0.18, 0, 0.22, 0.36, 0.25)
    .tint(shade(STUDIO.espresso, 1.35)).box(0, 0.18, 0.126, 0.2, 0.34, 0.004)
    .tint('#2a2420').box(0, -0.015, 0, 0.2, 0.03, 0.22)                         // isolation pad
    .add(new THREE.TorusGeometry(0.074, 0.009, 5, 18), mat4(0, 0.13, 0.128 + 0.07 * 0.35))
    .add(new THREE.TorusGeometry(0.034, 0.006, 5, 14), mat4(0, 0.285, 0.128 + 0.03 * 0.35))
    .mesh());
  const brass = new THREE.MeshPhongMaterial({ color: STUDIO.brass, specular: '#6e5a37', shininess: 60, flatShading: true, side: THREE.DoubleSide });
  // Shallow brass cones standing proud of the baffle, mouth out, so they read from across the room.
  const cone = (r, y) => {
    const c = new THREE.Group();
    c.position.set(0, y, 0.128 + r * 0.175);
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, r * 0.35, 16, 1, true), brass);
    m.rotation.x = -Math.PI / 2;                 // tip into the cabinet, mouth facing out
    const cap = new THREE.Mesh(new THREE.SphereGeometry(r * 0.3, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), brass);
    cap.rotation.x = Math.PI / 2;
    cap.position.z = -r * 0.1;
    c.add(m, cap);
    g.add(c);
    return c;
  };
  const woofer = cone(0.07, 0.13), tweeter = cone(0.03, 0.285);
  g.rotation.y = -Math.PI / 2 - side * 0.36;      // toed in towards the chair
  return { group: g, woofer, tweeter };
}

function editDesk() {
  const g = new THREE.Group();
  g.name = 'zone-a-edit-desk';
  const { x, z, w, d, h } = DESK;
  const p = new Parts();

  // Jute rug with moss bands under the desk and chair.
  const rx = x - 0.55;
  p.tint('#cdb68e').box(rx, 0.006, z, 1.7, 0.012, 2.4);
  p.tint(FOLIO.moss).box(rx, 0.007, z - 1.05, 1.7, 0.014, 0.08).box(rx, 0.007, z + 1.05, 1.7, 0.014, 0.08);

  // Desk: thick walnut top on two slab legs, a modesty panel behind.
  p.tint(STUDIO.walnut).box(x, h - 0.03, z, d, 0.06, w);
  for (const s of [-1, 1]) p.box(x, (h - 0.06) / 2, z + s * (w / 2 - 0.05), d - 0.06, h - 0.06, 0.06);
  p.tint(shade(STUDIO.walnut, 0.8)).box(x + d / 2 - 0.08, h - 0.26, z, 0.03, 0.3, w - 0.14);

  // Compact MIDI keyboard: two octaves, cream and dark-brown keys, pads and brass knobs behind.
  const kx = x - 0.17, kz = z - 0.04, kt = h + 0.05;
  p.tint(STUDIO.keysDark).box(kx, h + 0.025, kz, 0.25, 0.05, 0.62);
  const keyW = 0.56 / 15;
  for (let k = 0; k < 15; k++) p.tint(STUDIO.keysWhite).box(kx - 0.06, kt + 0.006, kz - 0.28 + keyW * (k + 0.5), 0.12, 0.012, keyW - 0.004);
  for (let k = 0; k < 14; k++) {
    if ([2, 6, 9, 13].includes(k)) continue;
    p.tint(STUDIO.keysDark).box(kx - 0.035, kt + 0.017, kz - 0.28 + keyW * (k + 1), 0.07, 0.014, keyW * 0.55);
  }
  const pads = [FOLIO.straw, '#e0a14a', FOLIO.moss, STUDIO.stageRug];
  for (let k = 0; k < 8; k++) p.tint(pads[k % 4]).box(kx + 0.06, kt + 0.006, kz - 0.25 + (k % 4) * 0.05, 0.04, 0.012, 0.04);
  for (let k = 0; k < 4; k++) p.tint(STUDIO.brass).add(new THREE.CylinderGeometry(0.011, 0.011, 0.02, 8), mat4(kx + 0.06, kt + 0.01, kz + 0.06 + k * 0.05));

  // Pen tablet and stylus on the right; headphones on a stand at the left end.
  p.tint('#2b2724').box(x - 0.13, h + 0.006, z + 0.6, 0.24, 0.012, 0.34);
  p.tint('#3d3833').box(x - 0.13, h + 0.0125, z + 0.6, 0.18, 0.002, 0.26);
  p.tint(FOLIO.ink).beam(v3(x - 0.2, h + 0.02, z + 0.5), v3(x - 0.06, h + 0.02, z + 0.62), 0.012);
  const hx = x - 0.05, hz = z - 0.86;
  p.tint(STUDIO.espresso).add(new THREE.CylinderGeometry(0.06, 0.07, 0.02, 10), mat4(hx, h + 0.01, hz)).box(hx, h + 0.16, hz, 0.025, 0.3, 0.025);
  p.tint('#2a2420').add(new THREE.TorusGeometry(0.085, 0.013, 6, 14, Math.PI), mat4(hx, h + 0.24, hz, 0, Math.PI / 2, 0));
  for (const s of [-1, 1]) p.add(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 12), mat4(hx, h + 0.22, hz + s * 0.088, Math.PI / 2, 0, 0));

  // Back wall: a shelf (clapperboard, camera, small plant) and a pinned storyboard of the edit.
  const wx = XB - 0.005, sx = XB - 0.11, sy = 1.55;
  p.tint(STUDIO.walnut).box(sx, sy, z, 0.2, 0.035, 1.9);
  for (const s of [-0.7, 0.7]) p.box(XB - 0.04, sy - 0.07, z + s, 0.06, 0.1, 0.03);
  const cz = z - 0.55, ct = sy + 0.0175;
  p.tint('#26211e').boxR(sx, ct + 0.07, cz, 0.02, 0.13, 0.19, 0.12, 0, 0);
  for (let k = 0; k < 5; k++) p.tint(k % 2 ? '#26211e' : '#efe6d6').boxR(sx, ct + 0.15, cz - 0.08 + k * 0.04, 0.022, 0.03, 0.04, 0.12, 0, -0.35);
  p.tint('#2f2b28').box(sx, ct + 0.05, z + 0.1, 0.12, 0.1, 0.15)
    .add(new THREE.CylinderGeometry(0.035, 0.04, 0.07, 10), mat4(sx - 0.09, ct + 0.05, z + 0.1, 0, 0, Math.PI / 2))
    .box(sx, ct + 0.115, z + 0.05, 0.05, 0.03, 0.04);
  p.tint('#b4583e').add(new THREE.CylinderGeometry(0.05, 0.04, 0.09, 8), mat4(sx, ct + 0.045, z + 0.65));
  p.tint('#3f6a4f');
  const pr = rng(8);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2, lean = 0.35 + pr() * 0.3;
    p.add(new THREE.ConeGeometry(0.03, 0.16, 4), mat4(sx + Math.cos(a) * 0.03, ct + 0.15, z + 0.65 + Math.sin(a) * 0.03, Math.sin(a) * lean, 0, -Math.cos(a) * lean, 1, 1, 0.5));
  }
  CLIPS.forEach((c, k) => {
    const zz = z - 0.66 + k * 0.33;
    p.tint('#f4ecdc').box(wx - 0.004, 2.12, zz, 0.006, 0.2, 0.27);
    p.tint(c.color).box(wx - 0.008, 2.15, zz, 0.004, 0.1, 0.22);
    p.tint('#bfb3a0').box(wx - 0.008, 2.06, zz - 0.04, 0.004, 0.012, 0.14);
    p.tint(STUDIO.stageRug).box(wx - 0.012, 2.205, zz, 0.008, 0.02, 0.02);
  });

  // Record crate on the floor at the desk's right end.
  const rcx = x - 0.12, rcz = z + 1.42;
  p.tint(STUDIO.timber).box(rcx, 0.17, rcz - 0.17, 0.36, 0.34, 0.02).box(rcx, 0.17, rcz + 0.17, 0.36, 0.34, 0.02)
    .box(rcx - 0.17, 0.12, rcz, 0.02, 0.24, 0.32).box(rcx + 0.17, 0.12, rcz, 0.02, 0.24, 0.32).box(rcx, 0.01, rcz, 0.36, 0.02, 0.36);
  [FOLIO.straw, FOLIO.moss, '#e9dcc4', FOLIO.clay, '#3e5c7a', '#e0a14a'].forEach((c, k) => {
    p.tint(c).boxR(rcx - 0.12 + k * 0.045, 0.19, rcz, 0.01, 0.3, 0.3, 0, 0, -0.12 + k * 0.03);
  });

  // Chair: walnut frame, Folio moss cushions, pushed back from the desk.
  const chair = new Parts().tint(STUDIO.walnut);
  for (const sx2 of [-1, 1]) for (const sz of [-1, 1]) chair.beam(v3(sx2 * 0.17, 0.43, sz * 0.17), v3(sx2 * 0.23, 0, sz * 0.23), 0.04);
  for (const sz of [-1, 1]) chair.beam(v3(-0.19, 0.43, sz * 0.18), v3(-0.25, 0.88, sz * 0.19), 0.035);
  chair.box(0, 0.43, 0, 0.42, 0.04, 0.42);
  chair.tint(FOLIO.moss).box(0.01, 0.48, 0, 0.42, 0.07, 0.42).boxR(-0.23, 0.7, 0, 0.06, 0.3, 0.4, 0, 0, 0.14);
  const chairMesh = chair.mesh();
  chairMesh.position.set(x - 0.86, 0, z - 0.12);
  chairMesh.rotation.y = 0.35;
  g.add(p.mesh(), chairMesh);

  // Curved ultrawide on its stand, screen towards the chair, tilted back a touch.
  const mon = new THREE.Group();
  mon.position.set(x + 0.14, h, z);
  mon.rotation.y = -Math.PI / 2;
  g.add(mon);
  mon.add(new Parts().tint('#2a2420')
    .box(0, 0.01, -0.07, 0.34, 0.02, 0.2)
    .box(0, MON.lift / 2 + 0.1, -0.09, 0.06, MON.lift + 0.2, 0.03)
    .mesh());
  const head = new THREE.Group();
  head.position.set(0, MON.lift + MON.h / 2, 0);
  head.rotation.x = -0.07;
  mon.add(head);
  const scr = screenCanvas();
  const screen = new THREE.Mesh(curvedPlane(MON.w, MON.h, MON.R), new THREE.MeshBasicMaterial({ map: scr.tex, color: '#f2ece2' }));
  head.add(screen);
  const bezel = new THREE.Mesh(curvedPlane(MON.w + 0.024, MON.h + 0.024, MON.R), new THREE.MeshLambertMaterial({ color: '#151210', side: THREE.DoubleSide }));
  bezel.position.z = -0.004;
  const shell = new THREE.Mesh(curvedPlane(MON.w + 0.02, MON.h + 0.02, MON.R), new THREE.MeshLambertMaterial({ color: '#2a2420', side: THREE.DoubleSide }));
  shell.position.z = -0.03;
  shell.castShadow = true;
  head.add(bezel, shell);

  // Playhead: a bright cream line (with a little head on the ruler) that follows the curve.
  const tlTop = ROWS.ruler[0], tlBot = ROWS.a2[1];
  const toY = (py) => MON.h / 2 - (py / SCR.h) * MON.h;
  const playhead = new THREE.Group();
  const phMat = new THREE.MeshBasicMaterial({ color: '#fff6e2' });
  const line = new THREE.Mesh(new THREE.PlaneGeometry(0.0042, toY(tlTop) - toY(tlBot)), phMat);
  line.position.y = (toY(tlTop) + toY(tlBot)) / 2;
  const tip = new THREE.Mesh(new THREE.PlaneGeometry(0.016, 0.014), phMat);
  tip.position.y = toY(tlTop) + 0.004;
  playhead.add(line, tip);
  head.add(playhead);
  const placePlayhead = (f) => {
    const a = ((tlX(f) / SCR.w - 0.5) * MON.w) / MON.R;
    playhead.position.set(MON.R * Math.sin(a) - Math.sin(a) * 0.003, 0, MON.R * (1 - Math.cos(a)) + Math.cos(a) * 0.003);
    playhead.rotation.y = -a;
  };

  // Screen glow on the desk and a warm bias light on the wall behind.
  const glow = new THREE.PointLight(STUDIO.screenGlow, 0.9, 2.8, 1.3);
  glow.position.set(0, 0, 0.4);
  head.add(glow);
  const bias = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color: STUDIO.bias, transparent: true, opacity: 0.6,
    depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  bias.position.set(0, 0.02, -0.16);
  bias.scale.set(2.3, 1.15, 1);
  head.add(bias);

  const speakers = [-1, 1].map((s) => {
    const sp = speaker(s);
    sp.group.position.set(x + 0.1, h + 0.03, z + s * 0.79);
    g.add(sp.group);
    return sp;
  });

  return { group: g, scr, placePlayhead, playhead, speakers };
}

/* ───────── Zone B: Blender mesh on a plinth, Affinity poster on a drafting easel ───────── */
function posterTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 640;
  const g = c.getContext('2d');
  g.fillStyle = FOLIO.sheet; g.fillRect(0, 0, 512, 640);
  g.strokeStyle = 'rgba(41,37,29,.14)'; g.lineWidth = 1.5;
  for (let k = 1; k < 6; k++) { g.beginPath(); g.moveTo(40 + k * 72, 40); g.lineTo(40 + k * 72, 540); g.stroke(); }
  g.fillStyle = FOLIO.straw; g.beginPath(); g.moveTo(286, 60); g.lineTo(472, 60); g.lineTo(472, 246); g.fill();
  g.fillStyle = FOLIO.moss; g.beginPath(); g.arc(206, 262, 148, 0, Math.PI * 2); g.fill();
  g.save(); g.beginPath(); g.rect(256, 300, 216, 240); g.clip();
  g.fillStyle = FOLIO.clay; g.beginPath(); g.arc(472, 540, 216, 0, Math.PI * 2); g.fill();
  g.restore();
  g.fillStyle = FOLIO.paper; g.beginPath(); g.arc(206, 262, 52, 0, Math.PI * 2); g.fill();
  // A selected Bézier path with its handles: work in progress in a vector editor.
  g.strokeStyle = FOLIO.ink; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(64, 470); g.bezierCurveTo(170, 330, 320, 590, 452, 420); g.stroke();
  g.lineWidth = 2;
  for (const [ax, ay, hx, hy] of [[64, 470, 170, 330], [452, 420, 320, 590]]) {
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(hx, hy); g.stroke();
    g.fillStyle = FOLIO.sheet; g.fillRect(ax - 9, ay - 9, 18, 18); g.strokeRect(ax - 9, ay - 9, 18, 18);
    g.fillStyle = FOLIO.ink; g.beginPath(); g.arc(hx, hy, 7, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = FOLIO.ink; g.font = 'bold 46px Georgia, serif'; g.textBaseline = 'alphabetic';
  g.fillText('FOLIO', 40, 604);
  g.fillStyle = FOLIO.clay; g.fillRect(40, 616, 64, 4);
  g.font = '18px system-ui, sans-serif'; g.fillStyle = 'rgba(41,37,29,.7)'; g.textAlign = 'right';
  g.fillText('2026', 472, 604);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function icosahedronCage(r) {
  const pos = new THREE.IcosahedronGeometry(r, 0).attributes.position;
  const verts = [], edges = new Set(), key = (v) => v.toArray().map((n) => n.toFixed(3)).join();
  const id = (v) => { const k = key(v); let i = verts.findIndex((u) => key(u) === k); if (i < 0) { i = verts.length; verts.push(v); } return i; };
  for (let t = 0; t < pos.count; t += 3) {
    const ids = [0, 1, 2].map((k) => id(new THREE.Vector3().fromBufferAttribute(pos, t + k)));
    for (let k = 0; k < 3; k++) { const a = ids[k], b = ids[(k + 1) % 3]; edges.add(a < b ? `${a}-${b}` : `${b}-${a}`); }
  }
  const p = new Parts().tint('#2a2420');
  for (const e of edges) { const [a, b] = e.split('-').map(Number); p.beam(verts[a], verts[b], 0.011); }
  verts.forEach((v, i) => p.tint(i === 0 ? STUDIO.blender : '#1e1a17').box(v.x, v.y, v.z, 0.032, 0.032, 0.032));
  return p.mesh();
}

const PLINTH = { x: 0.72, z: -1.42, h: 0.98, hover: 0.42 };
const EASEL = { x: -0.95, z: -1.72, yaw: -0.12 };

function makerCorner() {
  const g = new THREE.Group();
  g.name = 'zone-b-blender-affinity';
  const p = new Parts();

  // Plinth: cream column on an espresso foot, walnut cap.
  const { x, z, h } = PLINTH;
  p.tint(STUDIO.espresso).box(x, 0.03, z, 0.46, 0.06, 0.46);
  p.tint(FOLIO.sheet).box(x, 0.06 + (h - 0.09) / 2, z, 0.4, h - 0.09, 0.4);
  p.tint(STUDIO.walnut).box(x, h - 0.015, z, 0.44, 0.03, 0.44);

  // Fiddle-leaf fig in the back-left corner.
  const fx = 1.55, fz = -2.35;
  p.tint('#b4583e').add(new THREE.CylinderGeometry(0.2, 0.15, 0.36, 9), mat4(fx, 0.18, fz));
  p.tint(STUDIO.walnut).beam(v3(fx, 0.3, fz), v3(fx + 0.04, 1.45, fz + 0.02), 0.035);
  const lr = rng(17);
  for (let k = 0; k < 11; k++) {
    const y = 0.75 + k * 0.075, a = k * 2.4;
    p.tint(k % 3 ? '#3f6a4f' : '#2a4b38').add(new THREE.SphereGeometry(0.11, 6, 4),
      mat4(fx + Math.cos(a) * 0.17, y + lr() * 0.05, fz + Math.sin(a) * 0.17, lr(), a, 0.5, 1, 0.22, 0.7));
  }
  g.add(p.mesh());

  // The Blender mesh: solid cream core in a dark wire cage, one vertex selected in orange.
  const mesh = new THREE.Group();
  mesh.position.set(x, h + PLINTH.hover, z);
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 0), new THREE.MeshLambertMaterial({ color: '#f2e8d5', flatShading: true }));
  core.castShadow = true;
  mesh.add(core, icosahedronCage(0.22));
  g.add(mesh);

  // Drafting easel turned towards the front, holding the framed Folio poster.
  const e = new THREE.Group();
  e.position.set(EASEL.x, 0, EASEL.z);
  e.rotation.y = -Math.PI / 2 + EASEL.yaw;           // built facing +Z: ends up facing the front (−X)
  const ep = new Parts().tint(STUDIO.timber);
  for (const s of [-1, 1]) ep.beam(v3(s * 0.34, 0, 0.16), v3(s * 0.07, 1.78, -0.02), 0.045);
  ep.beam(v3(0, 0, -0.58), v3(0, 1.62, -0.06), 0.04);
  ep.beam(v3(0, 0.62, 0.11), v3(0, 1.9, -0.03), 0.045);
  ep.box(0, 0.7, 0.13, 0.86, 0.045, 0.12).box(0, 0.73, 0.18, 0.86, 0.04, 0.02);
  ep.box(0, 1.66, 0.075, 0.2, 0.05, 0.08);
  const pw = 0.66, ph = 0.82, py = 0.73 + ph / 2 + 0.02, tilt = -0.09;
  ep.tint(STUDIO.walnut)
    .boxR(0, py + (ph / 2 + 0.02) * Math.cos(tilt), 0.1 - (ph / 2) * Math.sin(tilt), pw + 0.08, 0.04, 0.04, tilt, 0, 0)
    .boxR(0, py - (ph / 2 + 0.02) * Math.cos(tilt), 0.1 + (ph / 2) * Math.sin(tilt), pw + 0.08, 0.04, 0.04, tilt, 0, 0)
    .boxR(-pw / 2 - 0.02, py, 0.1, 0.04, ph + 0.08, 0.04, tilt, 0, 0)
    .boxR(pw / 2 + 0.02, py, 0.1, 0.04, ph + 0.08, 0.04, tilt, 0, 0)
    .boxR(0, py, 0.08, pw, ph, 0.015, tilt, 0, 0);
  e.add(ep.mesh());
  const poster = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshLambertMaterial({ map: posterTexture() }));
  poster.position.set(0, py, 0.09 + 0.012);
  poster.rotation.x = tilt;
  poster.receiveShadow = true;
  e.add(poster);
  g.add(e);

  return { group: g, mesh };
}

/** The pavilion on its own (floor at y = 0): shell, skylight and the two indoor zones. */
export function createStudio() {
  const group = new THREE.Group();
  group.name = 'creative-studio';
  const desk = editDesk(), corner = makerCorner();
  group.add(pavilionShell(), skylight(), desk.group, corner.group);
  return { group, desk, corner };
}

/* ───────── Rooftop pieces: deck, walkway, railing, the stage ───────── */
function decking(L) {
  const p = new Parts();
  const D = L.deck, cx = (D.x0 + D.x1) / 2, cz = (D.z0 + D.z1) / 2;
  p.tint(STUDIO.deck).box(cx, ROOF_Y + D.h / 2, cz, D.x1 - D.x0, D.h, D.z1 - D.z0);
  p.tint(shade(STUDIO.deck, 0.82));
  for (let z = D.z0 + 0.2; z < D.z1 - 0.05; z += 0.2) p.box(cx, ROOF_Y + D.h + 0.002, z, D.x1 - D.x0, 0.004, 0.012); // planks run front to back
  p.tint(STUDIO.timberDark).box(D.x0 + 0.01, ROOF_Y + D.h / 2, cz, 0.04, D.h + 0.01, D.z1 - D.z0 + 0.02); // stands proud of the deck's edge
  return p.mesh();
}

function walkway(B, x1) {
  const p = new Parts();
  const r = rng(13);
  const xa = B.x0 + 0.22, za = B.z0 + 0.22, zb = B.z1 - 0.22;
  const nx = Math.max(1, Math.round((x1 - xa) / 0.9)), nz = Math.round((zb - za) / 1.2);
  const sx = (x1 - xa) / nx, sz = (zb - za) / nz;
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    p.tint(shade(STUDIO.concrete, 0.95 + r() * 0.07))
      .box(xa + (i + 0.5) * sx, ROOF_Y + 0.03, za + (k + 0.5) * sz, sx - 0.04, 0.06, sz - 0.04);
  }
  p.tint(shade(STUDIO.concrete, 0.86)).box(x1 + 0.05, ROOF_Y + 0.05, (za + zb) / 2, 0.1, 0.1, zb - za); // kerb
  p.tint('#e9c46a').box(x1 - 0.12, ROOF_Y + 0.062, (za + zb) / 2, 0.05, 0.004, zb - za - 0.2);     // docking line
  return p.mesh(null, { cast: false });
}

function railing(B) {
  const p = new Parts();
  const y0 = ROOF_Y + 0.42, hgt = 0.52, xf = B.x0 + 0.1;
  const z0 = B.z0 + 0.1, z1 = B.z1 - 0.1, n = Math.round((z1 - z0) / 1.1);
  p.tint(PALETTE.steelDark);
  for (let i = 0; i <= n; i++) p.box(xf, y0 + hgt / 2, z0 + ((z1 - z0) * i) / n, 0.04, hgt, 0.04);
  for (const f of [0.33, 0.66]) p.box(xf, y0 + hgt * f, (z0 + z1) / 2, 0.012, 0.012, z1 - z0);
  p.tint(STUDIO.walnut).box(xf, y0 + hgt + 0.02, (z0 + z1) / 2, 0.1, 0.045, z1 - z0 + 0.08); // timber handrail
  return p.mesh();
}

function placardTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#f6efe1'; g.fillRect(0, 0, 256, 96);
  g.fillStyle = FOLIO.ink; g.font = 'bold 50px Georgia, serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('UNSC', 128, 46);
  g.fillStyle = STUDIO.stageRug; g.fillRect(98, 76, 60, 4);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Zone C in station space: round riser, red speaker's rug, MUN lectern facing the car, a stage light. */
function stage(L) {
  const g = new THREE.Group();
  g.name = 'zone-c-stage';
  const { x: cx, z: cz } = L.stage;
  const y = ROOF_Y, top = y + 0.24;
  const p = new Parts();
  p.tint(STUDIO.timberDark).add(new THREE.CylinderGeometry(1.42, 1.42, 0.11, 24), mat4(cx, y + 0.055, cz));
  p.tint(STUDIO.stageTop).add(new THREE.CylinderGeometry(1.2, 1.2, 0.24, 24), mat4(cx, y + 0.12, cz));
  p.tint(STUDIO.espresso).add(new THREE.CylinderGeometry(1.21, 1.21, 0.03, 24), mat4(cx, top - 0.02, cz)); // edge band, just under the top
  p.tint(STUDIO.stageRug).add(new THREE.CylinderGeometry(0.95, 0.95, 0.012, 24), mat4(cx, top + 0.006, cz));

  // Lectern: espresso body, lighter inset front, slanted top that falls towards the speaker (+X).
  const lx = cx + 0.32, lz = cz, b = top + 0.012;
  p.tint(STUDIO.espresso).box(lx, b + 0.5, lz, 0.4, 1.0, 0.54);
  p.box(lx, b + 0.03, lz, 0.48, 0.06, 0.62);
  p.tint(shade(STUDIO.walnut, 1.15)).box(lx - 0.203, b + 0.5, lz, 0.01, 0.66, 0.42);
  const tl = -0.32;
  p.tint(STUDIO.espresso).boxR(lx + 0.01, b + 1.04, lz, 0.5, 0.045, 0.6, 0, 0, tl);
  p.tint('#f4ecdc').boxR(lx + 0.05, b + 1.052, lz - 0.05, 0.2, 0.006, 0.26, 0, 0, tl).boxR(lx + 0.06, b + 1.054, lz + 0.01, 0.2, 0.006, 0.26, 0, 0.06, tl);
  // Ledge on the front for the delegate placard.
  const ly = b + 0.74;
  p.tint(STUDIO.espresso).box(lx - 0.25, ly - 0.012, lz, 0.1, 0.025, 0.46);
  const phi = 0.36, ch = 0.15, apex = lx - 0.25;
  p.tint('#f6efe1')
    .boxR(apex - (ch / 2) * Math.sin(phi), ly + (ch / 2) * Math.cos(phi), lz, 0.004, ch, 0.42, 0, 0, -phi)
    .boxR(apex + (ch / 2) * Math.sin(phi), ly + (ch / 2) * Math.cos(phi), lz, 0.004, ch, 0.42, 0, 0, phi);

  // Stage light clamped to the pavilion's front-right post, aimed across at the lectern.
  const post = v3(L.pavilion.x + XF + 0.06, y + L.deck.h + 2.05, L.pavilion.z + PAV.W / 2 - 0.06);
  const sx = post.x - 0.05, sz = post.z + 0.17, sy = post.y;
  p.tint('#2b2724').box(post.x - 0.02, sy, post.z + 0.09, 0.05, 0.05, 0.1).box(post.x, sy, post.z, 0.15, 0.08, 0.15);
  g.add(p.mesh());

  const card = new THREE.Group();
  card.position.set(apex - ch * Math.sin(phi) * 0.5, ly + (ch / 2) * Math.cos(phi), lz);
  card.rotation.z = -phi;
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.15), new THREE.MeshLambertMaterial({ map: placardTexture() }));
  label.rotation.y = -Math.PI / 2;
  label.position.x = -0.0035;
  card.add(label);
  g.add(card);

  // Bent wire gooseneck mic from the lectern's top edge, its foam head turned to the speaker.
  const m0 = v3(lx - 0.13, b + 1.1, lz + 0.18);
  const neck = new THREE.CatmullRomCurve3([m0, v3(lx - 0.13, b + 1.26, lz + 0.18), v3(lx - 0.04, b + 1.4, lz + 0.14), v3(lx + 0.09, b + 1.42, lz + 0.1)]);
  g.add(new Parts().tint('#2b2724')
    .add(new THREE.TubeGeometry(neck, 20, 0.0075, 5), null)
    .add(new THREE.CylinderGeometry(0.022, 0.026, 0.03, 8), mat4(m0.x, m0.y - 0.01, m0.z))
    .mesh());
  const end = neck.getPoint(1), dir = neck.getTangent(1);
  const foam = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), new THREE.MeshLambertMaterial({ color: '#2a2522', flatShading: true }));
  foam.scale.set(1, 1.7, 1);
  foam.quaternion.setFromUnitVectors(v3(0, 1, 0), dir);
  foam.position.copy(end).addScaledVector(dir, 0.03);
  g.add(foam);

  // The stage light: can, lens glow and a soft spot on the lectern.
  const aim = v3(lx - 0.2, b + 1.05, lz);
  const can = new THREE.Group();
  can.position.set(sx, sy, sz);
  can.lookAt(aim);
  can.add(new Parts().tint('#2b2724')
    .add(new THREE.CylinderGeometry(0.075, 0.065, 0.2, 12), mat4(0, 0, 0, Math.PI / 2, 0, 0))
    .box(0, -0.06, -0.02, 0.17, 0.02, 0.02)
    .mesh());
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.06, 14), new THREE.MeshBasicMaterial({ color: '#fff0cf' }));
  lens.position.z = 0.101;
  can.add(lens);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: STUDIO.spot, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.position.z = 0.13;
  halo.scale.setScalar(0.45);
  can.add(halo);
  g.add(can);
  const spot = new THREE.SpotLight(STUDIO.spot, 7, 6, 0.32, 0.6, 1.4);
  spot.position.copy(can.position);
  spot.target.position.copy(aim);
  g.add(spot, spot.target);

  // Tall grasses in a planter behind the stage, by the pylon.
  const gp = new Parts();
  const px0 = 5.0, pz0 = 4.0;
  gp.tint(STUDIO.concrete).box(px0, y + 0.22, pz0, 1.3, 0.44, 0.42);
  const gr = rng(23);
  for (let k = 0; k < 16; k++) {
    const gx = px0 - 0.55 + gr() * 1.1, gz = pz0 - 0.14 + gr() * 0.28, hh = 0.4 + gr() * 0.35;
    gp.tint(k % 3 ? '#9aa46a' : '#c2b77d').add(new THREE.ConeGeometry(0.06, hh, 4), mat4(gx, y + 0.44 + hh / 2, gz, (gr() - 0.5) * 0.4, gr() * 3, (gr() - 0.5) * 0.4, 1, 1, 0.35));
  }
  g.add(gp.mesh());
  return { group: g };
}

/**
 * Rooftop 2, ready for the scene: tower, walkway, deck, pavilion, stage and pylon.
 * `sound` (from initSound) drives the playhead sync and the speaker cones; without it the studio
 * animates on its own clock and the speakers stay still.
 */
export function makeCreativeStudio(S, heading, { route, stop, sound } = {}, L = STUDIO_LAYOUT) {
  const g = new THREE.Group();
  const B = L.building;
  g.add(building({ ...B, seed: 41, clutter: false }));
  g.add(walkway(B, L.walkway), railing(B), decking(L));
  const studio = createStudio();
  studio.group.position.set(L.pavilion.x, ROOF_Y + L.deck.h, L.pavilion.z);
  g.add(studio.group, stage(L).group);
  place(g, S, heading);
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert(), u0 = route.stationU[stop];
  g.add(pylon(L.pylon.x, L.pylon.z,
    cableCrossing(route.mainCurve, u0, inv, L.pylon.z),
    cableCrossing(route.backCurve, u0, inv, L.pylon.z)));
  g.updateMatrixWorld(true);

  const { desk, corner } = studio;
  const loop = (TRACK.barsShown * TRACK.beatsPerBar * 60) / TRACK.bpm; // seconds the timeline shows
  const meshY = corner.mesh.position.y;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let pulse = 0, slow = 0;

  function update(t, dt = 1 / 60) {
    // Playhead: four bars of the track. Locked to the music while it plays, on its own clock otherwise.
    const playing = !!sound?.playing;
    const clock = playing ? sound.time : t;
    const f = (clock % loop) / loop;
    desk.placePlayhead(f);
    desk.scr.show(Math.max(0, CLIPS.findIndex((c) => f >= c.from && f < c.to)));

    // Reduced motion: the playhead (it tells you where the track is) keeps going; the mesh and cones rest.
    const still = reduceMotion.matches;

    // Blender mesh: slow turn and hover.
    const m = corner.mesh;
    if (!still) {
      m.rotation.x += 0.4 * dt;
      m.rotation.y += 0.5 * dt;
    }
    m.position.y = meshY + (still ? 0 : Math.sin(t * 2) * 0.04);

    // Speaker cones: kick out on the track's low-end onsets (kick drum, bass notes) and settle between
    // them; a gentle sine if the browser gives no audio data; still while paused. The bass is sustained,
    // so the push comes from the level rising above its own recent average, not from the level itself.
    let target = 0;
    if (playing && !still) {
      const lv = sound.level?.();
      if (lv == null) target = 0.5 + 0.5 * Math.sin(t * 8);
      else {
        slow += (lv - slow) * (1 - Math.exp(-dt * 4));
        target = clamp(Math.max(0, lv - slow) * 8 + lv * 0.12, 0, 1);
      }
    } else slow = 0;
    pulse += (target - pulse) * (1 - Math.exp(-dt * (target > pulse ? 35 : 10)));
    for (const sp of desk.speakers) {
      sp.woofer.scale.set(1 + pulse * 0.05, 1 + pulse * 0.05, 1 + pulse * 0.7);
      sp.tweeter.scale.setScalar(1 + pulse * 0.04);
    }
  }

  const at = ([x, h, z]) => g.localToWorld(v3(x, ROOF_Y + h, z));
  const frame = (f) => ({ eye: at(f.eye), target: at(f.target), fov: f.fov });
  return {
    group: g, studio, update,
    movers: [corner.mesh, desk.playhead, ...desk.speakers.flatMap((s) => [s.woofer, s.tweeter])],
    keep: desk.speakers.map((s) => s.group),
    shot: { ...frame(L.shot), portrait: L.shot.portrait && frame(L.shot.portrait) },
  };
}
