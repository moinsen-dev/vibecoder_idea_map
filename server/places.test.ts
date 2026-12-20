import { describe, expect, it } from 'vitest';
import { resolveCity } from './places.js';

describe('offline city gazetteer', () => {
  it('resolves cities by native, ASCII and exonym spellings inside their country', () => {
    expect(resolveCity('DE', 'Hamburg')).toMatchObject({ city: 'Hamburg', latitude: 53.55, longitude: 9.99 });
    expect(resolveCity('DE', 'Köln')?.city).toBe('Köln');
    expect(resolveCity('DE', 'Cologne')?.city).toBe('Köln');
    expect(resolveCity('DE', 'munchen')?.city).toBe('Munich');
    expect(resolveCity('PT', 'Lisbon')?.city).toBe('Lisbon');
    expect(resolveCity('DE', 'Hamburg, Germany')?.city).toBe('Hamburg');
  });

  it('refuses unknown places, wrong countries and missing input instead of guessing', () => {
    expect(resolveCity('DE', 'Atlantis')).toBeNull();
    expect(resolveCity('PT', 'Hamburg')).toBeNull();
    expect(resolveCity(null, 'Hamburg')).toBeNull();
    expect(resolveCity('DE', null)).toBeNull();
    expect(resolveCity('DE', 'x')).toBeNull();
    expect(resolveCity('de', 'Hamburg')).toBeNull();
  });
});
