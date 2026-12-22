// The Signal Tower Library's "Open the shelf" drawer: what I'm reading, what I've finished, what it changed.
import { BOOKS } from './scene/signalTower.js';

export const readingNotes = [
  'Currently reading.',
  'I look at business decisions differently now.',
  'I pause more often to ask myself, “Do I actually need to do this?”',
];

const cover = (b) => `<li class="lib-book">
    <button type="button" class="lib-cover" data-book="${BOOKS.indexOf(b)}" style="--cover:${b.color}" aria-pressed="false"><span>${b.title}</span></button>
    <div><h4>${b.title}</h4><p>${b.author}</p></div>
  </li>`;
const row = (reading) => BOOKS.filter((b) => !!b.reading === reading).map(cover).join('');

export const libraryDetail = {
  html: () => `<div class="library">
    <section class="lib-now"><h3>Currently reading</h3><ul>${row(true)}</ul></section>
    <section class="lib-past"><h3>Finished</h3><ul>${row(false)}</ul></section>
    <section class="lib-note" aria-live="polite"><h3>What they changed</h3>
      <p>I pause more often to ask myself, “Do I actually need to do this?”</p>
    </section>
  </div>`,
  mount(root) {
    const buttons = root.querySelectorAll('[data-book]');
    for (const button of buttons) button.onclick = () => {
      const i = Number(button.dataset.book);
      for (const b of buttons) b.setAttribute('aria-pressed',String(b === button));
      const note = root.querySelector('.lib-note');
      note.querySelector('h3').textContent = BOOKS[i].title;
      note.querySelector('p').textContent = readingNotes[i];
      note.scrollIntoView({ block: 'nearest' });
    };
    return () => {};
  },
};
