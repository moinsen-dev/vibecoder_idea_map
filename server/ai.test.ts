import { describe, expect, it, vi } from 'vitest';
import { FixtureAiProvider, OllamaProvider, validateAiOutput } from './ai.js';

describe('AI contract', () => {
  it('validates a bounded publication output', () => {
    const result = validateAiOutput({
      decision: 'publish', reason_code: 'concrete_idea', is_spam: false,
      ideas: [{
        title: 'Tiny garden log', summary: 'A small application for keeping notes about a shared garden.',
        category: 'Climate', type: 'app', tags: ['garden'], country: null,
        location_confidence: 0, confidence: 0.9,
      }],
    });
    expect(result.ideas).toHaveLength(1);
  });

  it('drops model location confidence when no country was evidenced', () => {
    const result = validateAiOutput({
      decision: 'publish', reason_code: 'concrete_idea', is_spam: false,
      ideas: [{
        title: 'Tiny garden log', summary: 'A small application for keeping notes about a shared garden.',
        category: 'Climate', type: 'app', tags: ['garden'], country: null,
        location_confidence: 0.8, confidence: 0.9,
      }],
    });
    expect(result.ideas[0]?.location_confidence).toBe(0);
  });

  it('fails closed when the model omits the mandatory spam flag', () => {
    expect(() => validateAiOutput({
      decision: 'reject', reason_code: 'no_concrete_idea', ideas: [],
    })).toThrowError(/schema/);
  });

  it.each([
    { decision: 'publish', reason_code: 'concrete_idea', is_spam: false, ideas: [] },
    { decision: 'reject', reason_code: 'no_concrete_idea', is_spam: false, ideas: [{ title: 'bad' }] },
    {
      decision: 'publish', reason_code: 'concrete_idea', is_spam: false,
      ideas: [{ title: 'An idea', summary: 'A valid length summary for an idea.', category: 'Tools', type: 'app', tags: [], country: null, location_confidence: 0.5, confidence: 2 }],
    },
  ])('rejects invalid or contradictory output', (output) => {
    expect(() => validateAiOutput(output)).toThrowError(/schema/);
  });

  it('returns the deterministic two-idea fixture', async () => {
    const result = await new FixtureAiProvider().analyze({
      title: 'Family tools', sourceUrl: 'https://fixture.ideamap.local/family-recipes',
      text: 'We built a leftover recipe planner and a family pantry list in Germany. '.repeat(2),
    });
    expect(result.decision).toBe('publish');
    expect(result.ideas.map((idea) => idea.title)).toEqual(['Leftover Recipe Planner', 'Family Pantry List']);
  });

  it('fails closed when Ollama is unavailable', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('offline'));
    const provider = new OllamaProvider({ ollamaUrl: 'http://localhost:11434', ollamaModel: 'test', aiTimeoutMs: 50 });
    await expect(provider.analyze({ title: 'x', text: 'y'.repeat(100), sourceUrl: 'https://example.com' }))
      .rejects.toMatchObject({ code: 'AI_UNAVAILABLE' });
    fetchMock.mockRestore();
  });

  it('requires the spam flag explicitly in every Ollama response', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({
      message: {
        content: JSON.stringify({
          decision: 'reject', reason_code: 'no_concrete_idea', is_spam: false, ideas: [],
        }),
      },
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    const provider = new OllamaProvider({ ollamaUrl: 'http://localhost:11434', ollamaModel: 'test', aiTimeoutMs: 50 });

    await provider.analyze({ title: 'Commentary', text: 'No concrete product.', sourceUrl: 'https://example.com' });

    const request = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
      messages: Array<{ role: string; content: string }>;
    };
    expect(request.messages.find((message) => message.role === 'system')?.content)
      .toContain('is_spam field is mandatory in every response');
    fetchMock.mockRestore();
  });
});
