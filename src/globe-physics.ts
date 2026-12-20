export interface GlobeVector {
  longitude: number;
  latitude: number;
}

export const GLOBE_PHYSICS = Object.freeze({
  autoLongitudeSpeed: -2.4,
  idleRampSeconds: 2.5,
  dampingPerSecond: 2.4,
  idleFrameSeconds: 1 / 30,
  maxAngularSpeed: 95,
  maxFrameSeconds: 0.05,
  maxLatitude: 75,
  polarRestitution: 0.32,
  stopAngularSpeed: 0.12,
  velocityBlend: 0.45,
  verticalDragRatio: 0.82,
});

const ZERO_VECTOR: GlobeVector = { longitude: 0, latitude: 0 };

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

export function angularSpeed(vector: GlobeVector): number {
  return Math.hypot(vector.longitude, vector.latitude);
}

export function dragRotationDelta(
  deltaX: number,
  deltaY: number,
  width: number,
  height: number,
): GlobeVector {
  const apparentDiameter = Math.max(280, Math.min(width, height));
  const degreesPerPixel = 360 / (Math.PI * apparentDiameter);
  return {
    longitude: -deltaX * degreesPerPixel,
    latitude: deltaY * degreesPerPixel * GLOBE_PHYSICS.verticalDragRatio,
  };
}

export function sampleAngularVelocity(
  previous: GlobeVector,
  delta: GlobeVector,
  elapsedSeconds: number,
): GlobeVector {
  const sampleSeconds = clamp(elapsedSeconds, 1 / 120, 0.08);
  const blend = GLOBE_PHYSICS.velocityBlend;
  const sampled = {
    longitude: previous.longitude * (1 - blend) + (delta.longitude / sampleSeconds) * blend,
    latitude: previous.latitude * (1 - blend) + (delta.latitude / sampleSeconds) * blend,
  };
  const speed = angularSpeed(sampled);
  if (speed <= GLOBE_PHYSICS.maxAngularSpeed) return sampled;
  const scale = GLOBE_PHYSICS.maxAngularSpeed / speed;
  return { longitude: sampled.longitude * scale, latitude: sampled.latitude * scale };
}

export function integrateAngularMotion(
  center: GlobeVector,
  velocity: GlobeVector,
  elapsedSeconds: number,
): { center: GlobeVector; velocity: GlobeVector } {
  const frameSeconds = clamp(elapsedSeconds, 0, GLOBE_PHYSICS.maxFrameSeconds);
  if (frameSeconds === 0 || angularSpeed(velocity) === 0) {
    return { center: { ...center }, velocity: { ...velocity } };
  }

  let latitudeVelocity = velocity.latitude;
  let latitude = center.latitude + latitudeVelocity * frameSeconds;
  if (latitude > GLOBE_PHYSICS.maxLatitude) {
    const overshoot = latitude - GLOBE_PHYSICS.maxLatitude;
    latitude = GLOBE_PHYSICS.maxLatitude - overshoot * GLOBE_PHYSICS.polarRestitution;
    latitudeVelocity = -Math.abs(latitudeVelocity) * GLOBE_PHYSICS.polarRestitution;
  } else if (latitude < -GLOBE_PHYSICS.maxLatitude) {
    const overshoot = -GLOBE_PHYSICS.maxLatitude - latitude;
    latitude = -GLOBE_PHYSICS.maxLatitude + overshoot * GLOBE_PHYSICS.polarRestitution;
    latitudeVelocity = Math.abs(latitudeVelocity) * GLOBE_PHYSICS.polarRestitution;
  }

  const damping = Math.exp(-GLOBE_PHYSICS.dampingPerSecond * frameSeconds);
  let nextVelocity = {
    longitude: velocity.longitude * damping,
    latitude: latitudeVelocity * damping,
  };
  if (angularSpeed(nextVelocity) < GLOBE_PHYSICS.stopAngularSpeed) nextVelocity = { ...ZERO_VECTOR };

  return {
    center: {
      longitude: center.longitude + velocity.longitude * frameSeconds,
      latitude,
    },
    velocity: nextVelocity,
  };
}

/** Smoothstep ease-in so the idle spin builds up softly after a drag, wheel zoom or coast instead of jumping to full speed. */
export function idleSpeedFactor(secondsSinceInteraction: number): number {
  const t = clamp(secondsSinceInteraction / GLOBE_PHYSICS.idleRampSeconds, 0, 1);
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
