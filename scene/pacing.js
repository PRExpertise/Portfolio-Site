// Render resolution and frame pacing. Every device draws the same picture: there are no quality tiers and
// nothing scales down at runtime. What makes that affordable is in lighting.js.

export const MAX_DPR = 2;     // past 2× the extra pixels can't be seen at arm's length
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
