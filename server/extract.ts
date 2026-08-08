import { Readability } from '@mozilla/readability';
import { JSDOM } from 'jsdom';
import { AppError } from './errors.js';
import type { AcquiredSource } from './fetcher.js';

export type ExtractedDocument = { title: string; text: string; sourceUrl: string };

export function extractReadableDocument(source: AcquiredSource): ExtractedDocument {
  if (source.contentType === 'text/plain') {
    const text = source.body.replace(/\s+/g, ' ').trim().slice(0, 40_000);
    if (text.length < 80) throw new AppError('EXTRACTION_FAILED', 'The source does not contain enough readable text.', 422);
    return { title: '', text, sourceUrl: source.finalUrl };
  }
  const dom = new JSDOM(source.body, { url: source.finalUrl });
  try {
    const article = new Readability(dom.window.document, { charThreshold: 60 }).parse();
    const fallbackTitle = dom.window.document.querySelector('title')?.textContent ?? '';
    const title = (article?.title ?? fallbackTitle).replace(/\s+/g, ' ').trim().slice(0, 180);
    const text = (article?.textContent ?? dom.window.document.body?.textContent ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 40_000);
    if (text.length < 80) throw new AppError('EXTRACTION_FAILED', 'The source does not contain enough readable text.', 422);
    return { title, text, sourceUrl: source.finalUrl };
  } finally {
    dom.window.close();
  }
}
