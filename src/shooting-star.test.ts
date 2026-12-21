import { describe, expect, it } from 'vitest';
import { SHOOTING_STAR, angularDistance, fallProgress, landingTarget, pointToward, starStart } from './shooting-star';

describe('shooting star', () => {
  it('measures great-circle distance in degrees', () => {
    expect(angularDistance([0, 0], [90, 0])).toBeCloseTo(90, 6);
    expect(angularDistance([10, 53.5], [10, 53.5])).toBeCloseTo(0, 6);
    expect(angularDistance([-179, 0], [179, 0])).toBeCloseTo(2, 6);
  });

  it('lands on the idea when it faces the viewer', () => {
    const hamburg: [number, number] = [9.99, 53.55];
    expect(landingTarget([7, 28], hamburg)).toEqual({ coordinate: hamburg, behindGlobe: false });
  });

  it('dives to the visible rim in the direction of an idea behind the globe', () => {
    const center: [number, number] = [7, 28];
    const sydney: [number, number] = [151.2, -33.87];
    const { coordinate, behindGlobe } = landingTarget(center, sydney);
    expect(behindGlobe).toBe(true);
    expect(angularDistance(center, coordinate)).toBeCloseTo(SHOOTING_STAR.visibleLimitDegrees, 4);
    expect(angularDistance(coordinate, sydney) + SHOOTING_STAR.visibleLimitDegrees)
      .toBeCloseTo(angularDistance(center, sydney), 4);
  });

  it('walks along the great circle', () => {
    const halfway = pointToward([0, 0], [90, 0], 45);
    expect(halfway[0]).toBeCloseTo(45, 6);
    expect(halfway[1]).toBeCloseTo(0, 6);
  });

  it('enters from above the stage on the roomier side', () => {
    const left = starStart({ x: 200, y: 400 }, 1_000);
    expect(left.y).toBeLessThan(0);
    expect(left.x).toBeGreaterThan(200);
    const right = starStart({ x: 800, y: 400 }, 1_000);
    expect(right.x).toBeLessThan(800);
    expect(Math.abs(starStart({ x: 100, y: 200 }, 375).x - 100)).toBeLessThanOrEqual(375 * SHOOTING_STAR.runShare + 1e-9);
  });

  it('accelerates monotonically and touches down exactly at the end', () => {
    let previous = -1;
    for (let ms = 0; ms <= SHOOTING_STAR.fallMs; ms += 25) {
      const value = fallProgress(ms);
      expect(value).toBeGreaterThanOrEqual(previous);
      previous = value;
    }
    expect(fallProgress(0)).toBe(0);
    expect(fallProgress(SHOOTING_STAR.fallMs)).toBeCloseTo(1, 9);
    expect(fallProgress(SHOOTING_STAR.fallMs * 2)).toBeCloseTo(1, 9);
    expect(fallProgress(SHOOTING_STAR.fallMs * 0.25)).toBeLessThan(0.25);
  });
});
