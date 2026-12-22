// Render quality tiers and frame pacing. The scene's content is identical on every tier; weaker
// devices draw fewer pixels, skip the small local lights (lamp, lantern, studio spot, archive light;
// their glowing bulbs and halos stay) and use a smaller, harder-edged shadow map.
// Override for testing with ?quality=low or ?quality=high.

const TIERS = {
  high: { maxDpr: 2, minDpr: 1.25, shadowSize: 2048, softShadows: true, localLights: true, idleShadowEvery: 1 },
  low: { maxDpr: 1.25, minDpr: 1, shadowSize: 1024, softShadows: false, localLights: false, idleShadowEvery: 2 },
};

function detectTier() {
  const forced = new URLSearchParams(location.search).get('quality');
  if (forced in TIERS) return forced;
  const touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(hover: hover)').matches;
  const weak = (navigator.deviceMemory ?? 8) <= 4 || (navigator.hardwareConcurrency ?? 8) <= 4;
  return touch || weak ? 'low' : 'high';
}

export const TIER = detectTier();
export const QUALITY = { tier: TIER, ...TIERS[TIER] };

export const FPS_ACTIVE = 60; // ProMotion / 120 Hz screens would otherwise render twice as often
export const FPS_IDLE = 30;   // once the car is parked and the camera has settled

/**
 * rAF wrapper that holds a target frame rate on any refresh rate. `pace(now, fps)` returns true when a
 * frame should be drawn. It keeps a running schedule, so a 90 Hz screen still averages 60 fps.
 */
export function makePacer() {
  let next = 0;
  return (now, fps) => {
    const step = 1000 / fps;
    if (now < next - 1.5) return false;
    next = Math.max(next + step, now); // never bank more than one frame of debt
    return true;
  };
}

/**
 * Resolution governor: if moving frames keep missing ~40 fps, lower the pixel ratio a step (down to the
 * tier's floor). It only steps down, never up, so it can't oscillate.
 */
export function makeGovernor(renderer, { minDpr }) {
  let ema = 1000 / FPS_ACTIVE, samples = 0, cooldown = 2; // seconds before the first judgement
  return (dtMs) => {
    if (dtMs > 200) return; // tab switch, breakpoint
    ema += (dtMs - ema) * 0.05;
    cooldown -= dtMs / 1000;
    if (++samples < 60 || cooldown > 0 || ema < 25) return;
    const dpr = renderer.getPixelRatio();
    if (dpr <= minDpr) return;
    renderer.setPixelRatio(Math.max(minDpr, dpr - 0.25));
    ema = 1000 / FPS_ACTIVE; samples = 0; cooldown = 3;
  };
}
