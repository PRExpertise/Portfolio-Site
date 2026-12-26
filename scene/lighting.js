// Full-quality light on every device, by not repeating work that can't change the picture:
//
// - Scenery never moves, so each rooftop's shadow is drawn once and kept. It's redrawn only while the sun
//   turns to golden hour, one rooftop per frame.
// - The car and each rooftop's `movers` are drawn every frame, into small windows of one shared map.
// - A lamp can only reach its own rooftop, so only that rooftop's materials look at it.
// - A rooftop's static, flat-shaded parts are merged, so they take a few draw calls instead of dozens.
//
// The shader is in sunlit.js and the shadow maps are in shadowWindow.js.
import * as THREE from 'three';
import { faceted, merge } from './kit.js';
import { isLit, sunlit } from './sunlit.js';
import { ShadowWindow, boundsAlong, caster, shadowMap, sunAxes, texelsFor } from './shadowWindow.js';

const NO_SLOT = { value: new THREE.Vector4() }; // a window of no size: nothing is ever in it
const REACH = 1.5;       // rooftops are animated while the car is within this many stops…
const SHARED_BY = 3;     // …so every third rooftop can use the same window for its movers
const CAR_RADIUS = 2.6;  // the cabin and hanger, swaying
const CAR_CENTRE = -1.35; // below the cable

const within = (o, roots) => !!o && (roots.includes(o) || within(o.parent, roots));
const meshesIn = (root) => { const list = []; root.traverse((o) => { if (o.isMesh) list.push(o); }); return list; };

function cornersOf(mesh) {
  mesh.geometry.computeBoundingBox();
  const { min, max } = mesh.geometry.boundingBox;
  return [0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
    new THREE.Vector3(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(mesh.matrixWorld));
}

/** Swap a mesh's material for its sunlit copy. `copies` keeps one copy per use of a material. */
function relight(mesh, uniforms, options, copies) {
  const source = mesh.material;
  if (!isLit(source)) return;
  if (source.flatShading) mesh.geometry = faceted(mesh.geometry);
  const shadowed = mesh.receiveShadow ? uniforms : { ...uniforms, uStillSlot: NO_SLOT, uMoverSlot: NO_SLOT, uCarSlot: NO_SLOT };
  const copy = (side) => {
    const key = [source.uuid, side, mesh.receiveShadow, options.lamps].join();
    if (!copies.has(key)) copies.set(key, sunlit(source, shadowed, { ...options, side }));
    return copies.get(key);
  };
  if (!source.transparent || source.side !== THREE.DoubleSide) { mesh.material = copy(source.side); return; }
  // Two-sided glass: three.js would draw it back faces first, then front, switching shaders in between on
  // every frame. Two meshes blend the same and never switch.
  mesh.material = copy(THREE.FrontSide);
  const back = new THREE.Mesh(mesh.geometry, copy(THREE.BackSide));
  back.renderOrder = mesh.renderOrder - 0.001;
  mesh.add(back);
}

/** Can this mesh disappear into a merged one? */
function isMergeable({ material: m, receiveShadow, children }) {
  return m.isMeshLambertMaterial && m.flatShading && !m.map && !m.transparent && m.side === THREE.FrontSide
    && m.emissive.getHex() === 0 && receiveShadow && !children.length;
}

/** One mesh from many, in `root`'s space. */
function mergeInto(root, meshes, castShadow) {
  const toRoot = root.matrixWorld.clone().invert();
  const mesh = new THREE.Mesh(merge(meshes.map((m) => ({
    geo: faceted(m.geometry), matrix: toRoot.clone().multiply(m.matrixWorld), color: m.material.color,
  }))), new THREE.MeshLambertMaterial({ vertexColors: true }));
  for (const m of meshes) m.removeFromParent();
  Object.assign(mesh, { name: 'scenery', castShadow, receiveShadow: true });
  root.add(mesh);
  mesh.updateWorldMatrix(false, false);
  return mesh;
}

/** A rooftop's lamps as uniforms. The lights themselves stay in the scene, hidden, as plain data. */
function lampsOf(group) {
  const lights = [];
  group.traverse((o) => { if (o.isLight) lights.push(o); });
  const points = lights.filter((l) => l.isPointLight), spots = lights.filter((l) => l.isSpotLight);
  if (points.length > 2 || spots.length > 1 || lights.some((l) => !l.distance)) {
    throw new Error('A rooftop can have two point lights and one spotlight, each with a distance');
  }
  for (const l of lights) l.visible = false;
  const vec4 = () => ({ value: new THREE.Vector4() });
  const uniforms = {
    uLampAt0: vec4(), uLampColor0: vec4(), uLampAt1: vec4(), uLampColor1: vec4(), uSpotAt: vec4(), uSpotColor: vec4(),
    uSpotDir: { value: new THREE.Vector3() }, uSpotCone: { value: new THREE.Vector2() },
  };
  const at = new THREE.Vector3(), aim = new THREE.Vector3(), box = new THREE.Box3();
  function read() { // positions are cheap to read too, so nothing has to say whether a lamp moves
    const set = (l, place, colour) => {
      l.getWorldPosition(at);
      place.value.set(at.x, at.y, at.z, l.distance);
      colour.value.set(l.color.r, l.color.g, l.color.b, 0).multiplyScalar(l.intensity).setW(l.decay);
    };
    points.forEach((l, i) => set(l, uniforms[`uLampAt${i}`], uniforms[`uLampColor${i}`]));
    for (const l of spots) {
      set(l, uniforms.uSpotAt, uniforms.uSpotColor);
      uniforms.uSpotDir.value.subVectors(at, l.target.getWorldPosition(aim)).normalize();
      uniforms.uSpotCone.value.set(Math.cos(l.angle), Math.cos(l.angle * (1 - l.penumbra)));
    }
  }
  read();
  return {
    uniforms, read,
    reach(mesh) {
      box.setFromObject(mesh);
      return lights.some((l) => box.distanceToPoint(l.getWorldPosition(at)) < l.distance);
    },
  };
}

/**
 * Takes over the lighting of a finished scene.
 *
 * `stations`: every rooftop in ride order, as { group, movers?, keep?, moverMargin? }. `movers` are the objects
 * whose transform changes, and `moverMargin` is how far they travel. `keep` are static objects something else
 * holds on to. Everything else is frozen where it is and may be merged.
 * `backdrop`: objects lit by the sun and sky only. `sunPath(k)`: the sun's offset, k = 0 (day) … 1 (golden hour).
 */
export function createLighting({ renderer, scene, sun, hemi, car, stations, backdrop, sunPath }) {
  scene.updateMatrixWorld(true);
  scene.matrixWorldAutoUpdate = false; // update() does it, before the shadows are drawn

  const angles = Array.from({ length: 9 }, (_, i) => sunAxes(sunPath(i / 8)));
  /** The window size that fits these points from every angle the sun will take. */
  const fit = (points, pad) => angles.map((axes) => texelsFor(boundsAlong(axes, points, pad)))
    .reduce(([w, h], [x, y]) => [Math.max(w, x), Math.max(h, y)]);

  /* The map of things that move: the car's window on the left, the rooftops' stacked beside it. */
  const moving = stations.map(({ group, movers = [], moverMargin: pad = 0.6 }) => {
    const meshes = movers.flatMap(meshesIn).filter((m) => m.castShadow);
    const points = meshes.length ? meshes.flatMap(cornersOf) : [group.position];
    return { meshes, points, pad, size: fit(points, pad) };
  });
  const carSize = texelsFor(new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3().setScalar(2 * CAR_RADIUS)));
  const shelves = Array.from({ length: SHARED_BY }, (_, i) =>
    [0, 1].map((axis) => Math.max(...moving.filter((_, k) => k % SHARED_BY === i).map((m) => m.size[axis]))));
  const mapSize = [carSize[0] + Math.max(...shelves.map((s) => s[0])), Math.max(carSize[1], shelves.reduce((h, s) => h + s[1], 0))];
  const movingMap = shadowMap(mapSize), movingScene = new THREE.Scene();
  movingScene.matrixWorldAutoUpdate = false;
  const carWindow = new ShadowWindow(carSize, [0, 0], mapSize);

  const everywhere = {
    uSunDir: { value: new THREE.Vector3() }, uSunColor: { value: new THREE.Color() },
    uSkyColor: { value: new THREE.Color() }, uGroundColor: { value: new THREE.Color() },
    uMoving: { value: movingMap.depthTexture }, uCarMatrix: carWindow.read, uCarSlot: { value: carWindow.slot },
  };

  const rooftops = stations.map(({ group, movers = [], keep = [] }, k) => {
    const shelf = shelves[k % SHARED_BY], above = shelves.slice(0, k % SHARED_BY).reduce((h, s) => h + s[1], 0);
    const moverWindow = new ShadowWindow(shelf, [carSize[0], above], mapSize);
    const meshes = meshesIn(group), still = meshes.filter((m) => !within(m, movers));
    const points = still.filter((m) => m.castShadow).flatMap(cornersOf);
    const window = new ShadowWindow(fit(points)), map = shadowMap(window.slot.toArray().slice(2));
    const lamps = lampsOf(group);
    const local = {
      uStill: { value: map.depthTexture }, uStillMatrix: window.read, uStillSlot: { value: window.slot },
      uMoverMatrix: moverWindow.read, uMoverSlot: { value: moverWindow.slot },
      ...lamps.uniforms,
    };

    // Merge what can be merged: apart where lamps reach, and where a shadow is cast.
    const groups = new Map(), rest = [];
    for (const mesh of meshes) {
      if (!isMergeable(mesh) || within(mesh, movers) || within(mesh, keep)) { rest.push(mesh); continue; }
      const key = `${lamps.reach(mesh)}|${mesh.castShadow}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(mesh);
    }
    const merged = [...groups.values()].map((list) => mergeInto(group, list, list[0].castShadow));

    const stillScene = new THREE.Scene(), moverScene = new THREE.Group(), copies = new Map();
    for (const mesh of [...rest, ...merged]) {
      const moves = within(mesh, movers);
      if (mesh.castShadow) (moves ? moverScene : stillScene).add(caster(mesh, moves ? moverWindow : window));
      relight(mesh, { ...everywhere, ...local }, { lamps: moves || lamps.reach(mesh) }, copies);
    }
    group.traverse((o) => { if (!within(o, movers)) o.matrixAutoUpdate = false; });
    movingScene.add(moverScene);
    return { local, lamps, points, window, map, stillScene, moverWindow, moverScene, sunWas: new THREE.Vector3() };
  });

  /* The car rides from rooftop to rooftop, borrowing the shadows and lamps of the nearest. */
  const aboard = Object.fromEntries(Object.keys(rooftops[0].local).map((name) => [name, { value: null }]));
  const carCopies = new Map();
  for (const mesh of meshesIn(car)) {
    if (mesh.castShadow) movingScene.add(caster(mesh, carWindow));
    relight(mesh, { ...everywhere, ...aboard }, { lamps: true }, carCopies);
  }

  const backdropCopies = new Map();
  for (const mesh of backdrop.flatMap(meshesIn)) relight(mesh, everywhere, { backdrop: true }, backdropCopies);

  /* ───────── Per frame ───────── */
  const eye = new THREE.Camera(); // casters bring their own matrices
  const dir = everywhere.uSunDir.value, sunWas = new THREE.Vector3(), carAt = new THREE.Vector3();
  let axes = null;

  function drawStill(r) {
    r.window.aim(axes, boundsAlong(axes, r.points));
    r.sunWas.copy(dir);
    renderer.setRenderTarget(r.map);
    renderer.render(r.stillScene, eye);
  }

  // A phone can take the GPU away from a page in the background. Everything has to be drawn again after that.
  renderer.domElement.addEventListener('webglcontextrestored', () => { for (const r of rooftops) r.sunWas.set(0, 0, 0); });

  /**
   * Call every frame, once everything has moved and before the scene is drawn. `progress`: the ride's position in
   * stops. `cut`: it jumped here, so bring every shadow up to date now instead of one per frame.
   */
  function update(progress, cut) {
    scene.updateMatrixWorld();
    dir.subVectors(sun.position, sun.target.position).normalize();
    everywhere.uSunColor.value.copy(sun.color).multiplyScalar(sun.intensity);
    everywhere.uSkyColor.value.copy(hemi.color).multiplyScalar(hemi.intensity);
    everywhere.uGroundColor.value.copy(hemi.groundColor).multiplyScalar(hemi.intensity);

    if (!sunWas.equals(dir)) {
      sunWas.copy(dir);
      axes = sunAxes(dir);
      rooftops.forEach((r, k) => r.moverWindow.aim(axes, boundsAlong(axes, moving[k].points, moving[k].pad)));
    }
    const stale = rooftops.filter((r) => !r.sunWas.equals(dir));
    if (cut || stale.some((r) => !r.sunWas.lengthSq())) stale.forEach(drawStill); // sunWas is 0 for a blank map
    else if (stale.length) {
      // The furthest out of date, favouring the ones close by.
      const need = (r) => r.sunWas.distanceTo(dir) / (0.3 + Math.abs(progress - rooftops.indexOf(r)));
      drawStill(stale.reduce((a, b) => (need(b) > need(a) ? b : a)));
    }

    carAt.copy(car.position).y += CAR_CENTRE;
    carWindow.aim(axes, boundsAlong(axes, [carAt], CAR_RADIUS));
    rooftops.forEach((r, k) => {
      const near = Math.abs(progress - k) < REACH;
      r.moverScene.visible = near;
      r.local.uMoverSlot.value = near ? r.moverWindow.slot : NO_SLOT.value;
      if (near) r.lamps.read();
    });
    const nearest = rooftops[Math.round(progress)].local;
    for (const name in aboard) aboard[name].value = nearest[name].value;

    renderer.setRenderTarget(movingMap);
    renderer.render(movingScene, eye);
    renderer.setRenderTarget(null);
  }

  return { update };
}
