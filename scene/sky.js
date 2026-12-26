// Atmospheric backdrop: cream-peach haze, a faint city far below the rooftops, drifting clouds.
// Instanced: one draw for the clouds, and one per slice of city that's on screen.
import * as THREE from 'three';
import { PALETTE, rng, v3 } from './kit.js';

export const SKY = {
  fogDensity: 0.012,
  cityDrop: [15, 25],   // city tops sit this far below the rooftops
  cityOpacity: 0.55,
  cityStep: 7,          // grid spacing
  clouds: 11,
  dusk: '#d09c78',      // golden hour: background + fog at the Signal Tower
  cloudDusk: '#ffe8d2',
};

export function makeSky(scene, { stations, roofY }) {
  scene.background = new THREE.Color(PALETTE.sky);
  scene.fog = new THREE.FogExp2(PALETTE.sky, SKY.fogDensity);
  const r = rng(7);

  const xs = stations.map((s) => s.x), zs = stations.map((s) => s.z);
  const minX = Math.min(...xs) - 70, maxX = Math.max(...xs) + 70;
  const minZ = Math.min(...zs) - 75, maxZ = Math.max(...zs) + 45;

  /* Lower city: muted taupe/sage blocks, low opacity, extending down into the haze. */
  const cells = [];
  for (let x = minX; x <= maxX; x += SKY.cityStep) {
    for (let z = minZ; z <= maxZ; z += SKY.cityStep) {
      if (stations.some((s) => Math.hypot(s.x - x, s.z - z) < 9)) continue; // keep clear of station towers
      cells.push([x, z]);
    }
  }
  const block = new THREE.BoxGeometry(1, 1, 1);
  const sides = Array.from(block.index.array);
  block.setIndex([...sides.slice(0, 18), ...sides.slice(24)]); // +X −X +Y −Y +Z −Z: nobody sees the underside
  const cityMat = new THREE.MeshLambertMaterial({ transparent: true, opacity: SKY.cityOpacity });
  const city = new THREE.Group(), SLICE = 100; // a slice is about five columns of blocks
  const slices = [];
  for (let at = 0; at < cells.length; at += SLICE) {
    const slice = new THREE.InstancedMesh(block, cityMat, Math.min(SLICE, cells.length - at));
    slice.renderOrder = -9 + at / cells.length; // the blocks blend in grid order: keep it
    slices.push(slice);
    city.add(slice);
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  cells.forEach(([x, z], n) => {
    const city = slices[Math.floor(n / SLICE)], i = n % SLICE;
    const top = roofY - SKY.cityDrop[0] - r() * (SKY.cityDrop[1] - SKY.cityDrop[0]);
    const h = 60;
    m.compose(
      v3(x + (r() - 0.5) * 1.6, top - h / 2, z + (r() - 0.5) * 1.6),
      q,
      v3(3.2 + r() * 2.4, h, 3.2 + r() * 2.4),
    );
    city.setMatrixAt(i, m);
    city.setColorAt(i, c.set(r() < 0.5 ? PALETTE.cityA : PALETTE.cityB).multiplyScalar(0.9 + r() * 0.2));
  });
  for (const slice of slices) slice.computeBoundingSphere();
  scene.add(city);

  /* Clouds: clusters of faceted icosahedron puffs between the city and the rooftops. */
  const clusters = [];
  for (let k = 0; k < SKY.clouds; k++) {
    const n = 4 + Math.floor(r() * 3);
    const puffs = [];
    for (let j = 0; j < n; j++) {
      const s = 1.2 + r() * 1.7 * (1 - Math.abs(j - (n - 1) / 2) / n); // bigger in the middle
      puffs.push({ off: v3((j - (n - 1) / 2) * 1.7 + r() * 0.6, r() * 0.7, (r() - 0.5) * 2.2), s, rot: r() * Math.PI });
    }
    clusters.push({
      pos: v3(minX + r() * (maxX - minX), roofY - 12 + r() * 7, -55 + r() * 63),
      speed: 0.25 + r() * 0.45,
      puffs,
    });
  }
  const total = clusters.reduce((n, cl) => n + cl.puffs.length, 0);
  const clouds = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshLambertMaterial({ color: PALETTE.cloud, emissive: '#3b3026', flatShading: true }),
    total,
  );
  const e = new THREE.Euler(), sc = v3(), p = v3();
  let puffs = 0;
  for (const cl of clusters) for (const pf of cl.puffs) {
    q.setFromEuler(e.set(0, pf.rot, 0));
    m.compose(p.copy(cl.pos).add(pf.off), q, sc.set(pf.s, pf.s * 0.72, pf.s));
    clouds.setMatrixAt(puffs++, m);
  }
  clouds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  function driftClouds() { // only x ever changes
    const a = clouds.instanceMatrix.array;
    let i = 12;
    for (const cl of clusters) for (const pf of cl.puffs) { a[i] = cl.pos.x + pf.off.x; i += 16; }
    clouds.instanceMatrix.needsUpdate = true;
  }
  clouds.frustumCulled = false; // instances drift; skip the stale bounding sphere
  scene.add(clouds);

  const day = new THREE.Color(PALETTE.sky), dusk = new THREE.Color(SKY.dusk);
  const cloudDay = new THREE.Color(PALETTE.cloud), cloudDusk = new THREE.Color(SKY.cloudDusk);
  return {
    city, clouds,
    /** 0 = the site's usual daylight haze, 1 = golden hour. */
    setDusk(k) {
      scene.background.lerpColors(day, dusk, k);
      scene.fog.color.copy(scene.background);
      clouds.material.color.lerpColors(cloudDay, cloudDusk, k);
    },
    update(dt) {
      for (const cl of clusters) {
        cl.pos.x += cl.speed * dt;
        if (cl.pos.x > maxX) cl.pos.x = minX;
      }
      driftClouds();
    },
  };
}
