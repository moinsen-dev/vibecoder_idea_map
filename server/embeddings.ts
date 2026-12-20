import { createHash } from 'node:crypto';
import type { AppConfig } from './config.js';
import type { IdeaDatabase, PublicIdea } from './database.js';

/** Turns public idea text into unit vectors. Runs on the private server only; the model has no tools. */
export interface EmbeddingProvider {
  readonly model: string;
  embed(texts: string[]): Promise<Float32Array[]>;
}

/** Only public fields go in: title, summary, category, type and tags. Never source text, people or accounts. */
export function embeddingText(idea: Pick<PublicIdea, 'title' | 'summary' | 'category' | 'type' | 'tags'>): string {
  return `${idea.title}. ${idea.summary} Category: ${idea.category}. Type: ${idea.type}. Tags: ${idea.tags.join(', ')}.`;
}

export function textHash(model: string, text: string): string {
  return createHash('sha256').update(`${model}\0${text}`).digest('hex').slice(0, 32);
}

function normalize(vector: ArrayLike<number>): Float32Array {
  const out = Float32Array.from(vector);
  let norm = 0;
  for (const value of out) norm += value * value;
  norm = Math.sqrt(norm) || 1;
  for (let index = 0; index < out.length; index += 1) out[index] /= norm;
  return out;
}

export function cosine(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length) return 0;
  let sum = 0;
  for (let index = 0; index < a.length; index += 1) sum += a[index] * b[index];
  return sum;
}

export class OllamaEmbeddingProvider implements EmbeddingProvider {
  readonly model: string;

  constructor(private readonly config: Pick<AppConfig, 'ollamaUrl' | 'ollamaEmbedModel' | 'aiTimeoutMs'>) {
    this.model = config.ollamaEmbedModel;
  }

  async embed(texts: string[]): Promise<Float32Array[]> {
    const response = await fetch(`${this.config.ollamaUrl}/api/embed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // EmbeddingGemma's prompt for symmetric similarity between two documents.
      body: JSON.stringify({ model: this.model, input: texts.map((text) => `task: sentence similarity | query: ${text}`) }),
      signal: AbortSignal.timeout(this.config.aiTimeoutMs),
    });
    if (!response.ok) throw new Error(`embedding_http_${response.status}`);
    const body = await response.json() as { embeddings?: number[][] };
    if (!Array.isArray(body.embeddings) || body.embeddings.length !== texts.length) throw new Error('embedding_shape');
    return body.embeddings.map(normalize);
  }
}

/** Deterministic stand-in for tests and fixture mode: hashed word and word-pair counts, so overlapping texts are near. */
export class FixtureEmbeddingProvider implements EmbeddingProvider {
  readonly model = 'fixture-hash-256';

  async embed(texts: string[]): Promise<Float32Array[]> {
    return texts.map((text) => {
      const vector = new Float32Array(256);
      const words = text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [];
      for (const word of words) {
        const digest = createHash('sha256').update(word).digest();
        vector[digest[0]] += 1;
      }
      return normalize(vector);
    });
  }
}

/**
 * Keeps one vector per published idea in step with its current public text. A failed or missing model leaves
 * the old vectors in place, and similarity falls back to shared tags and categories.
 */
export class EmbeddingIndexer {
  private timer: NodeJS.Timeout | undefined;
  private running: Promise<void> | undefined;
  lastError: string | null = null;

  constructor(
    private readonly database: IdeaDatabase,
    private readonly provider: EmbeddingProvider,
    private readonly intervalMs: number,
  ) {}

  start(): void {
    void this.sync();
    this.timer = setInterval(() => void this.sync(), this.intervalMs);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async idle(): Promise<void> {
    await this.running;
  }

  sync(): Promise<void> {
    if (!this.running) {
      this.running = this.syncOnce().finally(() => {
        this.running = undefined;
      });
    }
    return this.running;
  }

  private async syncOnce(): Promise<void> {
    const ideas = this.database.allPublicIdeas();
    const stored = this.database.embeddingHashes();
    const stale = ideas
      .map((idea) => ({ idea, text: embeddingText(idea) }))
      .map((entry) => ({ ...entry, hash: textHash(this.provider.model, entry.text) }))
      .filter((entry) => stored.get(entry.idea.id) !== entry.hash);
    for (let start = 0; start < stale.length; start += 16) {
      const batch = stale.slice(start, start + 16);
      try {
        const vectors = await this.provider.embed(batch.map((entry) => entry.text));
        batch.forEach((entry, index) => {
          this.database.storeEmbedding(entry.idea.id, this.provider.model, vectors[index], entry.hash);
        });
        this.lastError = null;
      } catch (error) {
        this.lastError = error instanceof Error ? error.message : 'embedding_failed';
        return;
      }
    }
  }
}
