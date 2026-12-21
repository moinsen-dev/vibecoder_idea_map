/** Geometry and timing for the shooting star that brings a newly published idea down onto the globe. Purely visual. */

export const SHOOTING_STAR = Object.freeze({
  /** Flight time from the sky to the landing point. */
  fallMs: 1_350,
  /** Delay between stars when one link yields several ideas. */
  staggerMs: 320,
  /** Points farther than this from the view center sit behind the globe; the star dives to the limb instead. */
  visibleLimitDegrees: 84,
  /** Horizontal run of the fall as a share of the stage width, capped in pixels. */
  runShare: 0.34,
  maxRunPx: 300,
  /** Start this far above the top edge of the stage so the star enters already moving. */
  startAbovePx: 24,
});

type LngLat = [number, number];

const rad = Math.PI / 180;

function toVector([longitude, latitude]: LngLat): [number, number, number] {
  const lon = longitude * rad;
  const lat = latitude * rad;
  return [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
}

/** Great-circle distance in degrees between two [longitude, latitude] points. */
export function angularDistance(from: LngLat, to: LngLat): number {
  const [lon1, lat1] = [from[0] * rad, from[1] * rad];
  const [lon2, lat2] = [to[0] * rad, to[1] * rad];
  const h = Math.sin((lat2 - lat1) / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin((lon2 - lon1) / 2) ** 2;
  return (2 * Math.asin(Math.min(1, Math.sqrt(h)))) / rad;
}

/** Point `degrees` along the great circle from `from` toward `to`. */
export function pointToward(from: LngLat, to: LngLat, degrees: number): LngLat {
  const total = angularDistance(from, to);
  if (total < 1e-6) return [...from];
  const delta = total * rad;
  const f = Math.min(1, degrees / total);
  const a = Math.sin((1 - f) * delta) / Math.sin(delta);
  const b = Math.sin(f * delta) / Math.sin(delta);
  const p = toVector(from);
  const q = toVector(to);
  const x = a * p[0] + b * q[0];
  const y = a * p[1] + b * q[1];
  const z = a * p[2] + b * q[2];
  return [Math.atan2(y, x) / rad, Math.atan2(z, Math.hypot(x, y)) / rad];
}

/**
 * Where the star should land as seen from `center`: the idea itself when it faces the viewer, otherwise the point on
 * the visible rim in its direction, so the star disappears behind the globe where the idea really is.
 */
export function landingTarget(center: LngLat, idea: LngLat): { coordinate: LngLat; behindGlobe: boolean } {
  if (angularDistance(center, idea) <= SHOOTING_STAR.visibleLimitDegrees) return { coordinate: idea, behindGlobe: false };
  return { coordinate: pointToward(center, idea, SHOOTING_STAR.visibleLimitDegrees), behindGlobe: true };
}

/** Sky entry point: above the stage, offset sideways toward the roomier side so the trail crosses open space. */
export function starStart(target: { x: number; y: number }, stageWidth: number): { x: number; y: number } {
  const run = Math.min(SHOOTING_STAR.maxRunPx, stageWidth * SHOOTING_STAR.runShare);
  const direction = target.x > stageWidth * 0.62 ? -1 : 1;
  return { x: target.x + direction * run, y: -SHOOTING_STAR.startAbovePx };
}

/** Falling progress: gravity-like acceleration with a short soft touchdown. */
export function fallProgress(elapsedMs: number): number {
  const t = Math.max(0, Math.min(1, elapsedMs / SHOOTING_STAR.fallMs));
  return t < 0.86 ? (t / 0.86) ** 2 * 0.97 : 0.97 + 0.03 * Math.sin(((t - 0.86) / 0.14) * (Math.PI / 2));
}
