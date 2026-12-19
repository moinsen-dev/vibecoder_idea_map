// Holt echte öffentliche Landingpages und extrahiert sie mit dem Produktions-Extraktor (server/extract.ts, Readability, 40 000 Zeichen).
// Aufruf aus dem Repo-Wurzelordner: npx tsx docs/research/ax41-bench/build-real-pages.ts
import { writeFileSync } from 'node:fs';
import { extractReadableDocument } from '../../../server/extract.js';

const urls = [
  'https://liva.team/', 'https://kajuto.com/', 'https://tinideas.app/', 'https://testerpaykit.com/',
  'https://secretariat.moinsen.dev/', 'https://feedbackcafe.app/', 'https://umkreis.moinsen.dev/',
  'https://adventurist.moinsen.dev/de/', 'https://bonblick.app/', 'https://kinpal.app/', 'https://cenavo.app/',
];
const out: unknown[] = [];
for (const url of urls) {
  try {
    const r = await fetch(url, { redirect: 'follow', headers: { 'user-agent': 'IdeaMapBench/1.0 (+local test)' }, signal: AbortSignal.timeout(20_000) });
    const body = await r.text();
    const doc = extractReadableDocument({ body, contentType: 'text/html', finalUrl: r.url } as never);
    out.push({ id: new URL(url).hostname + (new URL(url).pathname.length > 1 ? new URL(url).pathname.replace(/\//g, '_') : ''), expected: 'publish', title: doc.title, text: doc.text });
    console.log(url, r.status, 'chars', doc.text.length);
  } catch (e) { console.log(url, 'FAIL', e instanceof Error ? e.message : e); }
}
writeFileSync(new URL('./fixtures/real-pages.json', import.meta.url), JSON.stringify(out, null, 1));
