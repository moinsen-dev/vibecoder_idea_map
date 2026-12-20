// Builds server/data/cities15000.json.gz from the GeoNames "cities15000" dump (CC BY 4.0, https://www.geonames.org).
// Usage: node scripts/build-gazetteer.mjs path/to/cities15000.txt
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const source = process.argv[2];
if (!source) throw new Error('Pass the path to cities15000.txt');
const LATIN = /^[\p{Script=Latin}\s.'’-]+$/u;
const rows = readFileSync(source, 'utf8').split('\n').filter(Boolean).map((line) => {
  const f = line.split('\t');
  const [name, ascii] = [f[1], f[2]];
  const alternates = [...new Set(f[3].split(',').filter((a) => a && a !== name && a !== ascii && LATIN.test(a)))].slice(0, 40);
  return [name, ascii, f[8], Math.round(Number(f[4]) * 100) / 100, Math.round(Number(f[5]) * 100) / 100, Number(f[14]), alternates];
});
writeFileSync(new URL('../server/data/cities15000.json.gz', import.meta.url), gzipSync(JSON.stringify(rows), { level: 9 }));
console.log(`${rows.length} cities written`);
