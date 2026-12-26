import { bindInteractions } from './interactions.js';
import { createFolioHQ } from './scene/createFolioHQ.js';
import { folioDetail } from './folio.js';
import * as THREE from 'three';
import { v3, clamp } from './scene/kit.js';
import { STATIONS, buildRoute, makeCables } from './scene/route.js';
import { makeCableCar } from './scene/cablecar.js';
import { makeDeparture, makeRooftop, ROOF_Y } from './scene/stations.js';
import { makeStudyLoft, SUBJECTS, LOFT } from './scene/studyLoft.js';
import { makeCreativeStudio, STUDIO_SKILLS } from './scene/creativeStudio.js';
import { makeSportsCourt } from './scene/sportsCourt.js';
import { makeSignalTower, BOOKS } from './scene/signalTower.js';
import { libraryDetail } from './library.js';
import { makeTerminal } from './scene/terminal.js';
import { makeSky } from './scene/sky.js';
import { MAX_DPR, FPS_ACTIVE, FPS_IDLE, makePacer } from './scene/pacing.js';
import { createLighting } from './scene/lighting.js';
import { initSound } from './sound.js';
import { studioDetailHTML, mountStudioDetail, soundChip } from './studio.js';

/* ───────────── Content: edit these (one entry per rooftop, after the departure platform) ─────────────
   title, body, color (eyebrow swatch + placeholder canopy) are required. Optional:
   subtitle, tags [{ label, color }], tagsLabel (what the pills are, for screen readers),
   side ('l' | 'r': which side the card sits),
   slowPass (stops/s: the car crawls past this rooftop even when riding through),
   slowInner / slowOuter (stops: override CFG's braking range for this rooftop; a bigger slowOuter
     starts braking earlier),
   springRate (a softer spring near this rooftop, below CFG.springRate, makes the final settle longer
     and gentler; blended in over the same braking range),
   park (world units: stop the car this far short of the rooftop instead of docking on it),
   open (the card's modal button label; false = no button and the rooftop isn't clickable),
   soundChip (true = an inline soundtrack chip beside the button),
   detail ({ html(), mount(root, { sound }) → cleanup }: rich modal content instead of the card copy),
   build (scene builder; defaults to a plain rooftop block). */
const STOPS = [
  {
    title: 'The Study Loft',
    subtitle: 'IGCSE (2025–2027)',
    body: 'I built my own study routine and averaged 90%+ across five subjects.',
    tags: SUBJECTS,
    tagsLabel: 'Subjects',
    color: '#b84a39',
    side: 'r',
    slowPass: 0.45,
    open: false,
    build: makeStudyLoft,
  },
  {
    title: 'The Creative Studio',
    subtitle: 'Video · 3D · Design · Sound · Pitching',
    body: 'I edit video, model in Blender and design in Affinity. I also composed the soundtrack for this ride.',
    tags: STUDIO_SKILLS,
    tagsLabel: 'Skills',
    color: '#dfa13a',
    side: 'r',
    slowPass: 0.28,        // a long, gentle stop: crawl in slowly…
    slowOuter: 1.0,        // …braking from as soon as the car leaves the Study Loft…
    springRate: 1.6,       // …and settling softly onto the ledge
    park: 6.2,             // brake to a stop just short of the roof's left ledge, out of the side view
    open: 'Open studio',
    soundChip: true,
    detail: { html: studioDetailHTML, mount: mountStudioDetail },
    build: makeCreativeStudio,
  },
  {
    title: 'Folio', subtitle: 'Offline Personal Health Record · Android App',
    body: 'I built Folio on my own to keep prescriptions, allergies and medical history handy at appointments.',
    tags: ['14-day test', '12 testers', 'Local-only', 'One-time purchase'].map((label, i) =>
      ({ label, color: ['#c99a4b', '#694737', '#35422d', '#4a3525'][i] })),
    tagsLabel: 'Product and testing', color: '#35422d', side: 'r',
    slowPass: 0.32, springRate: 2, park: 4.3,
    open: 'Open Folio →', detail: folioDetail, build: createFolioHQ,
  },
  {
    title: 'The Sports Rooftop',
    subtitle: 'Badminton & road cycling',
    body: 'I play badminton daily, organize weekly matches and ran a doubles tournament for my age group. I also cycle 10 km solo each week.',
    color: LOFT.green, side: 'r', open: false,
    slowPass: .35, springRate: 2, park: 5.6,
    build: makeSportsCourt,
  },
  {
    title: 'The Signal Tower Library',
    subtitle: 'What I’m reading',
    body: 'Morgan Housel changed how I think about money and decisions. I’m now reading Surrounded by Idiots.',
    tags: BOOKS.map(({ title, color }) => ({ label: title, color })),
    tagsLabel: 'Books', color: LOFT.green, side: 'r',
    slowPass: .3, slowOuter: 1, springRate: 1.8, park: 5.2,
    open: 'Open the shelf', detail: libraryDetail, build: makeSignalTower,
  },
  {
    title: 'Let’s keep in touch.', subtitle: 'Nikunj Dulani · Mumbai',
    email: 'prexpertise72@gmail.com',
    color: '#cb3929', side: 'r', build: makeTerminal, slowPass: .34, springRate: 2,
    open: 'Open mailbox',
  },
];

/* ───────────── Knobs ───────────── */
const CFG = {
  springRate: 3.2,       // how quickly the car chases the scroll position (critically damped spring)
  maxSpeed: 1.4,         // stops per second: long jumps travel at a believable pace
  cardWindow: 0.12,      // the car must be this close to a stop (in stops)…
  cardSpeed: 0.25,       // …and slower than this (stops/s) for the card to pop in
  camOffset: [-6, 8, 19],
  camFitAspect: 1.3,     // below this aspect ratio the camera pulls back so the scene still fits
  camPortraitScale: 1.7, // extra pull-back on phones
  frameX: 0.3,           // shift the car sideways (fraction of half the view) away from the active card
  shotReach: 0.5,        // a rooftop's close-up (e.g. the Study Loft) blends in over this many stops (≤ 0.5)
  slowInner: 0.22,       // slowPass: full crawl within this many stops of the rooftop…
  slowOuter: 0.85,       // …easing back to maxSpeed by here
  framePortraitY: 0.32,  // lift the car above the bottom-sheet card on phones
  sunOffset: [-18, 34, 24],
  // Golden hour: the light turns between these two points of the ride (in stops) and stays that way.
  dusk: { from: 4.2, to: 4.85, sunOffset: [-27, 21, 20], sun: '#ffb877', sunLevel: 2.1, sky: '#ffd9b4', ground: '#7d6257', skyLevel: .95 },
};

/* ───────────── DOM: one section + card per rooftop ───────────── */
const stopsEl = document.getElementById('stops');
const tagItems = (tags = []) => tags.map((t) => `<li class="tag"><span class="dot" style="background:${t.color}"></span>${t.label}</li>`).join('');
const tagList = (tags, label = 'Tags') => tags?.length ? `<ul class="tags" aria-label="${label}">${tagItems(tags)}</ul>` : '';
function cardActions(s, i) {
  const open = s.open === false ? '' : `<button class="btn" type="button" data-open="${i}">${s.open ?? 'Open'}</button>`;
  const chip = s.soundChip ? soundChip() : '';
  return open || chip ? `<div class="actions">${open}${chip}</div>` : '';
}
STOPS.forEach((s, i) => {
  const n = String(i + 1).padStart(2, '0');
  const sec = document.createElement('section');
  sec.className = 'stop';
  sec.id = `stop-${i + 1}`;
  sec.dataset.stop = i + 1;
  sec.dataset.side = s.side ?? (i % 2 === 0 ? 'l' : 'r');
  sec.setAttribute('aria-label', `Rooftop ${n}: ${s.title}`);
  sec.innerHTML = `
    <article class="card">
      <p class="eyebrow"><span class="swatch" style="background:${s.color}"></span>Rooftop ${n}</p>
      <h2>${s.title}</h2>
      ${s.subtitle ? `<p class="sub">${s.subtitle}</p>` : ''}
      ${s.build === makeTerminal ? '' : `<p>${s.body}</p>`}
      ${tagList(s.tags, s.tagsLabel)}
      ${cardActions(s, i)}
    </article>`;
  if (s.build === makeTerminal) {
    sec.querySelector('.actions').insertAdjacentHTML('beforeend', '<a class="pill" href="#stop-0" data-jump="0">↺ Ride again</a>');
  }
  stopsEl.appendChild(sec);
});
const routeMenu = document.getElementById('route-menu');
routeMenu.innerHTML = ['Departure', ...STOPS.slice(0,-1).map(s => s.title), 'Contact'].map((label, i) =>
  `<a href="#stop-${i}" data-jump="${i}"><span>${String(i).padStart(2,'0')}</span>${label}</a>`).join('');
const sections = [...document.querySelectorAll('.stop')];
const cards = sections.map((s) => s.querySelector('.card'));
const sides = sections.map((s) => s.dataset.side);
const stopN = document.getElementById('stop-n');

for (const card of cards) card.inert = !card.classList.contains('is-on');

const dialog = document.getElementById('detail');
const richEl = document.getElementById('detail-rich');
let savedY = 0, unmountRich = null;
let mailSlot = null; // where the mailbox's slot is on screen, once there's a mailbox
// A stop with `detail` gets its own content (sections, media, a 3D viewport) in a wider modal;
// otherwise the modal repeats the card's copy.
function openDetail(i) {
  const s = STOPS[i];
  if (s.open === false) return;
  document.getElementById('detail-n').textContent = `Rooftop ${String(i + 1).padStart(2, '0')}`;
  document.getElementById('detail-title').textContent = s.build === makeTerminal ? 'Thanks for visiting.' : s.title;
  const body = document.getElementById('detail-body'), sub = document.getElementById('detail-sub'), tags = document.getElementById('detail-tags');
  body.textContent = s.body;
  body.hidden = !!s.detail;
  sub.textContent = s.subtitle ?? '';
  sub.hidden = !s.subtitle || !!s.detail || s.build === makeTerminal;
  tags.innerHTML = tagItems(s.tags);
  tags.setAttribute('aria-label', s.tagsLabel ?? 'Tags');
  tags.hidden = !s.tags?.length || !!s.detail;
  unmountRich?.();
  unmountRich = null;
  richEl.innerHTML = s.detail ? s.detail.html() : '';
  richEl.hidden = !s.detail;
  dialog.classList.toggle('is-rich', !!s.detail);
  dialog.classList.toggle('letter', s.build === makeTerminal);
  if (s.build === makeTerminal) {
    const link = document.createElement('a');
    link.href = 'mailto:' + s.email;
    link.textContent = s.email;
    body.replaceChildren(link);
    const slot = mailSlot?.();
    if (slot) {
      dialog.style.setProperty('--slot-x', slot.x * VW / 2 + 'px');
      dialog.style.setProperty('--slot-y', -slot.y * VH / 2 + 'px');
    }
  }
  if (!dialog.open) {
    savedY = scrollY;
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  if (s.detail) {
    unmountRich = s.detail.mount(richEl, { sound });
    sound.renderChips();
  }
}
// Opening/closing the dialog moves focus, which can nudge the scroll position. Put it back.
dialog.addEventListener('close', () => {
  unmountRich?.();
  unmountRich = null;
  richEl.innerHTML = '';
  scrollTo(0, savedY);
  requestAnimationFrame(() => scrollTo(0, savedY));
});
stopsEl.addEventListener('click', (e) => {
  const b = e.target.closest('[data-open]');
  if (b) openDetail(Number(b.dataset.open));
});
const sound = initSound({
  src: 'audio/soundtrack.mp3',
  startBtn: document.getElementById('sound-start'),
  toggleBtn: document.getElementById('sound-toggle'),
  hint: document.getElementById('sound-hint'),
});

/* ───────────── Scene ───────────── */
const canvas = document.getElementById('scene');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (error) {
  // No WebGL here, so no ride: show the same cards as an ordinary page. Everything set up so far (links,
  // modals, soundtrack) works without the scene; everything after this line needs it.
  document.documentElement.classList.add('no-ride');
  for (const card of cards) { card.inert = false; card.classList.add('is-on'); }
  throw error;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_DPR));
renderer.debug.checkShaderErrors = location.hostname === 'localhost'; // asking makes the browser wait for each shader
// Nearest first, so whatever ends up hidden is rejected before it's shaded.
renderer.setOpaqueSort((a, b) => a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id);
const scene = new THREE.Scene();
const FOV = 45;
const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 400);

const hemi = new THREE.HemisphereLight('#fff3e3', '#a8968a', 1.3);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#ffe6c4', 2.0);
scene.add(sun, sun.target); // its shadows are drawn by scene/lighting.js

const route = buildRoute(STATIONS, undefined, { park: [0, ...STOPS.map((s) => s.park ?? 0)] });
const cables = makeCables(route);
scene.add(cables);
const avgY = STATIONS.reduce((s, p) => s + p.y, 0) / STATIONS.length;
const sky = makeSky(scene, { stations: STATIONS, roofY: avgY + ROOF_Y });

// Day → golden hour. Only colours, levels and the sun's angle change, so no shader is rebuilt.
const DAY = { sunOffset: v3(...CFG.sunOffset), sun: sun.color.clone(), sunLevel: sun.intensity, sky: hemi.color.clone(), ground: hemi.groundColor.clone(), skyLevel: hemi.intensity };
const DUSK = { sunOffset: v3(...CFG.dusk.sunOffset), sun: new THREE.Color(CFG.dusk.sun), sky: new THREE.Color(CFG.dusk.sky), ground: new THREE.Color(CFG.dusk.ground) };
const sunOffset = DAY.sunOffset.clone();
let duskNow = 0;
const twilight = new THREE.Color('#9285bd'), haze = new THREE.Color('#a77676');
let nightNow = 0;
function setDusk(k, night) {
  if (k === duskNow && night === nightNow) return;
  nightNow = night;
  duskNow = k;
  sky.setDusk(k);
  scene.fog.color.lerp(haze, night);
  scene.background.lerp(haze, night);
  rooftops.at(-1).setNight(night);
  sunOffset.lerpVectors(DAY.sunOffset, DUSK.sunOffset, k);
  sun.color.lerpColors(DAY.sun, DUSK.sun, k);
  sun.intensity = DAY.sunLevel + (CFG.dusk.sunLevel - DAY.sunLevel) * k;
  sun.intensity *= 1 - night * .32;
  hemi.color.lerpColors(DAY.sky, DUSK.sky, k).lerp(twilight, night * .65);
  hemi.groundColor.lerpColors(DAY.ground, DUSK.ground, k);
  hemi.intensity = DAY.skyLevel + (CFG.dusk.skyLevel - DAY.skyLevel) * k;
}

const departure = makeDeparture(STATIONS[0], route.headings[0]);
scene.add(departure.group);
const rooftops = STOPS.map((s, i) => {
  const S = STATIONS[i + 1], f = route.headings[i + 1];
  const r = s.build ? s.build(S, f, { route, stop: i + 1, sound }) : makeRooftop(S, f, s.color, { seed: 11 + i, last: i === STOPS.length - 1 });
  r.group.userData.stop = i;
  scene.add(r.group);
  return r;
});
// Per-stop close-ups, indexed by stop (0 = departure). A rooftop can return `shot: { eye, target,
// fov?, portrait? }` (world space, with the car docked); near that stop the camera blends into it.
// The eye is mounted on the car (it keeps its offset from the car, so the car can never run into it)
// while the aim stays on the rooftop: as the car glides past, the camera pans to keep the room in
// view. On phones the shot is pulled back to fit, unless it brings its own `portrait` framing
// (same fields), which is used as it is.
// The eye is stored relative to where the car stops (the station, or its park point), the aim
// relative to the station.
const stopAt = (k) => route.mainCurve.getPointAt(route.stopU[k]);
const toFraming = (s, i) => ({
  eye: s.eye.clone().sub(stopAt(i + 1)),
  target: s.target.clone().sub(STATIONS[i + 1]),
  fov: s.fov ?? FOV,
  widen: !!s.widen, // fit narrow screens with a wider lens, not by pulling the eye back
});
const framing = [null, ...rooftops.map((r, i) => !r.shot ? null : {
  ...toFraming(r.shot, i),
  portrait: r.shot.portrait ? toFraming(r.shot.portrait, i) : null,
})];
const bullwheels = [departure.wheel, rooftops.at(-1).wheel].filter(Boolean);

const car = makeCableCar();
scene.add(car.root);

mailSlot = () => rooftops.at(-1).mailbox.localToWorld(v3(0,1.78,.43)).project(camera);

// From here on only each rooftop's `movers` may change position.
const lighting = createLighting({
  renderer, scene, sun, hemi, car: car.root, stations: [departure, ...rooftops], backdrop: [cables, sky.city, sky.clouds],
  sunPath: (k) => v3().lerpVectors(DAY.sunOffset, DUSK.sunOffset, k),
});

// Upload every texture as soon as it exists rather than the first time it comes into view (which
// would hitch mid-ride, e.g. as the camera swings into a close-up).
function uploadTextures() {
  scene.traverse((o) => {
    const mats = o.material ? [].concat(o.material) : [];
    for (const m of mats) for (const k of ['map', 'emissiveMap']) {
      const t = m[k];
      if (t?.image && !t.userData.uploaded) { renderer.initTexture(t); t.userData.uploaded = true; }
    }
  });
}
THREE.DefaultLoadingManager.onLoad = uploadTextures;
// Console handle for tuning: __ride.car.state (pendulum), __ride.progress, __ride.vel, __ride.seek(3),
// __ride.framing[k] (stop k's close-up: eye/target relative to its station, fov; .portrait for
// phones, when the rooftop has one) to reframe live,
// __ride.sound.level() (the soundtrack's low end, which drives the studio speakers).
window.__ride = {
  car, route, scene, camera, framing, sound, renderer,
  get progress() { return progress; },
  get vel() { return vel; },
  seek,
};

/* ───────────── Scroll → progress (critically damped spring) ───────────── */
function seek(k) {
  scrollTo(0, tops[k]);
  progress = k;
  vel = accel = 0;
  lastU = route.uAt(k);
  first = true;
}
let tops = [], heldStop = 0; // heldStop: where the page is scrolled to, in stops
/** Find the sections again. If their heights changed (a phone turned on its side), stay at the same stop. */
function measure() {
  const before = tops, k = Math.floor(heldStop);
  tops = sections.map((s) => s.offsetTop);
  if (before.length && before[1] !== tops[1]) {
    scrollTo(0, tops[k] + ((tops[k + 1] ?? tops[k]) - tops[k]) * (heldStop - k));
    if (dialog.open) savedY = scrollY;
  }
  syncSteps();
}
// Fractional stop index from scrollY, e.g. 2.5 = halfway between stops 2 and 3.
function targetProgress() {
  const y = scrollY;
  for (let k = 0; k < tops.length - 1; k++) {
    if (y < tops[k + 1]) return k + Math.max(0, (y - tops[k]) / (tops[k + 1] - tops[k]));
  }
  return tops.length - 1;
}

const steps = document.querySelectorAll('[data-step]');
for (const button of steps) {
  button.addEventListener('click', () => {
    const target = targetProgress();
    const next = button.dataset.step === '1' ? Math.floor(target) + 1 : Math.ceil(target) - 1;
    scrollTo({ top: tops[clamp(next, 0, STOPS.length)], behavior: 'instant' });
  });
}
function syncSteps() {
  heldStop = targetProgress();
  steps[0].disabled = heldStop === 0;
  steps[1].disabled = heldStop === STOPS.length;
}

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let progress = 0, vel = 0, accel = 0; // stops, stops/s, stops/s²

const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Speed limit at p: maxSpeed, except near rooftops with slowPass, where it eases down to a crawl. */
function speedCap(p) {
  let cap = CFG.maxSpeed;
  STOPS.forEach((s, i) => {
    if (!s.slowPass) return;
    const k = smooth(s.slowInner ?? CFG.slowInner, s.slowOuter ?? CFG.slowOuter, Math.abs(p - (i + 1)));
    cap = Math.min(cap, s.slowPass + (CFG.maxSpeed - s.slowPass) * k);
  });
  return cap;
}

/** Spring rate at p: CFG.springRate, softened near rooftops that set their own springRate. */
function springAt(p) {
  let w = CFG.springRate;
  STOPS.forEach((s, i) => {
    if (!s.springRate) return;
    const k = smooth(s.slowInner ?? CFG.slowInner, s.slowOuter ?? CFG.slowOuter, Math.abs(p - (i + 1)));
    w = Math.min(w, s.springRate + (CFG.springRate - s.springRate) * k);
  });
  return w;
}

function stepProgress(dt) {
  const target = targetProgress();
  if (reduceMotion.matches) { progress = target; vel = accel = 0; return; }
  const w = springAt(progress), v0 = vel, cap = speedCap(progress);
  vel = clamp(vel + (w * w * (target - progress) - 2 * w * vel) * dt, -cap, cap);
  progress += vel * dt;
  accel = (vel - v0) / dt;
  if (Math.abs(target - progress) < 1e-4 && Math.abs(vel) < 1e-3) { progress = target; vel = 0; }
}

// The canvas is sized to the large viewport (100lvh), so a phone's URL bar sliding in and out
// doesn't change it: no drawing-buffer reallocation mid-scroll. VW/VH are its CSS size.
let VW = 0, VH = 0, resized = false; // resized: the canvas is blank until the next frame
function resize() {
  measure();
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  if (w === VW && h === VH) return;
  VW = w; VH = h; resized = true;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
progress = targetProgress();

const updateInteractions = bindInteractions({
  rooftops, cards, canvas, camera, sound, reduced: reduceMotion, openDetail,
});

// "Jump to Folio" (on the departure card and in the studio modal): move the page instantly; the car
// then rides there at its own pace. From inside the modal, close it and land on the new stop.
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-jump]');
  if (!a) return;
  e.preventDefault();
  const destination = Number(a.dataset.jump);
  if (routeMenu.contains(a) || destination === 0) {
    routeMenu.hidePopover();
    seek(destination);
    return;
  }
  const top = tops[destination];
  if (dialog.open) { savedY = top; dialog.close(); } else scrollTo({ top, behavior: 'instant' });
});

/* ───────────── Loop ───────────── */
const T = v3(), T1 = v3(), T2 = v3(), A = v3(), aSmooth = v3();
const fwd = v3(), sideX = v3();
const camPos = v3(), camLook = v3(), want = v3(), look = v3(), shotEye = v3(), shotLook = v3();
const lastCar = v3(), carMoved = v3();
const camOffset = v3(...CFG.camOffset);
let frameX = 0, lastU = route.uAt(progress), last = performance.now(), elapsed = 0, first = true;

/** The car's acceleration in world units/s²: along the cable (spring) + centripetal (curves). */
function carAcceleration(u) {
  const ups = route.unitsPerStop(progress);
  const speed = vel * ups;
  route.mainCurve.getTangentAt(u, T);
  const d = 0.002, ua = clamp(u - d, 0, 1), ub = clamp(u + d, 0, 1);
  route.mainCurve.getTangentAt(ua, T1);
  route.mainCurve.getTangentAt(ub, T2);
  const ds = (ub - ua) * route.length;
  return A.copy(T).multiplyScalar(accel * ups).addScaledVector(T2.sub(T1), (speed * speed) / ds);
}

// Frame pacing: 60 fps while anything moves, 30 fps once the car is parked and the camera has settled
// (ambient motion only). Scrolling wakes it straight back up.
const pace = makePacer();
let settled = false, shownN = '';
addEventListener('scroll', () => { settled = false; syncSteps(); }, { passive: true });
function tick(now) {
  requestAnimationFrame(tick);
  // A full-size modal covers the ride: hold the last frame and leave the GPU to the modal's own viewport.
  if (unmountRich && !resized) return;
  if (!pace(now, settled ? FPS_IDLE : FPS_ACTIVE)) return;
  frame(now);
  resized = false;
}

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05) || 0.016;
  last = now;
  elapsed += dt;
  const cut = first; // a jump, not a ride

  stepProgress(dt);
  const u = clamp(route.uAt(progress), 0, 1);

  // Car on the cable, pulleys + bullwheels turning with the distance travelled.
  car.place(route.mainCurve, u);
  const ds = (u - lastU) * route.length;
  lastU = u;
  car.roll(ds);
  for (const w of bullwheels) w.rotation.y -= ds / 1.3;

  // Pendulum sway from the car's real acceleration, expressed in its own (yaw-only) frame.
  aSmooth.lerp(carAcceleration(u), 1 - Math.exp(-dt / 0.05));
  const yaw = car.root.rotation.y;
  fwd.set(Math.sin(yaw), 0, Math.cos(yaw));
  sideX.set(Math.cos(yaw), 0, -Math.sin(yaw));
  car.sway(dt, elapsed, reduceMotion.matches ? 0 : aSmooth.dot(fwd), reduceMotion.matches ? 0 : aSmooth.dot(sideX));

  // Keep neighbouring scenes live through the camera blend. Distant screens and
  // speaker cones can skip canvas uploads and audio analysis until the approach.
  if (progress < 1.5) departure.lamp.update(elapsed);
  for (let i = 0; i < rooftops.length; i++) {
    if (Math.abs(progress - (i + 1)) < 1.5) rooftops[i].update?.(elapsed, dt);
  }
  sky.update(dt);
  setDusk(smooth(CFG.dusk.from, CFG.dusk.to, progress), smooth(5.05, 6, progress));

  // Camera: elevated 3/4 side view that follows the car, or a rooftop's close-up near its stop.
  const portrait = VW <= 640;
  const nearest = clamp(Math.round(progress), 0, sections.length - 1);
  const fit = clamp(CFG.camFitAspect / camera.aspect, 1, 2) * (portrait ? CFG.camPortraitScale / 1.6 : 1);
  want.copy(car.root.position).addScaledVector(camOffset, fit);
  look.copy(car.root.position).addScaledVector(T, 1.2);
  look.y -= 1.9; // aim at the cabin, not the cable
  // Look down the span as the studio falls away, then hand off to the HQ close-up.
  const approach = smooth(2.1, 2.46, progress) * (1 - smooth(2.5, 2.9, progress));
  look.lerp(STATIONS[3], approach * .32);
  // Look up at the Signal Tower on the climb, so its lantern and beam arrive before the rooftop does.
  look.y += 4.2 * smooth(4.2, 4.6, progress) * (1 - smooth(4.6, 4.95, progress));
  const fr = portrait ? framing[nearest]?.portrait ?? framing[nearest] : framing[nearest];
  const cardShift = nearest >= 1 && nearest <= 6 && !portrait ? clamp(375 / VW, CFG.frameX, .5) : CFG.frameX;
  let pull = fr && fr === framing[nearest] ? fit * ((1 - CFG.frameX) / (1 - cardShift)) : 1; // a portrait framing is already made for phones
  // Scale the entire court view to preserve the sightline over the return cable.
  if (nearest === 4) {
    pull = portrait ? Math.max(.9, .505 / camera.aspect)
      : Math.max(1, 1.05 / (camera.aspect * (1 - cardShift)));
  }
  if (nearest === 5 && portrait) pull = Math.max(1, .48 / camera.aspect);
  let fov = fr?.fov ?? FOV;
  if (fr?.widen) {
    fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * pull));
    pull = 1;
  }
  const ws = fr ? 1 - smooth(0, CFG.shotReach, Math.abs(progress - nearest)) : 0;
  if (ws > 0) {
    // Close-up. Narrow screens pull it back horizontally only: the eye keeps its height, so
    // whatever the shot keeps above the frame (at the Study Loft, the cables) stays above it.
    shotLook.copy(STATIONS[nearest]).add(fr.target);
    shotEye.copy(fr.eye).sub(fr.target);
    if (nearest === 4) shotEye.multiplyScalar(pull);
    else { shotEye.x *= pull; shotEye.z *= pull; }
    shotEye.add(fr.target).add(car.root.position);
    // Drop to the shot's height first, then glide in: the height eases in faster than the rest,
    // so the dive passes well under anything above the shot (the Study Loft's cables).
    const wy = 1 - (1 - ws) ** 2;
    want.set(want.x + (shotEye.x - want.x) * ws, want.y + (shotEye.y - want.y) * wy, want.z + (shotEye.z - want.z) * ws);
    look.lerp(shotLook, ws);
  }
  camera.fov = FOV + (fov - FOV) * ws; // setViewOffset below rebuilds the projection
  // Move the car away from the card with a lens shift (off-axis projection), not by sliding the
  // camera: the viewpoint stays put, so what sits in front of what is the same at every screen size.
  const fxTarget = portrait ? 0 : (sides[nearest] === 'r' ? 1 : -1) * cardShift;
  frameX = first ? fxTarget : frameX + (fxTarget - frameX) * (1 - Math.exp(-3 * dt));
  // Leave sky for the opening title, easing back to the card framing as we depart.
  const lift = CFG.framePortraitY + .1 * (1-smooth(0,.5,Math.abs(progress-5))) - .14 * smooth(5.5, 6, progress);
  const fy = THREE.MathUtils.lerp(portrait ? -.04 : -.26, portrait ? lift : 0,
    THREE.MathUtils.smoothstep(progress, 0, .85));
  camera.setViewOffset(VW, VH, (frameX * VW) / 2, (fy * VH) / 2, VW, VH);
  // As a close-up blends in, the camera stops trailing the car and rides with it, so it never
  // drifts into the cabin when the car comes back towards it.
  carMoved.subVectors(car.root.position, first ? car.root.position : lastCar);
  lastCar.copy(car.root.position);
  camPos.addScaledVector(carMoved, ws);
  if (first) { camPos.copy(want); camLook.copy(look); first = false; }
  const k = 1 - Math.exp(-4 * dt);
  camPos.lerp(want, k);
  camLook.lerp(look, k);
  camera.position.copy(camPos);
  camera.lookAt(camLook);

  // The sun is a direction: it travels with the car.
  sun.target.position.copy(car.root.position);
  sun.position.copy(car.root.position).add(sunOffset);

  // Card popups: only once the car has (nearly) docked.
  const on = Math.abs(progress - nearest) < CFG.cardWindow && Math.abs(vel) < CFG.cardSpeed ? nearest : -1;
  cards.forEach((c, i) => {
    if (c.inert === (i !== on)) return;
    c.inert = i !== on;
    c.classList.toggle('is-on', i === on);
  });
  const n = String(nearest).padStart(2, '0');
  if (n !== shownN) {
    stopN.textContent = shownN = n;
    routeMenu.querySelector('[aria-current]')?.removeAttribute('aria-current');
    routeMenu.children[nearest].setAttribute('aria-current', 'step');
  }

  updateInteractions(dt, on - 1);

  // Parked with the camera at rest: drop to the idle frame rate.
  settled = vel === 0 && camPos.distanceToSquared(want) < 1e-6 && camLook.distanceToSquared(look) < 1e-6
    && Math.abs(frameX - fxTarget) < 1e-4;
  lighting.update(progress, cut);
  renderer.render(scene, camera);
}

// Compile every shader up front (in parallel where the browser supports it) so no material compiles
// for the first time mid-ride, then start the loop.
uploadTextures();
renderer.compileAsync(scene, camera).catch(() => {}).finally(() => requestAnimationFrame(tick));
