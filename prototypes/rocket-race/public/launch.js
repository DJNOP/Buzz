// What happens after a full tank, in ms since the winning release. Pure, and the only copy of these times:
// the pilot (ombord.js), rocket, smoke, bulbs and foil, the sound, the result on the TV, the replay and the
// server's "not yet" to a rematch all read them here.
// Fuel first (pose.js: 40-235), nozzle out (240-440), hands off, canopy up, jump, seat, a wave to the others, canopy down, clamps, fire, up.
export const LAUNCH = Object.freeze({
  drop: 440, openFrom: 360, openTo: 800, jump: 880, seat: 1700, waveFrom: 1900, waveTo: 2300, shutFrom: 2440, shutTo: 2700,
  clampFrom: 2650, clampTo: 2820, ignite: 2830, lift: 3270, gone: 5170, end: 6670,
});

const clamp = (v) => Math.min(1, Math.max(0, v));
const smooth = (v) => { const x = clamp(v); return x * x * (3 - 2 * x); };
const between = (dt, a, b) => smooth((dt - a) / (b - a));

/** Height of the rocket above its table, in scene metres. */
export const heightAt = (dt) => { const t = Math.max(0, dt - LAUNCH.lift) / 1000; return 0.25 * t * t + 1.35 * t ** 3; };

export function launchAt(dt) {
  const L = LAUNCH, y = heightAt(dt);
  const thrust = smooth((dt - L.ignite) / 420);
  const waiting = thrust * (1 - smooth((dt - L.lift) / 500));
  return {
    dt,
    unlock: between(dt, L.openFrom, L.openFrom + 130) * (1 - between(dt, L.shutTo - 100, L.shutTo)),        // the canopy lifts,
    open: between(dt, L.openFrom + 60, L.openTo) * (1 - between(dt, L.shutFrom, L.shutTo - 90)),            // and tips back
    clamp: 0.42 * between(dt, L.clampFrom, L.clampTo),
    thrust,
    y,
    sway: 0.008 * waiting * Math.sin(dt * 0.11),   // the hull strains against its own weight before it moves
    up: 0.35 * between(dt, L.jump, L.jump + 400) + 0.65 * Math.min(1, y / 4),               // where the others look: the pilot, then the rocket
    gone: dt >= L.gone,
  };
}
