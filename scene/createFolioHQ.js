// In deck space +X follows the ride, +Z faces the viewer.
import * as T from 'three';
import { Parts, mat4, roundedBox, roundedRect, v3, rng, lambert } from './kit.js';
import { building, place, ROOF_Y } from './stations.js';

// Folio's own palette, from the Android app's DESIGN.md: paper, moss, fired clay, straw.
const cream = '#F5EDDF', green = '#35422D', steel = '#273221', wood = '#4A3525';
const clay = '#694737', sage = '#B9B28B';
const brass = new T.MeshStandardMaterial({ color: '#C99A4B', metalness: .6, roughness: .35 });
const lit = new T.MeshBasicMaterial({ color: '#ffdc98' });
const slab = (w,h,d,r) => roundedBox(w,d,h,r).rotateX(Math.PI/2);

function mesh(parent, geometry, material, x,y,z) {
  const m = new T.Mesh(geometry,material);
  m.position.set(x,y,z);
  parent.add(m);
  return m;
}

function print(parent, w,h,x,y,z, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = Math.round(768*h/w);
  const ctx = canvas.getContext('2d');
  ctx.scale(2,2);
  draw(ctx);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return mesh(parent,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({ map, transparent: true }),x,y,z);
}

function archive(deck, parts, trim) {
  const lights = new Parts();
  parts.tint(cream).box(-1.7,1.96,-7.75,7.2,3.92,.3)
    .box(-5.13,1.9,-6.1,.26,3.8,3.25);
  // Three bays of walnut shelving with brass index tabs.
  const random = rng(37);
  for (let bay=0; bay<3; bay++) {
    const x = -3.9 + bay*2.2;
    parts.tint(wood).box(x,1.85,-7.53,2.18,3.55,.16);
    for (let row=0; row<5; row++) {
      const y = .16+row*.69;
      parts.tint(wood).box(x,y,-7.15,2.2,.095,.86);
      lights.box(x,y+.61,-6.83,2,.033,.04);
      for (let i=0; i<11; i++) {
        const bx = x+(i-5)*.183, h=.44+random()*.13;
        parts.tint([cream,sage,'#85593d','#d3bc8c',steel][(row+bay+Math.floor(i/4))%5])
          .box(bx,y+.05+h/2,-7.1,.16,h,.52)
          .tint(cream).box(bx,y+.15,-6.833,.13,.026,.012);
        trim.box(bx,y+.34,-6.83,.09,.065,.018);
      }
    }
  }
  for (let i=0;i<=3;i++) parts.tint(wood).box(-5+i*2.2,1.84,-7.13,.12,3.6,.86);
  for (const x of [-5.2,1.8]) {
    for (const z of [-7.7,-4.55]) {
      parts.tint(steel).box(x,2,z,.19,4,.19);
      trim.box(x,.33,z,.23,.52,.23);
    }
    parts.tint(steel).box(x,3.85,-6.1,.2,.32,3.5);
  }
  parts.tint(green).box(-1.7,3.85,-4.54,7.4,.4,.3)
    .box(-1.7,3.85,-7.77,7.4,.4,.3);
  trim.box(-1.7,3.73,-4.38,7.4,.045,.04);
  // Shallow pitched glass lantern roof.
  const panes = new Parts();
  for (const side of [-1,1]) {
    const z = -6.15+side*.83, angle = side*.38;
    panes.boxR(-1.7,4.37,z,7,.04,1.79,angle);
    for (let i=0;i<=8;i++) parts.tint(steel).boxR(-5.2+i*.875,4.37,z,.085,.12,1.84,angle);
  }
  parts.tint(steel).box(-1.7,4.72,-6.15,7.22,.14,.14);
  deck.add(panes.mesh(new T.MeshPhongMaterial({ color:'#bedbcd',transparent:true,opacity:.42,depthWrite:false }),{cast:false}));
  const light = new T.PointLight('#FFD18C',9,6);
  light.position.set(-2.45,2.6,-5.85);
  deck.add(light,lights.mesh(lit,{cast:false}));
  for (const x of [-3.5,.1]) parts.tint(steel).box(x,4.32,-4.5,.14,.7,.14);
  trim.box(-1.7,5.14,-4.47,4.7,1.23,.22);
  parts.tint(green).box(-1.7,5.14,-4.34,4.57,1.1,.08);
  print(deck,4.5,1,-1.7,5.14,-4.29,c=>{
    c.fillStyle=cream;
    c.textAlign='center';
    c.font='bold 68px Georgia, serif';
    c.fillText('F O L I O',192,66);
  });
}

// Real captures from the Android app (sample patient), loaded as textures.
const loader = new T.TextureLoader();
function photo(name) {
  const map = loader.load('media/folio/'+name);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

// UI slips cut from the app: [file, width, height, slab colour, x, y, z, roll].
const SLIPS = [
  ['vitd.jpg', 1.5, .297, green, -2.5, 2.92, -3.3, .1],
  ['headache.jpg', .86, .358, '#e9e0cf', 1.12, 2.5, -3.1, -.1],
  ['allhead.jpg', 1.62, .207, clay, -2.36, 1.58, -3.04, .07],
];

function hero(deck, parts, trim) {
  const x = -.55;
  for (let i=0;i<3;i++) parts.tint(i===1?'#775236':wood).box(x,.13+i*.24,-3.56,3.18-i*.38,.26,1.66-i*.24);
  trim.box(x,.27,-3.56,3.13,.05,1.65);
  const phone = new T.Group();
  phone.position.set(x,2.31,-3.52);
  phone.rotation.set(-.16,.12,0);
  deck.add(phone);
  mesh(phone,slab(1.73,3.31,.2,.2),brass,0,0,0).castShadow=true;
  mesh(phone,slab(1.66,3.24,.08,.18),lambert('#261d17'),0,0,.09);
  // The home screen, status bar cropped to the 1:2 face; a soft glow keeps it legible at golden hour.
  const home = photo('phone-home.jpg');
  // Concentric corners leave a uniform bezel. ShapeGeometry uses local units as UVs.
  const inset = .06, width = 1.66 - 2*inset, height = 3.24 - 2*inset;
  const screen = new T.ShapeGeometry(roundedRect(width, height, .18 - inset), 10);
  const { position, uv } = screen.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, .5 + position.getX(i) / (height / 2), .5 + position.getY(i) / height);
  }
  const display = mesh(phone,screen,
    new T.MeshLambertMaterial({ map: home, emissiveMap: home, emissive: '#FFF8EE', emissiveIntensity: .35 }),0,0,.135);
  mesh(phone,new T.CircleGeometry(.035,12),lambert('#171714'),0,1.47,.145);
  // Reminder pulse beside "2 active" on the Active medications card.
  const dot=mesh(phone,new T.CircleGeometry(.03,16),new T.MeshBasicMaterial({color:sage}),.4,.346,.14);
  const cards = SLIPS.map(([file,w,h,color,a,b,d,roll])=>{
    const card = mesh(deck,slab(w+.06,h+.06,.06,Math.min(.06,h/3)),lambert(color),a,b,d);
    mesh(card,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({ map: photo('slips/'+file) }),0,0,.032);
    card.castShadow=true;
    return {card,b,roll};
  });
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const maps = new Map([['home',home]]);
  function showScreen(id) {
    if (!maps.has(id)) {
      const texture = photo(id+'.jpg');
      // Centre the taller Android captures within the same rounded display.
      texture.repeat.y = (height / width) * (720 / 1600);
      texture.offset.y = (1 - texture.repeat.y) / 2;
      maps.set(id,texture);
    }
    display.material.map = display.material.emissiveMap = maps.get(id);
    dot.visible = id === 'home';
  }
  return { phone, showScreen, movers: [...cards.map((c) => c.card), dot], keep: [phone], update(t) {
    cards.forEach(({card,b,roll},i)=>{
      const wave=reduced.matches?0:Math.sin(t*1.4+i*1.5);
      card.position.y=b+wave*.06;
      card.rotation.set(-.15,.14,roll+wave*.04);
    });
    const pulse=reduced.matches?0:Math.max(0,Math.sin(t*Math.PI));
    dot.scale.setScalar(1+.5*pulse);
  }};
}

function terrace(deck, parts, trim) {
  const x=3.35;
  parts.tint(cream).box(x,.53,-4,1.5,1.06,1.44)
    .tint(wood).box(x,1.82,-4,1.65,1.46,1.46)
    .tint(steel).box(x,1.82,-3.23,1.42,1.24,.12);
  trim.box(x,1.07,-4,1.7,.08,1.56).box(x,1.82,-3.27,1.51,1.34,.06)
    .add(new T.CylinderGeometry(.41,.41,.13,24),mat4(x,1.82,-3.12,Math.PI/2))
    .add(new T.CylinderGeometry(.19,.19,.13,12),mat4(x,1.82,-3,Math.PI/2));
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;
    parts.tint(wood).boxR(x+.32*Math.cos(a),1.82+.32*Math.sin(a),-3.048,.08,.026,.02,0,0,a);
  }
  parts.tint(wood).box(x,1.8,-2.93,.05,.18,.02)
    .add(new T.CircleGeometry(.07,12),mat4(x,1.87,-2.915));
  const bush=new T.DodecahedronGeometry(1,0);
  for(const [cx,z,count] of [[3.72,-6.19,5],[4.89,-3.74,1],[-4.32,-3.7,3]]){
    parts.tint(cream).box(cx,.35,z,count*.64+.24,.7,1.1);
    for(let i=0;i<count;i++){
      const r=.54+.14*Math.sin(i*2);
      parts.tint([green,steel,'#55644a'][i%3]).add(bush,mat4(cx+(i-(count-1)/2)*.64,.91,z,0,i,0,.5,r,.5));
    }
  }
  // The brass cap sits beside the parked cabin, outside its swept width.
  parts.tint(steel).add(new T.CylinderGeometry(.12,.16,.85,10),mat4(-4.3,.43,-1.57));
  trim.add(new T.CylinderGeometry(.17,.17,.13,10),mat4(-4.3,.91,-1.57));
}

export function createFolioHQ(S,heading) {
  const group=place(new T.Group(),S,heading);
  group.add(building({x0:-2.55,x1:8.65,z0:-5.95,z1:5.95,roof:'#d2bda4',clutter:false,seed:43}));
  const deck=new T.Group();
  deck.position.y=ROOF_Y+.16;
  deck.rotation.y=-Math.PI/2;
  group.add(deck);
  const parts=new Parts(), trim=new Parts();
  parts.tint(cream).box(0,-.16,-3.05,12.1,.28,11.4);
  for(let i=0;i<24;i++) parts.tint(i%3?'#b88960':'#c69a70').box(-5.52+i*.48,-.04,-5.45,.465,.08,5.7);
  for(let i=0;i<10;i++) parts.tint('#d9c9b3').box(-5.22+i*1.16,-.04,-.15,1.14,.08,4.84);
  trim.box(0,.01,-1.25,11.5,.02,.055);
  archive(deck,parts,trim);
  const handset=hero(deck,parts,trim);
  terrace(deck,parts,trim);
  deck.add(parts.mesh(),trim.mesh(brass));
  const frame=(eye,target,fov)=>({eye:deck.localToWorld(eye),target:deck.localToWorld(target),fov});
  return {group,...handset,shot:{
    ...frame(v3(1.55,5.15,7.8),v3(-.3,2,-4),51),
    portrait:frame(v3(1.25,5.55,12),v3(-.3,2,-4),66),
  }};
}
