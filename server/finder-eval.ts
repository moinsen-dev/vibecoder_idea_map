import { loadConfig } from './config.js';
import { IdeaDatabase } from './database.js';
import { OllamaEmbeddingProvider } from './embeddings.js';
import { IdeaFinder, OllamaRelationJudge, verdictFor } from './finder.js';

/**
 * Real-model check for "Does it already exist?" against the prototype database (docs/22).
 * [question, title that must be found] or [question, null] for a gap. The holdout was not looked at while tuning.
 */
const SETS: Record<string, Array<[string, string | null]>> = {
  tuning: [
    ['Remember grocery prices from receipts', 'Bonblick'],
    ['An app to feel safer walking home at night', 'Kinpal'],
    ['Read menus in a foreign language', 'Cenavo'],
    ['Practise reading sheet music', 'Sight-Reading'],
    ['Learn guitar without an internet connection', 'guitarist.tools'],
    ['Check the weather on a small display', 'Glance'],
    ['Keep API keys away from coding agents', 'Secretariat'],
    ['Find a babysitter at short notice', null],
    ['Turn a spreadsheet into a small web app', null],
    ['Share tools with neighbours in my building', null],
    ['Track my running routes', null],
    ['Plan meals for a family with allergies', null],
    ['Organise a book club', null],
    ['Find people to play board games with', null],
  ],
  // Written before the "close by" matches got their second look, and only used after it.
  fresh: [
    ['Check whether an email is a phishing attempt', 'MailAccess'],
    ['Plan the parts for a custom PC', '3D PC Builder'],
    ['Digitise and sort my old VHS tapes', 'Tapesplit'],
    ['Draw floor plans from code', 'ArchLang'],
    ['Notice when I blink too little at the screen', 'EyesRhythm'],
    ['Compare bonuses for opening a bank account', 'US Bank Bonus'],
    ['Find a dentist who is open on Sunday', null],
    ['Rent out my garage', null],
    ['Train my puppy', null],
    ['Share a car ride to work', null],
    ["Track my baby's sleep", null],
    ['Get help with my tax return', null],
  ],
  holdout: [
    ['Edit and sign PDF files offline', 'PDF Bop'],
    ['Use my iPad as a second screen', 'MeowDisplay'],
    ['Learn Vim commands by practising', 'hjkl'],
    ['Remember vocabulary with spaced repetition', 'Flashcards'],
    ['Record the sound of just one app on my Mac', 'Per-app'],
    ['Search files across all my external drives', 'RCHIVE'],
    ['See who used my computer while I was away', 'Someone Was Here'],
    ['Sell clothes I no longer wear', null],
    ['Remind me to take my medication', null],
    ['Find a flatmate in a new city', null],
    ['Split restaurant bills with friends', null],
    ['Practise speaking Spanish', null],
    ['Find a free parking spot', null],
    ['Plan the seating for a wedding', null],
  ],
};

const config = loadConfig();
const database = new IdeaDatabase(config.dbPath, false);
const finder = new IdeaFinder(database, new OllamaEmbeddingProvider(config), new OllamaRelationJudge(config));
const cases = SETS[process.argv[2] ?? 'tuning']!;
let right = 0;
let unanswered = 0;
let closeOnGaps = 0;
for (const [question, expected] of cases) {
  const started = Date.now();
  let near: Awaited<ReturnType<typeof finder.nearest>>;
  let judgements: Awaited<ReturnType<typeof finder.check>>['judgements'];
  try {
    near = await finder.nearest(question);
    ({ judgements } = await finder.check(question));
  } catch (error) {
    // Not an answer, so it counts neither as right nor as wrong.
    unanswered += 1;
    console.log(`----- ${question} -> ${(error as { code?: string }).code ?? 'failed'}`);
    continue;
  }
  const same = judgements.filter((entry) => entry.relation === 'same').map((entry) => near.find((idea) => idea.id === entry.id)?.title ?? '?');
  const ok = expected ? same.some((title) => title.startsWith(expected)) : same.length === 0;
  if (ok) right += 1;
  const close = expected ? [] : judgements.filter((entry) => entry.relation === 'related').map((entry) => near.find((idea) => idea.id === entry.id)?.title ?? '?');
  closeOnGaps += close.length;
  const seen = near.findIndex((idea) => expected && idea.title.startsWith(expected)) + 1;
  console.log(`${ok ? 'ok   ' : 'WRONG'} ${((Date.now() - started) / 1000).toFixed(1)}s ${question} -> ${verdictFor(judgements)}${expected ? ` (rank ${seen || '-'})` : ''} ${same.map((title) => title.slice(0, 30)).join(' + ')}${close.length ? ` ~ ${close.map((title) => title.slice(0, 34)).join(' ~ ')}` : ''}`);
}
console.log(`${right}/${cases.length - unanswered} right, ${unanswered} unanswered, ${closeOnGaps} "close by" on gaps`);
database.close();
