import { describe, expect, it } from 'vitest';
import { greatCircleArc, idleSpeedFactor } from './globe-motion';

describe('globe motion', () => {
  it('eases the idle spin in after an interaction', () => {
    expect(idleSpeedFactor(0)).toBe(0);
    expect(idleSpeedFactor(2.5 / 2)).toBeCloseTo(0.5, 5);
    expect(idleSpeedFactor(2.5 * 4)).toBe(1);
  });

  it('samples a great-circle arc that starts and ends on the given points', () => {
    const arc = greatCircleArc([10, 53.5], [-9, 38.7]);
    expect(arc[0][0]).toBeCloseTo(10, 5);
    expect(arc[arc.length - 1][1]).toBeCloseTo(38.7, 5);
    expect(arc).toHaveLength(49);
    expect(greatCircleArc([10, 53.5], [10, 53.5])).toHaveLength(2);
  });
});
