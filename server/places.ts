import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

// City gazetteer: GeoNames "cities15000" (CC BY 4.0, https://www.geonames.org), built by scripts/build-gazetteer.mjs.
// The model only names a city; coordinates always come from this offline table, never from the model.
type CityRow = [name: string, ascii: string, country: string, latitude: number, longitude: number, population: number, alternates: string[]];

export type ResolvedCity = { city: string; latitude: number; longitude: number };

let index: Map<string, CityRow> | null = null;

export function normalizePlaceName(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function load(): Map<string, CityRow> {
  if (index) return index;
  const rows = JSON.parse(gunzipSync(readFileSync(new URL('./data/cities15000.json.gz', import.meta.url))).toString('utf8')) as CityRow[];
  const next = new Map<string, CityRow>();
  for (const row of rows) {
    for (const label of [row[0], row[1], ...row[6]]) {
      const key = `${row[2]}|${normalizePlaceName(label)}`;
      const existing = next.get(key);
      if (!existing || row[5] > existing[5]) next.set(key, row);
    }
  }
  index = next;
  return next;
}

/** Resolves a city name inside a country to display coordinates; null when the pair is not an exact gazetteer match. */
export function resolveCity(country: string | null, cityName: string | null): ResolvedCity | null {
  if (!country || !cityName || !/^[A-Z]{2}$/.test(country)) return null;
  const query = normalizePlaceName(cityName.split(',')[0] ?? '');
  if (query.length < 2) return null;
  const row = load().get(`${country}|${query}`);
  return row ? { city: row[0], latitude: row[3], longitude: row[4] } : null;
}
