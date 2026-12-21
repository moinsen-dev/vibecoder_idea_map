import type { AiIdea } from './ai-schema.js';

/**
 * Function words that are common in German, Spanish, French or Dutch text and rare in English. A published idea
 * must read in English (SYSTEM_INSTRUCTION in ai.ts); the corpus uses this as a cheap, deterministic check.
 */
const NON_ENGLISH_WORDS = new Set([
  // German
  'der', 'das', 'und', 'mit', 'für', 'fuer', 'ein', 'eine', 'einen', 'ist', 'sind', 'nicht', 'auf', 'zum',
  'zur', 'von', 'dem', 'des', 'wir', 'ihr', 'werden', 'oder', 'über', 'bei',
  // Spanish
  'el', 'los', 'las', 'del', 'una', 'para', 'con', 'que', 'por', 'como', 'aplicación', 'herramienta',
  // French
  'le', 'les', 'une', 'des', 'pour', 'avec', 'est', 'dans', 'sur', 'outil',
  // Dutch
  'het', 'een', 'voor', 'naar',
]);

/** Returns the non-English marker words found in the visible idea text (title, summary, category, tags). */
export function nonEnglishMarkers(idea: Pick<AiIdea, 'title' | 'summary' | 'category' | 'tags'>): string[] {
  const text = [idea.title, idea.summary, idea.category, ...idea.tags].join(' ').toLowerCase();
  const words = text.split(/[^\p{L}]+/u).filter(Boolean);
  return [...new Set(words.filter((word) => NON_ENGLISH_WORDS.has(word)))];
}
