// The Creative Studio's "Open studio" modal (Rooftop 2): four short sections, media slots and a live
// 3D viewport of the site's own cable car (wireframe / clay / final, like a modelling app's shading modes).
//
// Media: list available files in STUDIO_MEDIA (relative to public/). A slot whose file is missing
// is hidden.
import * as THREE from 'three';
import { makeCableCar } from './scene/cablecar.js';
import { PALETTE } from './scene/kit.js';
import { MAX_DPR, FPS_ACTIVE, makePacer } from './scene/pacing.js';

export const STUDIO_MEDIA = {
  edit: null,
  design: [],
};

/** The soundtrack chip: sound.js keeps every copy's label and state in step. */
export const soundChip = () =>
  '<button class="chip" type="button" data-sound-chip aria-pressed="false"><span class="chip-ico" aria-hidden="true">▶</span><span class="chip-lbl">Play soundtrack</span></button>';

const slot = ({ src, caption }, kind = 'img', extra = '') =>
  `<figure class="slot" data-slot="${kind}" data-src="${src}" ${extra}><div class="slot-media"></div>${caption ? `<figcaption>${caption}</figcaption>` : ''}</figure>`;

export function studioDetailHTML() {
  const m = STUDIO_MEDIA;
  return `
  <div class="studio">
    <section class="st-sec" aria-labelledby="st-video">
      <h3 id="st-video"><span class="st-n">01</span>Video &amp; Motion</h3>
      ${m.edit ? slot(m.edit, 'video', `data-poster="${m.edit.poster}"`) : ''}
      <p>I taught a friend to edit Instagram videos.</p>
      <a class="st-link" href="#stop-3" data-jump="3">Watch the Folio advert <span aria-hidden="true">→</span></a>
    </section>

    <section class="st-sec" aria-labelledby="st-design">
      <h3 id="st-design"><span class="st-n">02</span>Design &amp; 3D</h3>
      <div class="viewport" data-viewport>
        <canvas tabindex="0" aria-label="3D view of this site's cable car. Drag, or use the arrow keys, to turn it."></canvas>
        <div class="vp-modes" role="group" aria-label="Shading">
          <button type="button" data-mode="wire" aria-pressed="false">Wireframe</button>
          <button type="button" data-mode="clay" aria-pressed="true">Clay</button>
          <button type="button" data-mode="final" aria-pressed="false">Final</button>
        </div>
      </div>
      <p class="st-cap">Drag to rotate the cable car.</p>
      <div class="st-grid">${m.design.map((d) => slot(d)).join('')}</div>
    </section>

    <section class="st-sec" aria-labelledby="st-sound">
      <h3 id="st-sound"><span class="st-n">03</span>Sound</h3>
      <div class="track">
        <p class="track-title">Rooftops</p>
        ${soundChip()}
      </div>
      <p>I composed this site’s soundtrack in GarageBand.</p>
    </section>

    <section class="st-sec" aria-labelledby="st-talk">
      <h3 id="st-talk"><span class="st-n">04</span>Communication</h3>
      <dl class="st-facts">
        <div><dt>Model UN · UNSC</dt><dd>Honourable Mention, 6th in committee</dd></div>
        <div><dt>Public speaking</dt><dd>Live pitches and debates</dd></div>
      </dl>
    </section>
  </div>`;
}

/** Fill the media slots; omit unavailable work. */
function mountSlots(root) {
  root.querySelectorAll('[data-slot]').forEach((fig) => {
    const box = fig.querySelector('.slot-media'), src = fig.dataset.src;
    const empty = () => {
      fig.remove();
    };
    let el;
    if (fig.dataset.slot === 'video') {
      el = document.createElement('video');
      Object.assign(el, { controls: true, playsInline: true, preload: 'metadata' });
      el.poster = fig.dataset.poster;
      el.addEventListener('error', empty, { once: true });
    } else {
      el = document.createElement('img');
      el.alt = fig.querySelector('figcaption').textContent;
      el.loading = 'lazy';
      el.addEventListener('error', empty, { once: true });
    }
    el.src = src;
    box.appendChild(el);
  });
}

/* ───────── Live viewport: the cable car with three shading modes ───────── */
function matcapTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(46, 40, 4, 64, 64, 66);
  grd.addColorStop(0, '#fbf5ec');
  grd.addColorStop(0.45, '#cfc5b7');
  grd.addColorStop(1, '#5b534b');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function mountViewport(el) {
  const canvas = el.querySelector('canvas');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true }); } catch {
    el.hidden = el.nextElementSibling.hidden = true; // no WebGL, or no room for a second view: leave out the model and its caption
    return () => {};
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_DPR));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#3a3836');
  const cam = new THREE.PerspectiveCamera(28, 16 / 9, 0.1, 60);
  scene.add(new THREE.HemisphereLight('#fff3e3', '#6b625a', 1.5));
  const sun = new THREE.DirectionalLight('#ffe6c4', 2.2);
  sun.position.set(-3, 6, 4);
  scene.add(sun);
  const grid = new THREE.GridHelper(12, 24, '#55524e', '#45423f');
  grid.position.y = -3.1;
  scene.add(grid);

  const car = makeCableCar();
  scene.add(car.root);
  const own = [];
  const cableMat = new THREE.MeshLambertMaterial({ color: PALETTE.cable });
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 5, 6).rotateX(Math.PI / 2), cableMat);
  scene.add(cable);
  own.push(cable.geometry, cableMat);

  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  const clay = new THREE.MeshMatcapMaterial({ matcap: matcapTexture(), flatShading: true });
  const lineMat = new THREE.LineBasicMaterial({ color: '#f1e8d8' });
  own.push(hidden, clay, clay.matcap, lineMat);
  const meshes = [cable];
  car.root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const parts = [];
  for (const o of meshes) {
    const lines = new THREE.LineSegments(new THREE.EdgesGeometry(o.geometry, 28), lineMat);
    lines.visible = false;
    o.add(lines);
    own.push(lines.geometry);
    if (o !== cable) own.push(o.geometry);
    parts.push({ mesh: o, final: o.material, lines });
  }

  const buttons = [...el.querySelectorAll('[data-mode]')];
  function setMode(mode) {
    for (const p of parts) {
      p.mesh.material = mode === 'wire' ? hidden : mode === 'clay' ? clay : p.final;
      p.lines.visible = mode === 'wire';
    }
    grid.visible = mode !== 'final';
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  }
  const onMode = (e) => { const b = e.target.closest('[data-mode]'); if (b) setMode(b.dataset.mode); };
  el.addEventListener('click', onMode);
  setMode('clay');

  // Orbit: turns slowly on its own; drag or arrow keys to turn it yourself.
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let yaw = -0.7, drag = null, idle = 0;
  const down = (e) => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); };
  const move = (e) => { if (drag == null) return; yaw -= (e.clientX - drag) * 0.01; drag = e.clientX; idle = 0; };
  const up = () => { drag = null; };
  const key = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    yaw += e.key === 'ArrowLeft' ? 0.2 : -0.2;
    idle = 0;
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('keydown', key);

  const size = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(size);
  ro.observe(canvas);
  size();

  // Draw only while the viewport is on screen in the modal, at most 60 fps (120 Hz screens included).
  let raf = 0, last = performance.now(), t = 0, inView = true;
  const pace = makePacer();
  const io = new IntersectionObserver(([e]) => { inView = e.isIntersecting; });
  io.observe(canvas);
  const target = new THREE.Vector3(0, -1.25, 0); // the car spans +0.4 (trolley) to −2.9 (cabin floor)
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (!inView || !pace(now, FPS_ACTIVE)) { if (!inView) last = now; return; }
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now; t += dt; idle += dt;
    if (!still && drag == null && idle > 1.5) yaw += dt * 0.35;
    if (!still) car.sway(dt, t, 0, 0);
    cam.position.set(target.x + Math.sin(yaw) * 10, target.y + 2.2, target.z + Math.cos(yaw) * 10);
    cam.lookAt(target);
    renderer.render(scene, cam);
  }
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    io.disconnect();
    el.removeEventListener('click', onMode);
    for (const p of parts) p.mesh.material = p.final; // the car's own materials are shared with the ride: never disposed here
    own.forEach((x) => x.dispose());
    renderer.dispose();
    renderer.forceContextLoss();
  };
}

/** Call after the modal's HTML is in the page (and the dialog is open, so the viewport has a size). */
export function mountStudioDetail(root, { sound } = {}) {
  mountSlots(root);
  // A video's own sound takes over: the soundtrack dips while it plays and comes back after.
  const playingVideos = new Set();
  const duck = (e) => {
    if (e.type === 'play') playingVideos.add(e.target); else playingVideos.delete(e.target);
    sound?.duck?.(playingVideos.size > 0);
  };
  for (const type of ['play', 'pause', 'ended']) root.addEventListener(type, duck, true);
  const vp = root.querySelector('[data-viewport]');
  const stop = vp ? mountViewport(vp) : null;
  return () => {
    root.querySelectorAll('video').forEach((v) => v.pause());
    for (const type of ['play', 'pause', 'ended']) root.removeEventListener(type, duck, true);
    playingVideos.clear();
    sound?.duck?.(false);
    stop?.();
  };
}
