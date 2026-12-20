// Läuft aus dem Repo-Wurzelordner: OLLAMA_URL=... OLLAMA_MODEL=... npx tsx docs/research/ax41-bench/bench-long.ts
// Nutzt exakt den Produktions-Provider (Prompt, Schema, Parser) aus server/ai.ts, ändert nichts am Repo.
import { readFileSync } from 'node:fs';
import { OllamaProvider } from '../../../server/ai.js';

const cases = JSON.parse(readFileSync(new URL(`./fixtures/${process.env.FIXTURE ?? 'long-cases.json'}`, import.meta.url), 'utf8')) as Array<{ id: string; expected: string; title: string; text: string }>;
const provider = new OllamaProvider({
  ollamaUrl: process.env.OLLAMA_URL ?? 'http://127.0.0.1:11434',
  ollamaModel: process.env.OLLAMA_MODEL ?? 'qwen3.5:4b',
  aiTimeoutMs: Number(process.env.AI_TIMEOUT_MS ?? 90_000),
});
const only = process.env.ONLY?.split(',');
const rows: unknown[] = [];
for (const c of cases.filter((x) => !only || only.includes(x.id))) {
  const t0 = Date.now(); const text = c.text.slice(0, Number(process.env.CHAR_LIMIT ?? 40_000));
  let actual = '', ok = false;
  try {
    const out = await provider.analyze({ title: c.title, text, sourceUrl: `https://bench.local/${c.id}` });
    actual = out.decision; ok = c.expected === 'any' || out.decision === c.expected;
  } catch (e) { actual = `error: ${e instanceof Error ? e.message : String(e)}`.slice(0, 120); }
  const sec = (Date.now() - t0) / 1000;
  rows.push({ id: c.id, chars: text.length, expected: c.expected, actual, ok, sec });
  console.log(JSON.stringify(rows.at(-1)));
}
const bad = rows.filter((r) => !(r as { ok: boolean }).ok).length;
console.log(JSON.stringify({ model: process.env.OLLAMA_MODEL, cases: rows.length, failed: bad }));
process.exitCode = bad ? 1 : 0;
