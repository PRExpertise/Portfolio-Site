// Soundtrack: the GarageBand export at public/audio/soundtrack.mp3.
// Until that file exists, every sound control shows a quiet "no track yet" state instead of failing.
//
// Controls: the departure card's start button, the header's Sound on/off toggle, and any number of
// chips (`[data-sound-chip]`, e.g. on the Creative Studio card and in its modal). Each one toggles the
// track and they all stay in step. Returns an API the 3D scene reads: `playing`, `time` (seconds into
// the track) and `level()` (0–1 low-end energy, or null if the browser gives no audio data).
//
// The track is mastered quiet on purpose (background music). Volume fades up to 1, never above, and
// the analyser only listens: nothing in the audio path adds gain.
const CHIP = {
  play: { ico: '▶', lbl: 'Play soundtrack' },
  playing: { ico: '♪', lbl: 'Pause soundtrack' },
  missing: { ico: '♪', lbl: 'No track yet' },
};

export function initSound({ src, startBtn, toggleBtn, hint }) {
  const audio = new Audio();
  audio.src = src;
  audio.loop = true;
  audio.preload = 'none';

  let playing = false, missing = false, started = false, raf = 0;
  const lbl = startBtn.querySelector('.lbl');
  const ico = startBtn.querySelector('.ico');
  const startText = lbl.textContent;
  const listeners = new Set();

  function renderChip(chip) {
    const s = missing ? CHIP.missing : playing ? CHIP.playing : CHIP.play;
    chip.querySelector('.chip-ico').textContent = s.ico;
    chip.querySelector('.chip-lbl').textContent = s.lbl;
    chip.setAttribute('aria-pressed', String(playing));
    chip.dataset.state = missing ? 'missing' : playing ? 'playing' : 'paused';
    if (missing) chip.setAttribute('aria-disabled', 'true'); else chip.removeAttribute('aria-disabled');
  }

  function render() {
    startBtn.setAttribute('aria-pressed', String(playing));
    lbl.textContent = playing ? 'Pause soundtrack' : startText;
    ico.dataset.icon = playing ? 'pause' : 'play';
    toggleBtn.hidden = !started;
    toggleBtn.setAttribute('aria-pressed', String(playing));
    toggleBtn.textContent = playing ? 'Sound on' : 'Sound off';
    document.querySelectorAll('[data-sound-chip]').forEach(renderChip);
    listeners.forEach((fn) => fn(api));
  }

  function markMissing() {
    if (missing) return;
    missing = true;
    startBtn.dataset.state = 'missing';
    startBtn.setAttribute('aria-disabled', 'true');
    hint.hidden = false;
    render();
    console.info(`[sound] No soundtrack yet. Export your GarageBand track to public/${src}`);
  }

  fetch(src, { method: 'HEAD', cache: 'no-store' })
    .then((r) => { if (!r.ok) markMissing(); })
    .catch(markMissing);

  // Low-end meter for the studio speakers. Built on the first play (it needs a user gesture), and only
  // listens: source → analyser → speakers, no gain stage.
  let ctx = null, analyser = null, bins = null;
  function connectMeter() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      ctx = new AC();
      analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.3;
      ctx.createMediaElementSource(audio).connect(analyser);
      analyser.connect(ctx.destination);
      bins = new Uint8Array(analyser.frequencyBinCount);
    } catch {
      analyser = null;
    }
  }

  function fadeTo(v, ms) {
    cancelAnimationFrame(raf);
    v = Math.min(1, Math.max(0, v));
    return new Promise((done) => {
      const from = audio.volume, t0 = performance.now();
      const step = (now) => {
        const k = Math.max(0, Math.min(1, (now - t0) / ms));
        audio.volume = from + (v - from) * k;
        if (k < 1) raf = requestAnimationFrame(step); else done();
      };
      raf = requestAnimationFrame(step);
    });
  }

  // While other media plays (a video in the studio modal) the track dips to a murmur, never above 1.
  const DUCKED = 0.15;
  let ducked = false;
  const full = () => (ducked ? DUCKED : 1);

  async function play() {
    if (missing) return;
    try {
      connectMeter();
      ctx?.resume();
      audio.volume = 0;
      await audio.play();
      playing = started = true;
      render();
      fadeTo(full(), 1400);
    } catch (e) {
      if (e.name !== 'NotAllowedError') markMissing();
    }
  }

  async function pause() {
    playing = false;
    render();
    await fadeTo(0, 600);
    if (!playing) audio.pause();
  }

  const toggle = () => (playing ? pause() : play());
  startBtn.addEventListener('click', toggle);
  toggleBtn.addEventListener('click', toggle);
  // Chips can be added at any time (the studio modal builds its own), so listen at the document.
  document.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-sound-chip]');
    if (chip && !missing) toggle();
  });

  const api = {
    get playing() { return playing; },
    get missing() { return missing; },
    get time() { return audio.currentTime; },
    get volume() { return audio.volume; },
    /** Low-end energy 0–1 (kick and bass, roughly 40–150 Hz), or null when the browser gives no audio data. */
    level() {
      if (!analyser || !playing) return analyser ? 0 : null;
      analyser.getByteFrequencyData(bins);
      const hz = ctx.sampleRate / analyser.fftSize, a = Math.max(1, Math.round(40 / hz)), b = Math.round(150 / hz);
      let sum = 0;
      for (let i = a; i <= b; i++) sum += bins[i];
      return sum / ((b - a + 1) * 255);
    },
    toggle,
    /** Dip the track under other media (true) or bring it back (false). Does nothing while paused. */
    duck(on) {
      if (ducked === !!on) return;
      ducked = !!on;
      if (playing) fadeTo(full(), on ? 400 : 1200);
    },
    onChange(fn) { listeners.add(fn); fn(api); return () => listeners.delete(fn); },
    renderChips: render,
  };
  render();
  return api;
}
