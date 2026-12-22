// The "Open Folio" case study. Screens are real captures of the Android app (sample patient data).
const MEDIA = 'media/folio/';

export const screens = [
  ['home', 'Home', 'Patient card, active medications and allergies at a glance.',
    'Folio home screen: a patient card for Maya Rao, two active medications with Done buttons, and known allergies.'],
  ['symptoms', 'Record symptoms', 'Symptoms that keep coming back rise to the top.',
    'Symptoms screen: a “How are you feeling?” field, a recurring headache chip, quick-add chips and a dated log.'],
  ['prescription', 'Add a prescription', 'Photograph it and note the dose. The photo stays on the phone.',
    'Add a prescription screen: diagnosis field, take or choose a photo, medicine, timing and duration fields.'],
  ['history', 'Diagnosis history', 'Every diagnosis and medicine, ready to show a doctor.',
    'Diagnosis history screen: three dated diagnoses, each with its medicine and a Taking or Finished status.'],
  ['allergies', 'Log allergies', 'Pinned to the home screen for emergencies.',
    'Allergies screen: fields for allergen and reaction, and recorded allergies to penicillin and peanuts.'],
  ['backup', 'Backup & erase', 'Save your own backup file, or erase every record.',
    'Backup and settings screen: save, share or restore a backup file, and an Erase all records button.'],
];

const shot = ([id, title, caption, alt]) => `<figure>
    <button type="button" class="screen-zoom" aria-label="Enlarge ${title}" aria-expanded="false"><img src="${MEDIA}${id}.jpg" alt="${alt}" width="720" height="1600" loading="lazy" decoding="async"></button>
    <figcaption><b>${title}</b>${caption}</figcaption>
  </figure>`;

export const folioDetail = {
  html: () => `<div class="folio-story">
    <section class="folio-film" aria-label="Launch film">
      <video src="${MEDIA}launch.mp4" poster="${MEDIA}launch-poster.jpg" controls playsinline preload="none"
        width="1920" height="1080" aria-label="Folio’s 20-second launch film"></video>
    </section>
    <section><h3>Why I built it</h3>
      <ul>
        <li><b>Private by default.</b> Folio works entirely offline. Records stay on your phone unless you export them.</li>
        <li><b>Built for real moments.</b> Find a prescription during an appointment or check an allergy while filling out a form.</li>
        <li><b>Pay once.</b> No subscription required.</li>
      </ul>
    </section>
    <section><h3>App walkthrough</h3>
      <div class="folio-grid">${screens.map(shot).join('')}</div>
      <p class="folio-note">All health data is purely fictional</p>
    </section>
    <section class="folio-build"><h3>Build & testing</h3>
      <p>I designed the interface and icon, then built Folio in Kotlin with Jetpack Compose. Twelve testers completed a 14-day closed beta.</p>
    </section>
  </div>`,
  mount(root, { sound }) {
    const controller = new AbortController();
    const { signal } = controller;
    for (const button of root.querySelectorAll('.screen-zoom')) {
      button.addEventListener('click', () => {
        const expand = button.getAttribute('aria-expanded') === 'false';
        root.querySelector('.screen-zoom[aria-expanded="true"]')?.setAttribute('aria-expanded', 'false');
        button.setAttribute('aria-expanded', String(expand));
        button.scrollIntoView({ block: 'nearest' });
      }, { signal });
    }
    const film = root.querySelector('.folio-film');
    const video = film.querySelector('video');
    // Duck the soundtrack while the film plays; bring it back on pause, end, error or close.
    const restore = () => sound.duck(false);
    video.addEventListener('play', () => sound.duck(true), { signal });
    for (const event of ['pause', 'ended', 'error']) video.addEventListener(event, restore, { signal });
    video.addEventListener('error', () => {
      film.textContent = 'The launch film couldn’t load. Reopen Folio to retry.';
    }, { signal });
    return () => {
      controller.abort();
      video.pause();
      video.removeAttribute('src');
      video.load();
      restore();
    };
  },
};
