import { z } from 'zod';

// Höchstens drei Ideen je Quelle: mit acht bricht die Ausgabe bei großen Seiten an der Token-Grenze ab (docs/research/2026-12-19-ax41-lokales-modell.md).
export const MAX_IDEAS = 3;

export const ideaTypeSchema = z.enum(['app', 'tool', 'automation', 'experiment', 'other']);
export const decisionSchema = z.enum(['publish', 'reject', 'insufficient_content']);
export const reasonCodeSchema = z.enum([
  'concrete_idea',
  'no_concrete_idea',
  'insufficient_content',
  'spam',
  'unsupported_claims',
]);

const citySchema = z.string().trim().min(2).max(80).nullable().default(null);

const countrySchema = z
  .string()
  .regex(/^[A-Z]{2}$/)
  .nullable();

export const aiIdeaSchema = z.object({
  title: z.string().trim().min(3).max(90),
  summary: z.string().trim().min(12).max(280),
  category: z.string().trim().min(2).max(40),
  type: ideaTypeSchema,
  tags: z.array(z.string().trim().min(1).max(28)).max(6),
  country: countrySchema,
  city: citySchema,
  location_confidence: z.number().min(0).max(1),
  confidence: z.number().min(0).max(1),
});

export const aiOutputSchema = z
  .object({
    decision: decisionSchema,
    reason_code: reasonCodeSchema,
    is_spam: z.boolean(),
    ideas: z.array(aiIdeaSchema).max(MAX_IDEAS),
  })
  .superRefine((value, context) => {
    if (value.decision === 'publish' && value.ideas.length === 0) {
      context.addIssue({ code: 'custom', message: 'publish requires at least one idea', path: ['ideas'] });
    }
    if (value.decision !== 'publish' && value.ideas.length !== 0) {
      context.addIssue({ code: 'custom', message: 'non-publish decisions cannot include ideas', path: ['ideas'] });
    }
    for (const [index, idea] of value.ideas.entries()) {
      if (idea.country === null && idea.location_confidence !== 0) {
        context.addIssue({
          code: 'custom',
          message: 'location confidence must be zero without a country',
          path: ['ideas', index, 'location_confidence'],
        });
      }
    }
  });

// Input types: `city` is optional for callers (fixtures, tests); parsing fills it with null.
export type AiOutput = z.input<typeof aiOutputSchema>;
export type AiIdea = z.input<typeof aiIdeaSchema>;

export const ollamaJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['decision', 'reason_code', 'is_spam', 'ideas'],
  properties: {
    decision: { type: 'string', enum: decisionSchema.options },
    reason_code: { type: 'string', enum: reasonCodeSchema.options },
    is_spam: { type: 'boolean' },
    ideas: {
      type: 'array',
      maxItems: MAX_IDEAS,
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'title',
          'summary',
          'category',
          'type',
          'tags',
          'country',
          'city',
          'location_confidence',
          'confidence',
        ],
        properties: {
          title: { type: 'string', minLength: 3, maxLength: 90 },
          summary: { type: 'string', minLength: 12, maxLength: 280 },
          category: { type: 'string', minLength: 2, maxLength: 40 },
          type: { type: 'string', enum: ideaTypeSchema.options },
          tags: { type: 'array', maxItems: 6, items: { type: 'string', maxLength: 28 } },
          country: { anyOf: [{ type: 'string', pattern: '^[A-Z]{2}$' }, { type: 'null' }] },
          city: { anyOf: [{ type: 'string', minLength: 2, maxLength: 80 }, { type: 'null' }] },
          location_confidence: { type: 'number', minimum: 0, maximum: 1 },
          confidence: { type: 'number', minimum: 0, maximum: 1 },
        },
      },
    },
  },
} as const;
