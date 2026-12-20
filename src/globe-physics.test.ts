import { describe, expect, it } from 'vitest';
import {
  GLOBE_PHYSICS,
  angularSpeed,
  dragRotationDelta,
  greatCircleArc,
  idleSpeedFactor,
  integrateAngularMotion,
  sampleAngularVelocity,
} from './globe-physics';

describe('globe physics', () => {
  it('maps a pointer drag to sphere-relative angular movement', () => {
    const wide = dragRotationDelta(100, 50, 1_200, 800);
    const compact = dragRotationDelta(100, 50, 390, 350);

    expect(wide.longitude).toBeLessThan(0);
    expect(wide.latitude).toBeGreaterThan(0);
    expect(Math.abs(compact.longitude)).toBeGreaterThan(Math.abs(wide.longitude));
  });

  it('smooths and caps flick velocity', () => {
    const velocity = sampleAngularVelocity(
      { longitude: 0, latitude: 0 },
      { longitude: -120, latitude: 90 },
      1 / 120,
    );

    expect(angularSpeed(velocity)).toBeCloseTo(GLOBE_PHYSICS.maxAngularSpeed, 5);
    expect(velocity.longitude).toBeLessThan(0);
    expect(velocity.latitude).toBeGreaterThan(0);
  });

  it('continues in the release direction and loses energy over time', () => {
    const startVelocity = { longitude: -70, latitude: 24 };
    const next = integrateAngularMotion(
      { longitude: 7, latitude: 28 },
      startVelocity,
      0.05,
    );

    expect(next.center.longitude).toBeLessThan(7);
    expect(next.center.latitude).toBeGreaterThan(28);
    expect(angularSpeed(next.velocity)).toBeLessThan(angularSpeed(startVelocity));
  });

  it('softly reflects vertical momentum at the polar camera limit', () => {
    const next = integrateAngularMotion(
      { longitude: 7, latitude: 74 },
      { longitude: 0, latitude: 80 },
      0.05,
    );

    expect(next.center.latitude).toBeLessThanOrEqual(GLOBE_PHYSICS.maxLatitude);
    expect(next.velocity.latitude).toBeLessThan(0);
    expect(Math.abs(next.velocity.latitude)).toBeLessThan(80);
  });

  it('caps long animation gaps before integrating motion', () => {
    const next = integrateAngularMotion(
      { longitude: 0, latitude: 0 },
      { longitude: 90, latitude: 0 },
      2,
    );

    expect(next.center.longitude).toBeCloseTo(90 * GLOBE_PHYSICS.maxFrameSeconds, 5);
  });

  it('eases the idle spin in after an interaction', () => {
    expect(idleSpeedFactor(0)).toBe(0);
    expect(idleSpeedFactor(GLOBE_PHYSICS.idleRampSeconds / 2)).toBeCloseTo(0.5, 5);
    expect(idleSpeedFactor(GLOBE_PHYSICS.idleRampSeconds * 4)).toBe(1);
  });

  it('samples a great-circle arc that starts and ends on the given points', () => {
    const arc = greatCircleArc([10, 53.5], [-9, 38.7]);
    expect(arc[0][0]).toBeCloseTo(10, 5);
    expect(arc[arc.length - 1][1]).toBeCloseTo(38.7, 5);
    expect(arc).toHaveLength(49);
    expect(greatCircleArc([10, 53.5], [10, 53.5])).toHaveLength(2);
  });
});
