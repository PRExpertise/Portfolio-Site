// Deck coordinates follow Folio HQ: +X along the ride, +Z towards the camera.
import * as T from 'three';
import { Parts, PALETTE, mat4, v3 } from './kit.js';
import { building, place, ROOF_Y } from './stations.js';
import { LOFT } from './studyLoft.js';
import { STUDIO } from './creativeStudio.js';

const cream = PALETTE.roof, brown = STUDIO.espresso, gold = STUDIO.brass;
const surface = new T.MeshStandardMaterial({ color: LOFT.green, roughness: .96 });
const up = v3(0, 1, 0);

function tube(p, a, b, radius) {
  const axis = b.clone().sub(a);
  const geo = new T.CylinderGeometry(radius, radius, axis.length(), 7);
  const rotation = new T.Quaternion().setFromUnitVectors(up, axis.normalize());
  p.add(geo, new T.Matrix4().compose(a.clone().lerp(b, .5), rotation, v3(1, 1, 1)));
}

function court(deck, p) {
  deck.add(new Parts().box(0, -.075, 0, 13, .15, 6.45).mesh(surface));
  // Doubles alleys, back service lines and the two split service boxes.
  p.tint(cream);
  for (const s of [-1, 1]) {
    for (const z of [2.26, 2.68]) p.box(0, .01, s*z, 11.8, .008, .055);
    for (const x of [1.74, 5.23, 5.9]) p.box(s*x, .01, 0, .055, .008, 5.41);
    p.box(s*3.82, .01, 0, 4.16, .008, .055);
    p.tint(brown).box(0, .72, s*2.8, .105, 1.44, .105)
      .box(0, .06, s*2.8, .3, .12, .3)
      .tint(gold).box(0, 1.46, s*2.8, .14, .08, .14).tint(cream);
  }
  p.box(0, 1.37, 0, .064, .075, 5.6).box(0, .69, 0, .03, .03, 5.6);
  const grid = [];
  for (let i = -28; i <= 28; i++) grid.push(v3(0,.69,i/10), v3(0,1.37,i/10));
  for (let i = 1; i <= 6; i++) grid.push(v3(0,.69+i/10,-2.8), v3(0,.69+i/10,2.8));
  deck.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(grid),
    new T.LineBasicMaterial({ color: cream, transparent: true, opacity: .62, depthWrite: false })));
}

function terrace(p) {
  p.tint(brown).box(0,-.27,0,13.7,.28,9.2);
  for (const s of [-1, 1]) {
    p.box(s*6.72,0,0,.26,.33,9.2);
    if (s < 0) p.box(0,0,-4.5,13.7,.33,.2);
    else p.box(1.2,0,4.5,11.3,.33,.2);
    for (let i = 0; i < 5; i++) {
      p.tint(i%2 ? STUDIO.deck : STUDIO.timber).box(0,-.075,s*(3.34+i*.235),13.16,.14,.225);
    }
    p.tint(brown).box(s*6.54,-.075,0,.08,.14,6.45);
    // Paired banks of hooded lamps on the far corners.
    const x = s*6.32;
    p.box(x,.44,-4,.32,.88,.32).box(x,3.95,-4,.17,.84,.17)
      .tint(cream).box(x,2.22,-4,.136,2.8,.136)
      .tint(gold).box(x,.9,-4,.21,.12,.21).box(x,3.54,-4,.21,.12,.21);
    for (const dx of [-.36,.36]) {
      p.tint(brown).boxR(x+dx,4.22,-4,.72,.54,.28,.65)
        .tint(cream).boxR(x+dx,4.12,-3.87,.61,.42,.08,.65);
      for (const d of [-.14,.14]) p.tint('#ffcf80').boxR(x+dx+d,4.08,-3.82,.22,.32,.045,.65);
    }
    p.tint(brown);
  }
  for (let i = -5; i <= 5; i++) p.box(i*1.3,.58,-4.46,.065,.96,.065);
  for (const y of [.55,1.04]) p.box(0,y,-4.46,13.1,.065,.065);
}

// A narrow cantilever from the left baseline to the cabin, clear of the playing area.
function landing(p) {
  p.tint(brown).box(-5.45,-.19,7.78,2.3,.32,6.76);
  for (let i = 0; i < 22; i++) {
    p.tint(i%2 ? STUDIO.deck : STUDIO.timber).box(-5.45,-.035,4.75+i*.295,2.26,.07,.28);
  }
  for (const x of [-6.5,-4.4]) {
    p.tint(brown).box(x,.81,7.75,.075,.08,6.36)
      .beam(v3(x,-3.4,4.4),v3(x,-.34,10.3),.16);
    for (let i = 0; i <= 5; i++) p.box(x,.4,4.6+i*1.26,.065,.8,.065);
  }
  p.tint(gold).box(-5.45,.01,10.91,2.08,.015,.09);
}

function bench(p) {
  for (const x of [-4.85,-2.35]) {
    p.tint(brown).box(x,.24,-3.88,.12,.48,.55).box(x,.7,-4.1,.09,.72,.09);
  }
  for (let i = 0; i < 3; i++) {
    p.tint(STUDIO.timber).box(-3.6,.51,-4.07+i*.19,3.2,.09,.17)
      .box(-3.6,.69+i*.16,-4.04,3.2,.135,.085);
  }
  // One racket leans against the bench, with a tube of shuttles beside it.
  const x = -2.54, z = -3.86;
  p.tint(cream).add(new T.CylinderGeometry(.17,.17,.83,10), mat4(x,.97,z))
    .tint(PALETTE.cabin).add(new T.CylinderGeometry(.175,.175,.46,10), mat4(x,.94,z))
    .tint(brown).add(new T.CylinderGeometry(.15,.15,.02,10), mat4(x,1.39,z))
    .tint(gold).add(new T.CylinderGeometry(.18,.18,.06,10), mat4(x+.34,.585,z));
}

// Local +Y runs from the grip to the head. Bake both poses into the terrace mesh.
function racket(parts, pose, color) {
  const p = new Parts();
  p.tint(brown).box(0,.61,0,.045,.53,.045)
    .tint(color).box(0,.2,0,.09,.4,.09)
    .add(new T.TorusGeometry(.32,.034,6,24), mat4(0,1.28,0,0,0,0,1,1.32,1))
    .tint(cream).box(0,.39,0,.095,.045,.095).box(0,.035,0,.095,.045,.095);
  for (let i = -3; i <= 3; i++) {
    const f = i / 4, chord = 2 * Math.sqrt(1 - f*f);
    p.box(.32*f,1.28,0,.014,.42*chord,.014)
      .box(0,1.28+.42*f,0,.32*chord,.014,.014);
  }
  for (const part of p.list) part.matrix.premultiply(pose);
  parts.list.push(...p.list);
}

export function roadBike(parts, rack = mat4(3.72,0,-3.78,0,-.25)) {
  const p = new Parts();
  const rear = v3(-.85,.55,0), front = v3(.85,.55,0), crank = v3(-.2,.47,0);
  const seat = v3(-.43,1.25,0), head = v3(.6,1.34,0), fork = v3(.66,1.12,0);
  for (const hub of [rear, front]) {
    p.tint(PALETTE.trim).add(new T.TorusGeometry(.51,.043,6,28),mat4(hub.x,.55,0))
      .tint(cream).add(new T.TorusGeometry(.467,.017,5,28),mat4(hub.x,.55,0));
    for (let i = 0; i < 5; i++) {
      const d = v3(.47*Math.cos(i*Math.PI/5),.47*Math.sin(i*Math.PI/5),0);
      tube(p,hub.clone().sub(d),hub.clone().add(d),.009);
    }
  }
  p.tint(PALETTE.cabin);
  for (const [a,b] of [[rear,seat],[rear,crank],[seat,crank],[seat,head],[crank,fork],[head,fork],[fork,front]]) tube(p,a,b,.045);
  p.tint(brown).box(-.5,1.49,0,.42,.09,.18)
    .add(new T.TorusGeometry(.14,.03,5,14),mat4(-.2,.47,.06));
  tube(p,seat,v3(-.49,1.47,0),.035);
  tube(p,head,v3(.85,1.49,0),.034);
  tube(p,v3(.85,1.49,-.24),v3(.85,1.49,.24),.032);
  for (const s of [-1,1]) {
    p.tint(brown).add(new T.TorusGeometry(.14,.035,6,10,Math.PI),mat4(.85,1.35,s*.24,0,0,-Math.PI/2))
      .box(-.2+s*.18,.47,s*.15,.14,.05,.16);
    tube(p,crank,v3(-.2+s*.18,.47,s*.15),.024);
    p.tint(PALETTE.steel).box(-.96,.04,s*.11,1,.08,.06);
    tube(p,v3(-1.4,.04,s*.11),v3(-1.16,.65,s*.11),.032);
  }
  for (const part of p.list) part.matrix.premultiply(rack);
  parts.list.push(...p.list);
}

// Keep both string beds and the cork in deck coordinates so every shot meets a racket.
function makeRally(deck) {
  const pose = mat4(4.44,.059,1.82,-Math.PI/2,0,1.05,1.24)
    .multiply(new T.Matrix4().makeRotationX(-.011));
  const rackets = [pose, mat4(-4.06,.02,-3.29,-.45,0,.16)].map((matrix,i) => {
    const parts = new Parts();
    racket(parts, mat4(0,-1.28,0), i ? gold : PALETTE.cabin);
    const mesh = parts.mesh();
    matrix.clone().multiply(mat4(0,1.28,0)).decompose(mesh.position,mesh.quaternion,mesh.scale);
    deck.add(mesh);
    return mesh;
  });
  const p = new Parts();
  p.tint(cream).add(new T.SphereGeometry(.1,10,6))
    .tint(PALETTE.cabin).add(new T.CylinderGeometry(.1,.1,.065,10), mat4(0,.064,0));
  const feather = new T.ConeGeometry(.06,.34,5).rotateX(Math.PI+.31).translate(0,.24,.124);
  for (let i=0;i<10;i++) p.tint(cream).add(feather,mat4(0,0,0,0,i*Math.PI/5));
  const shuttle = p.mesh();
  pose.multiply(mat4(.08,1.175,.107,0,0,.67)).multiply(new T.Matrix4().makeRotationX(.30))
    .decompose(shuttle.position,shuttle.quaternion,shuttle.scale);
  deck.add(shuttle);
  const rest = [...rackets,shuttle].map(m => ({ pos:m.position.clone(), rot:m.quaternion.clone() }));
  const ends = [v3(3.8,1.8,1),v3(-4,1.8,-1.1)];
  const up = v3(0,1,0), direction = v3(), turn = new T.Quaternion();
  const ease = T.MathUtils.smoothstep;
  let started = null;
  function update() {
    if (started === null) return;
    const time = Math.min(6,(performance.now()-started)/1000);
    const lift = ease(time,0,.6) * (1-ease(time,5.4,6));
    const phase = T.MathUtils.clamp((time-.6)/1.2,0,4);
    rackets.forEach((mesh,i)=>{
      const swing = Math.sin((phase-i)*Math.PI)*.46;
      mesh.position.lerpVectors(rest[i].pos,ends[i],lift);
      mesh.position.x -= swing*lift;
      turn.setFromEuler(new T.Euler(0,i ? Math.PI/2 : -Math.PI/2,swing));
      mesh.quaternion.slerpQuaternions(rest[i].rot,turn,lift);
    });
    const leg = Math.min(3,Math.floor(phase)), u = phase-leg;
    const start = ends[leg%2], end = ends[1-leg%2];
    // A fast departure and a slower descent as the skirt creates drag.
    shuttle.position.lerpVectors(start,end,u*(1.32-.32*u));
    shuttle.position.y += 8*u*(1-u);
    direction.subVectors(start,end).multiplyScalar(1.32-.64*u);
    direction.y = 8*(2*u-1);
    shuttle.quaternion.setFromUnitVectors(up,direction.normalize());
    shuttle.position.lerp(rest[2].pos,1-lift);
    shuttle.quaternion.slerp(rest[2].rot,1-lift);
    if (time === 6) started = null;
  }
  return { rackets, shuttle, update, play() { if (started === null) started = performance.now(); }, get playing() { return started !== null; } };
}

export function makeSportsCourt(S, heading) {
  const group = place(new T.Group(), S, heading);
  group.add(building({ x0:8, x1:17, z0:-6.75, z1:6.75, clutter:false }));
  const deck = new T.Group();
  deck.position.set(12.5,ROOF_Y+.44,0);
  deck.rotation.y = -Math.PI/2;
  group.add(deck);
  const p = new Parts();
  terrace(p);
  landing(p);
  court(deck,p);
  bench(p);
  roadBike(p);
  const rally = makeRally(deck);
  deck.add(p.mesh());
  const frame = (x,y,z,fov) => ({ eye:deck.localToWorld(v3(x,y,z)), target:deck.localToWorld(v3(.4,.35,.7)), fov });
  // moverMargin: how far a rally carries the rackets and shuttle from where they rest.
  return { group, rally, update:rally.update, movers:[...rally.rackets,rally.shuttle], moverMargin:2.6, shot: { ...frame(6,12,10,56), portrait:frame(10,22,14,70) } };
}
