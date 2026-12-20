const IDLE_RAMP_SECONDS = 2.5;

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

/** Smoothstep ease-in so the idle spin builds up softly after a drag, wheel zoom or coast instead of jumping to full speed. */
export function idleSpeedFactor(secondsSinceInteraction: number): number {
  const t = clamp(secondsSinceInteraction / IDLE_RAMP_SECONDS, 0, 1);
  return t * t * (3 - 2 * t);
}

/** Great-circle path between two [longitude, latitude] points, sampled for a GeoJSON line on the globe. */
export function greatCircleArc(
  from: [number, number],
  to: [number, number],
  segments = 48,
): [number, number][] {
  const rad = Math.PI / 180;
  const [lon1, lat1] = [from[0] * rad, from[1] * rad];
  const [lon2, lat2] = [to[0] * rad, to[1] * rad];
  const delta = 2 * Math.asin(Math.sqrt(
    Math.sin((lat2 - lat1) / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin((lon2 - lon1) / 2) ** 2,
  ));
  if (delta < 1e-6) return [from, to];
  const path: [number, number][] = [];
  let previousLongitude = from[0];
  for (let step = 0; step <= segments; step += 1) {
    const f = step / segments;
    const a = Math.sin((1 - f) * delta) / Math.sin(delta);
    const b = Math.sin(f * delta) / Math.sin(delta);
    const x = a * Math.cos(lat1) * Math.cos(lon1) + b * Math.cos(lat2) * Math.cos(lon2);
    const y = a * Math.cos(lat1) * Math.sin(lon1) + b * Math.cos(lat2) * Math.sin(lon2);
    const z = a * Math.sin(lat1) + b * Math.sin(lat2);
    let longitude = Math.atan2(y, x) / rad;
    while (longitude - previousLongitude > 180) longitude -= 360;
    while (longitude - previousLongitude < -180) longitude += 360;
    previousLongitude = longitude;
    path.push([longitude, Math.atan2(z, Math.hypot(x, y)) / rad]);
  }
  return path;
}
