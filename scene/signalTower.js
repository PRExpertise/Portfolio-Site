// Rooftop 5: the Signal Tower Library, a watchtower of stacked hardbacks with a lantern room on top.
// Deck coordinates follow Folio HQ: +X along the ride, +Z towards the camera, y = 0 on the timber.
import * as T from 'three';
import { Parts, PALETTE, mat4, v3, rng, glowTexture } from './kit.js';
import { building, place, ROOF_Y, DECK_TOP } from './stations.js';
import { LOFT } from './studyLoft.js';
import { STUDIO } from './creativeStudio.js';

export const TOWER = {
  green: LOFT.green,
  espresso: STUDIO.espresso,
  page: LOFT.pages,
  pageLine: '#d9c8a8',
  brass: '#c9a25b',
  terracotta: '#b0573c',  // Surrounded by Idiots, on the shelf and in the drawer
  glow: '#ffe2ac',
  beam: '#ffe3b0',
  beamOpacity: 0.12,
  beamLength: 17,
  beamRadius: 1.75,
  lanternSpin: 0.6,       // radians per second
};
/** The three real books. The scene, the card's dots and the drawer's covers share these colours. */
export const BOOKS = [
  { title: 'Surrounded by Idiots', author: 'Thomas Erikson', color: TOWER.terracotta, reading: true },
  { title: 'The Psychology of Money', author: 'Morgan Housel', color: TOWER.green },
  { title: 'The Art of Spending Money', author: 'Morgan Housel', color: '#8f6c2f' },
];

// Bottom to top: width, height, depth, twist in degrees, cover, `flip` turns the page edges to the front.
const TIERS = [
  [5.6, 1.6, 4.3, 7, TOWER.green],
  [5.0, 1.4, 3.9, -9, TOWER.espresso, true],
  [4.4, 1.3, 3.5, 12, TOWER.green],
  [3.8, 1.2, 3.1, -7, TOWER.espresso, true],
  [3.2, 1.05, 2.75, 10, TOWER.green],
];
const AT = { x: 1.7, z: -3.3, y: 0.42 }; // tower axis and the top of its plinth
const DECK_X = 10.1;                     // deck centre, measured from the cable
const COVER = 0.1, INSET = 0.12;

const finish = (o) => new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, ...o });
const MAT = {
  matte: finish({ roughness: 0.85, metalness: 0.05 }),
  paper: finish({ roughness: 0.9 }),
  // There's no environment map to reflect, so a little emissive keeps the metal from going black.
  brass: new T.MeshStandardMaterial({ color: TOWER.brass, roughness: 0.32, metalness: 0.75, emissive: '#6b4a1c', emissiveIntensity: 0.55, flatShading: true }),
};
const kitOf = () => ({ matte: new Parts(), paper: new Parts(), brass: new Parts(), glow: new Parts() });
function bake(into, from, matrix) {
  for (const k in from) for (const part of from[k].list) {
    into[k].list.push({ ...part, matrix: matrix.clone().multiply(part.matrix ?? new T.Matrix4()) });
  }
}

/**
 * One hardback lying flat, base at y = 0 and spine towards local +Z: two cover boards, a page block
 * inset on the other three sides, and a rounded spine with raised brass bands.
 */
export function createBookTier(width, height, depth, rotationY, coverColor) {
  const k = kitOf(), h = height - COVER * 2, front = depth / 2;
  k.matte.tint(coverColor)
    .box(0, COVER / 2, 0, width, COVER, depth)
    .box(0, height - COVER / 2, 0, width, COVER, depth)
    .box(0, height / 2, front - 0.05, width, height, 0.1);
  const round = new T.CylinderGeometry(0.5, 0.5, 1, 14);
  const spine = (parts, x, w, bulge) => parts.add(round, mat4(x, height / 2, front, 0, 0, Math.PI / 2, height + bulge * 0.3, w, 0.3 + bulge));
  spine(k.matte, 0, width, 0);
  for (const x of [-0.4, 0, 0.4]) if (x) for (const d of [-0.07, 0.07]) spine(k.brass, x * width + d, 0.055, 0.07);

  const pw = width - INSET * 2, pd = depth - INSET, pz = INSET / 2 - 0.05;
  k.paper.tint(TOWER.page).box(0, height / 2, pz, pw, h, pd - 0.1).tint(TOWER.pageLine);
  const lines = Math.round(h / 0.13);
  for (let i = 1; i < lines; i++) k.paper.box(0, COVER + (h * i) / lines, pz, pw + 0.014, 0.018, pd - 0.086);

  const m = new T.Matrix4().makeRotationY(rotationY);
  const tier = kitOf();
  bake(tier, k, m);
  return tier;
}

/** Arched, lit opening. Faces +Z in its own space, base at y = 0. */
function arch(k, m, w, h, door = false) {
  const p = kitOf(), r = w / 2;
  const half = (radius, depth) => new T.CylinderGeometry(radius, radius, depth, 12, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2);
  p.matte.tint(TOWER.espresso).box(0, (h - r) / 2, 0, w + 0.14, h - r, 0.08).add(half(r + 0.07, 0.08), mat4(0, h - r, 0));
  p.glow.box(0, (h - r) / 2 + 0.03, 0.03, w, h - r - 0.02, 0.06).add(half(r, 0.06), mat4(0, h - r, 0.03));
  if (door) {
    p.matte.tint('#6a4a34').box(0, (h - r) / 2, 0.06, w - 0.04, h - r, 0.05)
      .tint(TOWER.espresso).box(0, (h - r) / 2, 0.09, 0.03, h - r, 0.02).box(0, h - r, 0.07, w, 0.05, 0.05);
    p.brass.box(w * 0.3, 0.45, 0.11, 0.07, 0.07, 0.07);
  } else p.matte.tint(TOWER.espresso).box(0, h / 2, 0.07, 0.035, h, 0.03).box(0, h * 0.5, 0.07, w, 0.035, 0.03);
  bake(k, p, m);
}

/** Gilt lettering for a spine. */
function gilt(text, w, h) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = Math.round((1024 * h) / w);
  const g = c.getContext('2d');
  g.fillStyle = '#ecca86';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.letterSpacing = '14px';
  g.font = `600 ${c.height * 0.74}px Georgia, serif`;
  g.fillText(text, 519, c.height * 0.53, 1000);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
}

function tower(deck, k) {
  k.matte.tint(TOWER.espresso).box(AT.x, 0.1, AT.z, 6.9, 0.2, 5.7).box(AT.x, 0.3, AT.z, 6.3, 0.24, 5.05);
  k.paper.tint(PALETTE.roof).box(AT.x, 0.205, AT.z, 6.94, 0.04, 5.74);
  const words = { 0: ['LIBRARY', 2.5, 0.46], 2: ['SIGNAL TOWER', 2.9, 0.4], 4: ['THE', 0.75, 0.36] };
  let y = AT.y;
  const frames = TIERS.map(([w, h, d, deg, color, flip], i) => {
    const yaw = T.MathUtils.degToRad(deg);
    const at = mat4(AT.x, y, AT.z);
    bake(k, createBookTier(w, h, d, yaw + (flip ? Math.PI : 0), color), at);
    const face = at.clone().multiply(new T.Matrix4().makeRotationY(yaw)); // this tier's front, flipped or not
    if (words[i]) {
      const [text, tw, th] = words[i], label = gilt(text, tw, th);
      label.applyMatrix4(face.clone().multiply(mat4(i ? 0 : -0.35, h / 2, d / 2 + 0.17)));
      deck.add(label);
    }
    y += h;
    return { face, w, h, d };
  });

  // Lit windows cut into the page edges, and the way in through the lowest spine.
  const edge = (f, x) => f.face.clone().multiply(mat4(x, 0.24, f.d / 2 - INSET + 0.03));
  for (const x of [-1.55, 0, 1.55]) arch(k, edge(frames[1], x), 0.46, 0.92);
  for (const x of [-0.85, 0.85]) arch(k, edge(frames[3], x), 0.42, 0.78);
  arch(k, frames[0].face.clone().multiply(mat4(1.62, 0.02, frames[0].d / 2 + 0.14)), 0.66, 1.34, true);

  // A ribbon bookmark slips out of the second book and hangs down the lowest spine.
  const ribbon = kitOf(), f = frames[1], z = f.d / 2;
  ribbon.matte.tint(TOWER.terracotta).box(1.44, 0.115, z + 0.06, 0.2, 0.025, 0.44)
    .boxR(1.44, -0.32, z + 0.28, 0.2, 0.9, 0.025, -0.02)
    .boxR(1.44, -0.83, z + 0.31, 0.2, 0.18, 0.025, -0.3);
  bake(k, ribbon, f.face);
  return { top: y, frames };
}

/** Octagonal lantern room, cupola and the turning brass lantern with its two fake-volume beams. */
function lanternRoom(deck, k, y) {
  const { x, z } = AT, r = 0.98, h = 1.45, oct = (a, b, height) => new T.CylinderGeometry(a, b, height, 8);
  const ring = (radius, i) => [x + radius * Math.sin((i * Math.PI) / 4), z + radius * Math.cos((i * Math.PI) / 4)];
  k.matte.tint(TOWER.espresso).add(oct(1.42, 1.5, 0.14), mat4(x, y + 0.07, z)).add(oct(r + 0.08, r + 0.1, 0.26), mat4(x, y + 0.26, z));
  k.brass.add(oct(r + 0.1, r + 0.1, 0.045), mat4(x, y + 0.4, z));
  const floor = y + 0.38, eave = floor + h;
  for (let i = 0; i < 8; i++) {
    const [px, pz] = ring(r, i), [ax, az] = ring(1.36, i), [bx, bz] = ring(1.36, i + 1);
    k.matte.tint(TOWER.espresso).box(px, floor + h / 2, pz, 0.1, h, 0.1, (i * Math.PI) / 4)
      .box(ax, y + 0.34, az, 0.05, 0.44, 0.05);
    k.brass.beam(v3(ax, y + 0.56, az), v3(bx, y + 0.56, bz), 0.04);
  }
  k.matte.add(oct(1.12, 1.06, 0.16), mat4(x, eave + 0.06, z))
    .tint(TOWER.green).add(new T.ConeGeometry(1.34, 1.05, 8), mat4(x, eave + 0.66, z));
  const tip = eave + 1.18;
  k.brass.add(oct(1.16, 1.16, 0.045), mat4(x, eave + 0.02, z))
    .add(new T.CylinderGeometry(0.09, 0.15, 0.12, 8), mat4(x, tip - 0.08, z))
    .add(new T.SphereGeometry(0.1, 8, 6), mat4(x, tip + 0.06, z))
    .add(new T.ConeGeometry(0.045, 0.72, 6), mat4(x, tip + 0.45, z));

  const glass = new T.Mesh(new T.CylinderGeometry(r - 0.03, r - 0.03, h, 8, 1, true), new T.MeshStandardMaterial({
    color: STUDIO.glass, emissive: TOWER.glow, emissiveIntensity: 0.35, roughness: 0.15,
    transparent: true, opacity: 0.3, depthWrite: false, side: T.DoubleSide, flatShading: true,
  }));
  glass.position.set(x, floor + h / 2, z);
  deck.add(glass);

  const lantern = new T.Group();
  lantern.position.set(x, floor + 0.72, z);
  const housing = new Parts().add(new T.CylinderGeometry(0.26, 0.26, 0.34, 10), mat4(0, 0, 0))
    .add(new T.ConeGeometry(0.3, 0.2, 10), mat4(0, 0.27, 0))
    .add(new T.CylinderGeometry(0.07, 0.07, 0.6, 8), mat4(0, -0.42, 0));
  const lens = new Parts(), barrel = new T.CylinderGeometry(0.21, 0.15, 0.24, 12);
  for (const s of [-1, 1]) {
    housing.add(barrel, mat4(s * 0.32, 0, 0, 0, 0, -s * Math.PI / 2));
    lens.add(new T.CylinderGeometry(0.18, 0.18, 0.04, 12), mat4(s * 0.435, 0, 0, 0, 0, Math.PI / 2));
  }
  lantern.add(housing.mesh(MAT.brass), lens.mesh(new T.MeshBasicMaterial({ color: '#fff3d4' }), { cast: false, receive: false }));

  // Beams: no real light. Additive blending adds the vertex colour, so fading it to black fades the beam out.
  // (The exponent is steep because the fade is sRGB-encoded before it's blended.)
  const L = TOWER.beamLength, cone = new T.ConeGeometry(TOWER.beamRadius, L, 28, 36, true).translate(0, -L / 2, 0).rotateZ(Math.PI / 2);
  const pos = cone.attributes.position, fade = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) fade.fill((1 - Math.min(1, Math.max(0, pos.getX(i) / L))) ** 2.6, i * 3, i * 3 + 3);
  cone.setAttribute('color', new T.BufferAttribute(fade, 3));
  const light = new T.MeshBasicMaterial({
    color: TOWER.beam, vertexColors: true, transparent: true, opacity: TOWER.beamOpacity,
    depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false,
  });
  for (const turn of [0, Math.PI]) {
    const beam = new T.Mesh(cone, light);
    beam.rotation.y = turn;
    lantern.add(beam);
  }
  lantern.rotation.y = 0.5;
  deck.add(lantern);

  const halo = new T.Sprite(new T.SpriteMaterial({
    map: glowTexture(), color: PALETTE.lantern, transparent: true, opacity: 0.6, depthWrite: false, blending: T.AdditiveBlending,
  }));
  halo.position.copy(lantern.position);
  halo.scale.setScalar(3.4);
  const lamp = new T.PointLight(TOWER.glow, 7, 6, 1.6);
  lamp.position.copy(lantern.position);
  deck.add(halo, lamp);
  return lantern;
}

/** Slim aerial on the shoulder of the fourth book. */
function mast(k, frame) {
  const p = kitOf(), x = -frame.w / 2 + 0.22;
  p.matte.tint(TOWER.espresso).box(x, 2.0, 0.55, 0.085, 4.0, 0.085).box(x, 0.06, 0.55, 0.34, 0.12, 0.34);
  for (const [y, w] of [[2.75, 0.95], [3.1, 0.7], [3.45, 0.45]]) p.brass.box(x, y, 0.55, w, 0.035, 0.035);
  p.brass.box(x, 1.2, 0.55, 0.13, 0.08, 0.13);
  p.glow.add(new T.SphereGeometry(0.095, 10, 8), mat4(x, 4.08, 0.55));
  bake(k, p, frame.face.clone().multiply(mat4(0, frame.h, 0)));
}

function terrace(k) {
  const W = 12.56, D = 13.16; // a touch wider than the building, so the walls never share a face
  k.matte.tint(TOWER.espresso).box(0, -0.2, 0, W, 0.28, D);
  for (let i = 0; i < 26; i++) {
    k.matte.tint(i % 3 ? '#6d4c37' : '#7b5840').box(0, -0.03, -6.25 + i * 0.5, W - 0.5, 0.06, 0.475);
  }
  // Low cream parapet with an espresso coping; the gap at the front left meets the landing.
  const wall = (x, z, w, d) => {
    k.paper.tint(PALETTE.roof).box(x, 0.24, z, w, 0.52, d);
    k.matte.tint(TOWER.espresso).box(x, 0.53, z, w + 0.08, 0.07, d + 0.08);
  };
  for (const s of [-1, 1]) wall(s * (W / 2 - 0.12), 0, 0.24, D);
  wall(0, -D / 2 + 0.12, W - 0.48, 0.24);
  wall(1.15, D / 2 - 0.12, 9.62, 0.24);
  // Landing: timber steps up to the height of the cabin floor.
  const lx = -4.85, floor = DECK_TOP - ROOF_Y - 0.3;
  for (let i = 0; i < 4; i++) k.matte.tint(STUDIO.timber).box(lx, (floor * (i + 1)) / 5, 4.55 + i * 0.36, 1.9, 0.07, 0.36);
  k.matte.tint(TOWER.espresso);
  for (const s of [-1, 1]) k.matte.beam(v3(lx + s * 0.98, 0, 4.3), v3(lx + s * 0.98, floor - 0.1, 6.1), 0.1);
  k.matte.box(lx, floor - 0.12, 7.45, 2.1, 0.2, 2.9)
    .beam(v3(lx - 0.9, -1.4, 6.4), v3(lx - 0.9, floor - 0.2, 8.6), 0.13).beam(v3(lx + 0.9, -1.4, 6.4), v3(lx + 0.9, floor - 0.2, 8.6), 0.13);
  for (let i = 0; i < 9; i++) k.matte.tint(i % 2 ? STUDIO.deck : STUDIO.timber).box(lx, floor, 6.18 + i * 0.32, 2.06, 0.05, 0.3);
  k.brass.box(lx, floor + 0.03, 8.86, 1.9, 0.015, 0.07);
  // Clipped shrubs in cream troughs at the corners.
  const bush = new T.DodecahedronGeometry(0.42, 0);
  for (const [x, z, n] of [[5.35, 0.6, 2], [-5.35, -5.2, 1], [5.35, -5.2, 1]]) {
    k.paper.tint(PALETTE.roof).box(x, 0.28, z, 0.85, 0.56, n * 0.7 + 0.2);
    for (let i = 0; i < n; i++) k.matte.tint(i % 2 ? LOFT.greenLight : LOFT.green).add(bush, mat4(x, 0.8, z + (i - (n - 1) / 2) * 0.7, 0, i + 0.4, 0));
  }
}

function desk(deck, k) {
  const p = kitOf(), at = mat4(-0.15, 0, 0.35, 0, 0.12);
  p.matte.tint(TOWER.espresso).box(0, 0.94, 0, 2.2, 0.09, 0.92).box(0, 0.8, -0.3, 1.95, 0.2, 0.05);
  for (const s of [-1, 1]) for (const z of [-0.36, 0.36]) p.matte.box(s * 0.98, 0.45, z, 0.08, 0.9, 0.08);
  p.matte.tint('#4d382b').box(0.62, 0.74, 0, 0.62, 0.3, 0.76);
  p.brass.box(0.62, 0.76, 0.4, 0.16, 0.03, 0.03);
  // Loose sheets, an open notebook and a pen left across it.
  for (let i = 0; i < 4; i++) p.paper.tint(i % 2 ? '#efe2c8' : LOFT.paper).box(0.52 + i * 0.012, 0.992 + i * 0.012, 0.06, 0.44, 0.01, 0.58, [0.1, -0.12, 0.24, 0.03][i]);
  for (const s of [-1, 1]) p.paper.tint(LOFT.paper).boxR(-0.12 + s * 0.17, 1.012, 0.14, 0.34, 0.025, 0.46, 0, 0, s * 0.07);
  p.brass.box(-0.03, 1.05, 0.16, 0.3, 0.02, 0.02, 0.7);
  // Brass lamp, its head tipped over the notebook.
  p.brass.add(new T.CylinderGeometry(0.15, 0.17, 0.05, 10), mat4(-0.8, 1.01, -0.16))
    .beam(v3(-0.8, 1.02, -0.16), v3(-0.9, 1.52, -0.2), 0.035).beam(v3(-0.9, 1.52, -0.2), v3(-0.55, 1.8, -0.02), 0.035)
    .add(new T.CylinderGeometry(0.08, 0.21, 0.24, 10, 1, true), mat4(-0.5, 1.73, 0.02, 0.15, 0, 0.35));
  // Stool, pushed back at an angle as if someone has just got up.
  const s = kitOf();
  s.matte.tint('#7a5339').add(new T.CylinderGeometry(0.33, 0.3, 0.09, 9), mat4(0, 0.6, 0)).tint(TOWER.espresso);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    s.matte.beam(v3(0.16 * Math.cos(a), 0.58, 0.16 * Math.sin(a)), v3(0.33 * Math.cos(a), 0, 0.33 * Math.sin(a)), 0.06);
  }
  bake(p, s, mat4(0.18, 0, 1.12, 0, 0.5));
  bake(k, p, at);

  const world = (x, y, z) => v3(x, y, z).applyMatrix4(at);
  const bulb = new T.Mesh(new T.SphereGeometry(0.1, 10, 8), new T.MeshStandardMaterial({ color: '#fff0d0', emissive: '#ffcf86', emissiveIntensity: 1.6 }));
  bulb.position.copy(world(-0.475, 1.65, 0.03));
  const light = new T.PointLight(PALETTE.lantern, 2.6, 3.6, 1.6);
  light.position.copy(world(-0.42, 1.5, 0.2));
  const page = new T.Mesh(new T.PlaneGeometry(0.4, 0.54), new T.MeshStandardMaterial({ color: LOFT.paper, roughness: 0.9, side: T.DoubleSide }));
  page.castShadow = true;
  const rest = world(0.33, 1.86, 0.1);
  page.position.copy(rest);
  page.rotation.set(-0.5, 0.35, 0.2);
  deck.add(bulb, light, page);
  return { bulb, page, rest };
}

/** Freestanding case. The three real books stand on the top shelf; the current read is pulled out. */
function shelf(k, deck) {
  const books = [];
  const rack = new T.Group();
  rack.position.set(-3.75, 0, -2.15);
  rack.rotation.y = .42;
  deck.add(rack);
  const p = kitOf(), W = 2.5, r = rng(52);
  p.matte.tint('#4d382b').box(0, 0.98, -0.24, W, 1.9, 0.06).tint(TOWER.espresso);
  for (const s of [-1, 1]) p.matte.box(s * (W / 2), 0.98, 0, 0.09, 1.96, 0.56);
  for (const y of [0.1, 0.98, 1.94]) p.matte.box(0, y, 0, W + 0.09, 0.08, 0.58);
  p.brass.box(0, 1.94, 0.3, W + 0.09, 0.03, 0.02);
  // A block of pages in a wrapped cover, spine to the front.
  const book = (x, y, w, h, color, { z = 0, tilt = 0, bands = false } = {}) => {
    const b = kitOf(), d = 0.4;
    b.matte.tint(color).box(0, h / 2, d / 2, w, h, 0.03);
    for (const s of [-1, 1]) b.matte.box(s * (w / 2 - 0.0125), h / 2, 0, 0.025, h, d);
    b.paper.tint(TOWER.page).box(0, h / 2, -0.01, w - 0.05, h - 0.05, d - 0.03);
    if (bands) for (const f of [0.18, 0.8]) b.brass.box(0, h * f, d / 2 + 0.01, w + 0.004, 0.03, 0.03);
    if (bands) {
      const volume = new T.Group();
      volume.add(b.matte.mesh(MAT.matte), b.paper.mesh(MAT.paper), b.brass.mesh(MAT.brass));
      volume.position.set(x, y, z);
      rack.add(volume);
      books[BOOKS.findIndex(item => item.color === color)] = volume;
    } else bake(p, b, mat4(x, y, z, 0, 0, tilt));
  };
  const row = 1.02;
  book(-1.04, row, 0.17, 0.72, BOOKS[1].color, { bands: true });
  book(-0.84, row, 0.18, 0.66, BOOKS[2].color, { bands: true });
  book(-0.6, row, 0.2, 0.75, BOOKS[0].color, { z: 0.21, bands: true });
  book(-0.2, row, 0.15, 0.68, TOWER.espresso, { tilt: 0.24 });
  book(0.02, row, 0.14, 0.6, '#d9c7a3', { tilt: 0.24 });
  let x = -1.1;
  for (let i = 0; i < 5; i++) {
    const w = 0.14 + r() * 0.07;
    book(x + w / 2, 0.14, w, 0.55 + r() * 0.17, ['#51664f', '#d9c7a3', TOWER.espresso, TOWER.green, '#8a6a4b'][i]);
    x += w + 0.012;
  }
  // A small brass-ringed globe and a flat stack take up the rest.
  p.matte.tint(LOFT.greenLight).add(new T.IcosahedronGeometry(0.2, 1), mat4(0.82, 1.36, 0));
  p.brass.add(new T.TorusGeometry(0.245, 0.018, 5, 20), mat4(0.82, 1.36, 0, 0, 0.4, 0.4)).add(new T.CylinderGeometry(0.04, 0.13, 0.12, 8), mat4(0.82, 1.08, 0));
  [['#8a6a4b', 0.1], [TOWER.green, -0.14], ['#d9c7a3', 0.05]].forEach(([c, a], i) => {
    p.matte.tint(c).box(0.72, 0.2 + i * 0.13, 0, 0.62, 0.115, 0.42, a);
  });
  bake(k, p, mat4(-3.75, 0, -2.15, 0, 0.42));
  return books;
}

/** Reading chair on a rug, with a side table and a mug. */
function nook(k) {
  const p = kitOf();
  p.matte.tint('#c9b189').add(new T.CylinderGeometry(1.45, 1.45, 0.03, 24), mat4(0, 0.015, 0.1))
    .tint('#8d5a40').add(new T.TorusGeometry(1.27, 0.035, 4, 28), mat4(0, 0.025, 0.1, Math.PI / 2))
    .tint(TOWER.green).box(0, 0.42, 0, 0.92, 0.26, 0.86).boxR(0, 0.95, -0.44, 0.96, 1.0, 0.2, -0.16);
  for (const s of [-1, 1]) {
    p.matte.tint(TOWER.green).box(s * 0.53, 0.6, 0.02, 0.18, 0.5, 0.92).tint(TOWER.espresso);
    for (const z of [-0.36, 0.38]) p.matte.box(s * 0.48, 0.15, z, 0.08, 0.3, 0.08);
  }
  p.paper.tint(LOFT.pillow).box(0, 0.6, 0.05, 0.84, 0.13, 0.78).boxR(0.1, 0.9, -0.27, 0.5, 0.42, 0.14, -0.2, 0, 0.12);
  p.matte.tint(TOWER.espresso).add(new T.CylinderGeometry(0.33, 0.33, 0.05, 10), mat4(-1.02, 0.62, 0.32)).box(-1.02, 0.31, 0.32, 0.07, 0.6, 0.07)
    .add(new T.CylinderGeometry(0.2, 0.22, 0.04, 10), mat4(-1.02, 0.04, 0.32))
    .tint(LOFT.mug).add(new T.CylinderGeometry(0.085, 0.075, 0.17, 10), mat4(-1.05, 0.73, 0.3));
  bake(k, p, mat4(-3.25, 0, 1.2, 0, 0.5));
}

export function makeSignalTower(S, heading) {
  const group = place(new T.Group(), S, heading);
  group.add(building({ x0: 3.6, x1: 16.6, z0: -6.2, z1: 6.2, clutter: false }));
  const deck = new T.Group();
  deck.position.set(DECK_X, ROOF_Y + 0.34, 0);
  deck.rotation.y = -Math.PI / 2;
  group.add(deck);

  const k = kitOf();
  terrace(k);
  const { top, frames } = tower(deck, k);
  const lantern = lanternRoom(deck, k, top);
  mast(k, frames[3]);
  const { bulb, page, rest } = desk(deck, k);
  const books = shelf(k, deck);
  nook(k);
  deck.add(k.matte.mesh(MAT.matte), k.paper.mesh(MAT.paper), k.brass.mesh(MAT.brass),
    k.glow.mesh(new T.MeshBasicMaterial({ color: TOWER.glow }), { cast: false, receive: false }));

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function update(t, dt) {
    if (reduced.matches) return;
    lantern.rotation.y += dt * TOWER.lanternSpin;
    bulb.material.emissiveIntensity = 1.6 + 0.35 * Math.sin(t * 2);
    page.position.y = rest.y + 0.07 * Math.sin(t * 1.1);
    page.rotation.z = 0.2 + 0.08 * Math.sin(t * 0.8);
  }

  // Docked, the eye sits between the cables at cabin-window height: under both ropes, so neither crosses the tower.
  const frame = (eye, target, fov) => ({ eye: deck.localToWorld(eye), target: deck.localToWorld(target), fov });
  group.updateMatrixWorld(true);
  return {
    group, update, books, movers: [lantern, page, ...books],
    // Narrow screens widen the lens instead of backing the eye out through the ropes.
    shot: { ...frame(v3(0.2, 2.5, 8), v3(0.2, 4.35, -3.3), 62.5), widen: true, portrait: { ...frame(v3(0.5, 2.6, 8), v3(-.55, 4.6, -3.3), 100), widen: true } },
  };
}
