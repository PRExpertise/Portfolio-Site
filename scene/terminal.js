import * as T from 'three';
import { Parts, mat4, v3, roundedBox, rng } from './kit.js';
import { makeRooftop, DECK_TOP } from './stations.js';
import { roadBike } from './sportsCourt.js';

export function makeTerminal(S, heading) {
  const station = makeRooftop(S, heading, '#24434a', { last: true, seed: 16 });
  const deck = new T.Group();
  deck.rotation.y = -Math.PI / 2;
  deck.position.y = DECK_TOP;
  station.group.add(deck);
  const p = new Parts(), bulbs = new Parts();
  const iron = '#263239', gold = '#e2a04d';
  // Timber apron in front of the platform, clear of the returning cable.
  p.tint(iron).box(1,-.23,3.25,9.98,.38,3.38); // just inside the planks' ends
  for (let i=0; i<40; i++) p.tint(i%2 ? '#b6774b' : '#ab6c42').box(-3.875+i*.25,-.04,3.25,.244,.08,3.4);
  for (const x of [-3.94,5.94]) {
    p.tint(iron).box(x,.94,3.24,.07,.07,3.4);
    for (let i=0;i<6;i++) p.box(x,.47,1.6+i*.66,.05,.94,.05);
  }
  // Slatted bench and a canvas bag.
  for (const x of [2,4]) p.tint(iron).box(x,.26,2.45,.12,.52,.68).box(x,.69,2.16,.09,1.2,.09);
  for (let i=0;i<4;i++) p.tint('#bf7641').box(3,.54,2.21+i*.18,2.7,.1,.16).box(3,.72+i*.17,2.19,2.7,.14,.1);
  p.tint('#4d6152').add(roundedBox(.61,.71,.41,.12),mat4(3.7,.95,2.54))
    .tint('#835735').box(3.7,.82,2.76,.5,.31,.09).box(3.7,1.35,2.54,.23,.09,.07)
    .tint(gold).box(3.7,.98,2.82,.1,.09,.02);
  roadBike(p, mat4(-2.63,0,2.86,0,-.27,0,.86));

  // Enamel post box with a raised flag and a brass-edged letter slot.
  const mail = new Parts();
  mail.tint(iron).box(0,.5,0,.19,1,.19).box(0,.07,0,.73,.14,.65)
    .tint('#cb3929').add(roundedBox(1.16,1.18,.78,.13),mat4(0,1.48,0))
    .tint('#87291f').add(roundedBox(1.26,.15,.88,.14),mat4(0,2.08,0))
    .tint(gold).box(0,1.78,.406,.9,.19,.04).box(.64,2.04,0,.06,.92,.06)
    .box(.81,2.42,0,.35,.2,.06).tint(iron).box(0,1.78,.432,.78,.094,.02)
    .tint('#ffebbf').box(0,1.34,.4,.56,.34,.04);
  for (const x of [-.27,.27]) mail.tint('#a23223').beam(v3(x,1.5,.426),v3(0,1.29,.426),.027);
  station.mailbox = mail.mesh();
  station.mailbox.position.set(.95,0,3.85);
  deck.add(station.mailbox);

  // Illuminated station nameplate.
  const canvas = document.createElement('canvas');
  canvas.width=1024; canvas.height=128;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#172e34'; ctx.fillRect(0,0,1024,128);
  ctx.fillStyle='#ffdf9c'; ctx.font='bold 76px system-ui'; ctx.textAlign='center';
  ctx.fillText('NIKUNJ DULANI',512,91);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  const sign = new T.Mesh(new T.PlaneGeometry(5.6,.7),new T.MeshBasicMaterial({map}));
  sign.position.set(0,4.23,1.91);
  deck.add(sign);
  p.tint(gold).box(0,4.23,1.83,5.7,.8,.14);
  for (let i=-8;i<=8;i++) bulbs.box(i*.34,3.74,1.84,.09,.12,.09);
  for (const x of [-3.8,5.8]) {
    p.tint(iron).box(x,1.55,1.84,.11,3.1,.11).box(x,3.6,1.84,.54,.1,.54);
    bulbs.box(x,3.32,1.84,.34,.48,.34);
  }
  deck.add(p.mesh(),bulbs.mesh(new T.MeshBasicMaterial({color:'#ffdb87'})));

  // Distant towers with scattered lit windows.
  const city = new Parts(), windows = new Parts(), random = rng(62);
  for(let i=0;i<32;i++) {
    const x=i*4-64, z=-42-random()*22, top=random()*10-4;
    city.tint(i%2?'#463756':'#374059').box(x,top-24,z,3.8,48,4);
    for(let j=0;j<20;j++) for(let k=-1;k<=1;k++) {
      if(random()<.28) windows.box(x+k,top-j-.6,z+2.02,.46,.36,.05);
    }
  }
  const skyline = new T.Group();
  skyline.add(city.mesh(null,{cast:false}),windows.mesh(new T.MeshBasicMaterial({color:'#ffce80'}),{cast:false}));
  deck.add(skyline);
  // A sunset behind the skyline, fading in only on the final span.
  const sky = document.createElement('canvas');
  sky.width=2048; sky.height=1024;
  const paint=sky.getContext('2d');
  const wash=paint.createLinearGradient(0,0,0,1024);
  for(const [t,color] of [[0,'#242046'],[.27,'#655185'],[.4,'#d37577'],[.48,'#ffb363'],[.58,'#a77676'],[1,'#a77676']]) wash.addColorStop(t,color);
  paint.fillStyle=wash;
  paint.fillRect(0,0,2048,1024);
  paint.fillStyle='#fff1b2';
  paint.beginPath();
  paint.arc(1062,408,40,0,2*Math.PI);
  paint.fill();
  const sunsetMap=new T.CanvasTexture(sky);
  sunsetMap.colorSpace=T.SRGBColorSpace;
  station.keep=[station.mailbox];
  const sunset=new T.MeshBasicMaterial({map:sunsetMap,transparent:true,opacity:0,depthWrite:false,fog:false});
  // Wrap the gradient around the camera. Clamp the texture beyond the painted sky.
  const backdrop=new T.CylinderGeometry(95,95,240,80,1,true);
  sunsetMap.repeat.set(-2*Math.PI*95/240,2);
  sunsetMap.offset.set((1-sunsetMap.repeat.x)/2,-.5);
  sunset.side=T.BackSide;
  const horizon=new T.Mesh(backdrop,sunset);
  horizon.renderOrder=-10;
  // It fills the screen, so it's only drawn once there's something of it to see.
  station.setNight=(k)=>{ sunset.opacity=k; horizon.visible=k>0; };
  station.setNight(0);
  deck.add(horizon);
  const point = (x,y,z) => deck.localToWorld(v3(x,y,z));
  station.shot = {eye:point(-2,4.15,15),target:point(1,2.45,2),fov:42,
    portrait:{eye:point(-3,5.9,28),target:point(1,2.4,2),fov:48}};
  return station;
}
