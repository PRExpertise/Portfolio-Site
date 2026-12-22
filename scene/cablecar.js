// Chunky low-poly cable car.
//
//   root     sits on the cable at curve.getPointAt(u); yaw only (lookAt on the XZ plane)
//   ├ trolley  pulley wheels + side plates; pitches with the cable slope
//   └ swing    pendulum pivot just under the cable; hanger + cabin hang from it, always toward gravity
import * as THREE from 'three';
import { PALETTE, Parts, lambert, roundedBox, v3, clamp } from './kit.js';

export const CAR = {
  pin: 0.12,       // pivot pin below the cable centre
  hang: 1.2,       // pivot → cabin roof
  wheelR: 0.16,
  cabinH: 1.59,    // roof hump top → skirt bottom
};
CAR.bottom = -(CAR.pin + CAR.hang + CAR.cabinH); // cabin floor, relative to the cable

export const SWAY = {
  gain: 0.015,     // how strongly the car's acceleration pushes the pendulum
  damp: 1.7,       // pendulum damping (higher settles faster)
  length: 2.0,     // effective pendulum length (pivot → cabin centre of mass)
  maxPitch: 0.28,  // radians
  maxRoll: 0.2,
  wind: 0.03,      // roll amplitude of the idle wind sway
  windRate: 1.4,
};

export function makeCableCar(p = PALETTE) {
  const root = new THREE.Group();
  const trolley = new THREE.Group();
  const swing = new THREE.Group();
  swing.position.y = -CAR.pin;
  root.add(trolley, swing);

  /* Trolley: two grooved pulleys riding on top of the cable, held by side plates. */
  const wheelGeo = new THREE.CylinderGeometry(CAR.wheelR, CAR.wheelR, 0.07, 12).rotateZ(Math.PI / 2);
  const wheelMat = lambert(p.steelDark);
  const wheels = [-0.32, 0.32].map((z) => {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(0, CAR.wheelR + 0.045, z);
    w.castShadow = true;
    trolley.add(w);
    return w;
  });
  trolley.add(new Parts()
    .box(0.078, 0.1, 0, 0.035, 0.5, 0.96)   // side plates straddle the cable
    .box(-0.078, 0.1, 0, 0.035, 0.5, 0.96)
    .box(0, 0.38, 0, 0.22, 0.06, 1.02)      // top cap
    .box(0, 0.38, 0.52, 0.22, 0.12, 0.06)   // bumpers
    .box(0, 0.38, -0.52, 0.22, 0.12, 0.06)
    .box(0, -CAR.pin, 0, 0.24, 0.09, 0.12)  // pivot pin housing
    .mesh(lambert(p.trim)));

  /* Hanger: rod, knee struts and a yoke that clamps the roof. Lives in `swing`. */
  const Y = -CAR.hang;
  swing.add(new Parts()
    .box(0, 0, 0, 0.13, 0.13, 0.13)                       // knuckle at the pivot
    .box(0, Y / 2 + 0.04, 0, 0.09, CAR.hang - 0.08, 0.09) // main rod
    .beam(v3(0, Y * 0.55, 0), v3(0, Y + 0.08, 0.46), 0.05)
    .beam(v3(0, Y * 0.55, 0), v3(0, Y + 0.08, -0.46), 0.05)
    .box(0, Y + 0.06, 0, 0.12, 0.07, 1.04)                // yoke
    .box(0, Y + 0.01, 0.46, 0.1, 0.06, 0.1)
    .box(0, Y + 0.01, -0.46, 0.1, 0.06, 0.1)
    .mesh(lambert(p.trim)));

  /* Cabin: roof hump top at local +0.1, skirt bottom at -1.49. */
  const cabin = new THREE.Group();
  cabin.position.y = Y - 0.1;
  swing.add(cabin);
  const glass = new THREE.MeshPhongMaterial({ color: p.glass, shininess: 80, specular: 0x8a8a8a, flatShading: true });
  const layer = (geo, mat, y) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.y = y;
    m.castShadow = m.receiveShadow = true;
    cabin.add(m);
  };
  layer(roundedBox(1.30, 0.10, 1.50, 0.24), lambert(p.roof), 0.05);   // roof hump
  layer(roundedBox(1.74, 0.14, 1.94, 0.30), lambert(p.roof), -0.07);  // eave overhang
  layer(roundedBox(1.56, 0.56, 1.76, 0.24), glass, -0.42);            // wrap-around window band
  layer(roundedBox(1.62, 0.05, 1.82, 0.27), lambert(p.roof), -0.725); // sill
  layer(roundedBox(1.60, 0.66, 1.80, 0.26), lambert(p.cabin), -1.08); // body
  layer(roundedBox(1.615, 0.06, 1.815, 0.262), lambert(p.roof), -0.96); // body stripe
  layer(roundedBox(1.48, 0.08, 1.68, 0.22), lambert(p.trim), -1.45);  // skirt

  const details = new Parts();
  for (const sx of [-1, 1]) for (const z of [-0.42, 0.42]) details.box(sx * 0.778, -0.42, z, 0.05, 0.56, 0.09); // mullions
  for (const sz of [-1, 1]) details.box(0, -0.42, sz * 0.878, 0.09, 0.56, 0.05);
  cabin.add(details.mesh(lambert(p.cabin)));
  // Door on the camera side (local −X), with a small handle.
  cabin.add(new Parts().box(-0.82, -1.07, 0.12, 0.03, 0.6, 0.64).mesh(lambert(p.cabinDark)));
  cabin.add(new Parts().box(-0.84, -1.07, 0.36, 0.02, 0.12, 0.04).mesh(lambert(p.roof)));

  /* Motion */
  const tan = new THREE.Vector3();
  const st = { th: 0, thv: 0, ph: 0, phv: 0 };

  /** Put the car on the cable at arc-length u. */
  function place(curve, u) {
    curve.getPointAt(u, root.position);
    curve.getTangentAt(u, tan);
    root.rotation.y = Math.atan2(tan.x, tan.z);                  // yaw only: the cabin never tilts with the cable
    trolley.rotation.x = -Math.atan2(tan.y, Math.hypot(tan.x, tan.z)); // the trolley does
  }

  /** Roll the pulleys by the distance travelled along the cable. */
  function roll(ds) { for (const w of wheels) w.rotation.x += ds / CAR.wheelR; }

  /**
   * Pendulum sway. aFwd / aSide: the car's acceleration (world units/s²) along its heading and
   * toward its local +X. Accelerating swings the cabin back, braking swings it forward, and
   * curves swing it outward; wind adds a slow roll on top.
   */
  function sway(dt, elapsed, aFwd, aSide, cfg = SWAY) {
    const g = 9.8, L = cfg.length, steps = 4, h = dt / steps;
    for (let s = 0; s < steps; s++) {
      const thA = -(g / L) * Math.sin(st.th) + ((aFwd * cfg.gain) / L) * Math.cos(st.th) - cfg.damp * st.thv;
      const phA = -(g / L) * Math.sin(st.ph) - ((aSide * cfg.gain) / L) * Math.cos(st.ph) - cfg.damp * st.phv;
      st.thv += thA * h; st.th += st.thv * h;
      st.phv += phA * h; st.ph += st.phv * h;
    }
    if (Math.abs(st.th) > cfg.maxPitch) { st.th = clamp(st.th, -cfg.maxPitch, cfg.maxPitch); st.thv *= -0.3; }
    if (Math.abs(st.ph) > cfg.maxRoll) { st.ph = clamp(st.ph, -cfg.maxRoll, cfg.maxRoll); st.phv *= -0.3; }
    swing.rotation.x = st.th + Math.sin(elapsed * 0.9 + 1.3) * cfg.wind * 0.25;
    swing.rotation.z = st.ph + Math.sin(elapsed * cfg.windRate) * cfg.wind;
  }

  return { root, trolley, swing, cabin, place, roll, sway, state: st };
}
