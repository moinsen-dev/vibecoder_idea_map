// Baut realistische Langtext-Fälle (Produktions-Grenze: 40 000 Zeichen, server/extract.ts) aus öffentlichen Seiten.
import { readFileSync, writeFileSync } from 'node:fs';
const here = new URL('./fixtures/', import.meta.url);
const clean = (s) => s
  .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\[\[[^\]]*\]\]/g, ' ')
  .replace(/\{\{[^}]*\}\}/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40_000);
const r = (f) => clean(readFileSync(new URL(f, here), 'utf8'));
const cases = [
  { id: 'readme-llamacpp', expected: 'publish', title: 'llama.cpp', text: r('raw-llamacpp.md') },
  { id: 'readme-textual', expected: 'publish', title: 'Textual', text: r('raw-textual.md') },
  { id: 'readme-llm-long', expected: 'publish', title: 'LLM: command-line access to language models', text: r('raw-llm.md') },
  { id: 'docs-ollama-faq', expected: 'any', title: 'Ollama FAQ', text: r('raw-ollama-faq.md') },
  { id: 'wiki-ai-long', expected: 'reject', title: 'Artificial intelligence', text: r('raw-ai-wiki.txt') },
  { id: 'de-publish', expected: 'publish', title: 'Mein Wochenendprojekt', text: 'Ich habe in Hamburg eine kleine Web-App gebaut, mit der Nachbarn Werkzeuge verleihen können. Man trägt Bohrmaschine oder Leiter ein, andere reservieren sie per Handy und markieren die Rückgabe. Die App läuft komplett im Browser und speichert nichts auf einem Server. Entstanden ist sie an einem Wochenende mit KI-Unterstützung für den Code; Feedback aus der Nachbarschaft hat die Reservierungsansicht deutlich vereinfacht.' },
  { id: 'de-reject', expected: 'reject', title: 'KI und Gesellschaft', text: 'Künstliche Intelligenz wird unsere Gesellschaft verändern. In diesem Essay denke ich über Kreativität, Arbeit und Verantwortung nach. Ein konkretes Produkt, Werkzeug oder Experiment wird hier nicht beschrieben, es geht nur um allgemeine Gedanken und Meinungen zur Zukunft.' },
];
for (const c of cases) console.log(c.id, c.text.length, 'chars');
writeFileSync(new URL('long-cases.json', here), JSON.stringify(cases, null, 1));
