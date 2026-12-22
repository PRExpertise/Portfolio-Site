import * as THREE from 'three';
import { screens } from './folio.js';
import { BOOKS } from './scene/signalTower.js';
import { SUBJECTS } from './scene/studyLoft.js';
import { readingNotes } from './library.js';

// Connections to things visitors can see on the ride, without inferring individual grades.
const subjects = [
  ['English as a Second Language', 'Public speaking · Honourable Mention in the Model UN Security Council.'],
  ['Mathematics', 'On this ride, a curve connects the six rooftops and sets the path of the cable car.'],
  ['Physics', 'Watch the cabin as it brakes. It swings forward like a pendulum.'],
  ['Chemistry', 'One of the three sciences in my IGCSE programme, alongside Physics and Biology.'],
  ['Biology', 'In Folio, a patient’s allergies, symptoms and prescriptions form a personal health record.'],
];

export function bindInteractions({ rooftops, cards, canvas, camera, sound, reduced, openDetail }) {
  const [loft, studio, folio, court, library, terminal] = rooftops;
  const targets = rooftops.map(() => []);
  function bind(index, mesh, label, run) {
    mesh.userData.interaction = { label, run };
    targets[index].push(mesh);
  }

  // The card buttons and physical books share selection and motion.
  const shelves = [];
  function shelf(index, items, notes, offset) {
    const card = cards[index+1], books = rooftops[index].books;
    const tags = card.querySelector('.tags');
    tags.insertAdjacentHTML('afterend','<div class="book-note" aria-live="polite" hidden></div>');
    const note = tags.nextElementSibling;
    const origins = books.map(book => book.position.clone());
    let active = -1;
    function select(i) {
      active = active === i ? -1 : i;
      buttons.forEach((button,j) => button.setAttribute('aria-pressed',String(j === active)));
      note.hidden = active < 0;
      if (!note.hidden) {
        const [title, text] = notes[i];
        note.innerHTML = `<strong>${title}</strong> ${text}`;
      }
    }
    const buttons = [...tags.children].map((li,i) => {
      const title = items[i].title ?? items[i].label;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tag';
      button.setAttribute('aria-pressed','false');
      button.append(...li.childNodes);
      li.className = '';
      li.append(button);
      button.onclick = () => select(i);
      bind(index,books[i],title,button.onclick);
      return button;
    });
    const target = new THREE.Vector3();
    shelves.push(dt => books.forEach((book,i) => {
      target.copy(origins[i]);
      if (active === i) target.add(offset);
      book.position.lerp(target,reduced.matches ? 1 : 1-Math.exp(-13*dt));
    }));
  }
  shelf(0,SUBJECTS,subjects,new THREE.Vector3(-.135,0,-.04));
  shelf(4,BOOKS,BOOKS.map((b,i) => [b.author,readingNotes[i]]),new THREE.Vector3(0,0,.34));
  for (const speaker of studio.studio.desk.speakers) bind(1,speaker.group,'Toggle soundtrack',sound.toggle);

  const phoneCard = cards[3];
  phoneCard.querySelector('.actions').insertAdjacentHTML('beforebegin',`
    <div class="phone-pages" role="group" aria-label="Folio phone screens">
      <button type="button" aria-label="Previous phone screen">←</button>
      <span aria-live="polite"></span>
      <button type="button" aria-label="Next phone screen">→</button>
    </div>`);
  const pages = phoneCard.querySelector('.phone-pages');
  let current = 0;
  function advance(delta) {
    current = (current+delta+screens.length)%screens.length;
    const [id,title] = screens[current];
    folio.showScreen(id);
    pages.querySelector('span').textContent = `${current+1}/${screens.length} · ${title}`;
  }
  pages.firstElementChild.onclick = () => advance(-1);
  pages.lastElementChild.onclick = () => advance(1);
  advance(0);
  bind(2,folio.phone,'Next phone screen',() => advance(1));

  const rally = court.rally;
  cards[4].insertAdjacentHTML('beforeend','<button type="button" class="btn">Play a rally</button>');
  const play = cards[4].querySelector('button');
  play.onclick = () => {
    if (rally.playing) return;
    rally.play();
    play.disabled = true;
    play.textContent = 'Rally in progress…';
  };
  for (const mesh of [...rally.rackets,rally.shuttle]) bind(3,mesh,'Play a rally',play.onclick);
  bind(5,terminal.mailbox,'Open mailbox',() => openDetail(5));

  // A single cue per stop. The pin shares the actual object's action and
  // follows its top edge as the camera settles or the viewport changes.
  const cues = [
    [loft.books.at(-1), 'Explore textbooks'],
    [studio.studio.desk.speakers[0].group, 'Toggle sound'],
    [folio.phone, 'Tap or swipe'],
    [rally.rackets[0], 'Play a rally'],
    [library.books[2], 'Pick a book'],
    [terminal.mailbox, 'Open mailbox'],
  ];
  const pin = document.createElement('button');
  pin.type = 'button';
  pin.className = 'scene-cue';
  const caption = document.createElement('span');
  pin.append(caption);
  pin.hidden = true;
  canvas.after(pin);
  let stop = -1, timer, lastX, lastY, lastWidth, margin;
  const box = new THREE.Box3(), anchor = new THREE.Vector3();
  function dismiss() {
    clearTimeout(timer);
    pin.hidden = true;
  }
  pin.onclick = () => {
    const action = cues[stop][0].userData.interaction;
    dismiss();
    action.run();
  };
  cards.slice(1).forEach(card => card.addEventListener('click', e => {
    if (e.target.closest('button, a')) dismiss();
  }));
  function positionCue(index) {
    if (index !== stop) {
      dismiss();
      stop = index;
      if (index < 0 || (index === 3 && rally.playing)) return;
      const [mesh, label] = cues[index];
      caption.textContent = label;
      pin.setAttribute('aria-label', label + ' · ' + mesh.userData.interaction.label);
      box.setFromObject(mesh);
      box.getCenter(anchor);
      pin.classList.toggle('phone-cue',index === 2);
      anchor.y = index === 2 ? box.min.y : box.max.y;
      mesh.worldToLocal(anchor);
      pin.classList.remove('quiet');
      pin.hidden = false;
      margin = caption.offsetWidth / 2 + 8;
      lastX = null;
      timer = setTimeout(() => pin.classList.add('quiet'), 5000);
    }
    if (pin.hidden) return;
    const point = projected.copy(anchor);
    cues[index][0].localToWorld(point).project(camera);
    const width = canvas.clientWidth;
    const x = Math.round((1 + point.x) * width / 2);
    const y = Math.round((1 - point.y) * canvas.clientHeight / 2);
    if (x === lastX && y === lastY && width === lastWidth) return;
    lastX = x;
    lastY = y;
    lastWidth = width;
    pin.style.transform = `translate3d(${x}px,${y}px,0)`;
    caption.style.marginLeft = (THREE.MathUtils.clamp(x, margin, width-margin) - x) + 'px';
  }
  const projected = new THREE.Vector3();

  const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
  function pick(e) {
    const index = cards.findIndex(card => !card.inert)-1;
    if (index < 0) return;
    const rect = canvas.getBoundingClientRect();
    pointer.set(2*(e.clientX-rect.left)/rect.width-1,1-2*(e.clientY-rect.top)/rect.height);
    ray.setFromCamera(pointer,camera);
    let hit = ray.intersectObjects(targets[index],true)[0]?.object;
    while (hit && !hit.userData.interaction) hit = hit.parent;
    if (hit) return hit.userData.interaction;
    if ([1,2,4].includes(index) && ray.intersectObject(rooftops[index].group,true).length)
      return {label: ['','Open studio','Open Folio','','Open shelf'][index],run:() => openDetail(index)};
  }

  let drag, hover;
  canvas.addEventListener('pointerdown',e => {
    if (!e.isPrimary || e.button !== 0) return;
    const action = pick(e);
    if (!action) return;
    drag = {id:e.pointerId, x:e.clientX, y:e.clientY, action};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('lostpointercapture',() => { drag = null; });
  canvas.addEventListener('pointerup',e => {
    if (drag?.id !== e.pointerId) return;
    const {x,y,action} = drag;
    drag = null;
    const dx=e.clientX-x, dy=e.clientY-y;
    if (action === folio.phone.userData.interaction && Math.abs(dx)>20 && Math.abs(dx)>Math.abs(dy)) {
      dismiss();
      advance(dx<0 ? 1 : -1);
    } else if (Math.hypot(dx,dy)<12) {
      dismiss();
      action.run();
    }
  });
  canvas.addEventListener('pointermove',e => { if (e.pointerType === 'mouse') hover=e; });
  canvas.addEventListener('pointerleave',() => { hover=null; canvas.style.cursor=''; canvas.title=''; });

  return (dt, index) => {
    positionCue(index);
    for (const update of shelves) update(dt);
    if (play.disabled && !rally.playing) {
      play.disabled=false;
      play.textContent='Play again';
    }
    if (hover) {
      const action = pick(hover);
      canvas.style.cursor = action ? 'pointer' : '';
      canvas.title = action?.label ?? '';
      hover=null;
    }
  };
}
