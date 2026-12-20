export const NEED_KINDS = [
  'looking_for_testers', 'looking_for_collaborator', 'looking_for_design_partner',
  'looking_for_first_customer', 'looking_for_integration',
  'offering_testing', 'offering_feedback', 'offering_distribution',
  'offering_technical_help', 'offering_integration',
] as const;
export type NeedKind = typeof NEED_KINDS[number];

export const NEED_LABELS: Record<NeedKind, string> = {
  looking_for_testers: 'Testers',
  looking_for_collaborator: 'A collaborator',
  looking_for_design_partner: 'A design partner',
  looking_for_first_customer: 'First customers',
  looking_for_integration: 'An integration',
  offering_testing: 'Testing',
  offering_feedback: 'Product feedback',
  offering_distribution: 'Distribution',
  offering_technical_help: 'Technical help',
  offering_integration: 'An integration',
};

export const isLooking = (kind: NeedKind) => kind.startsWith('looking_for_');

export function needsFrom(value: unknown): NeedKind[] {
  return Array.isArray(value)
    ? value.filter((kind): kind is NeedKind => typeof kind === 'string' && (NEED_KINDS as readonly string[]).includes(kind))
    : [];
}

export const CONNECTION_INTENTS = [
  'general', 'testing', 'collaboration', 'design_partner', 'first_customer', 'integration',
  'feedback', 'distribution', 'technical_help',
] as const;
export type ConnectionIntent = typeof CONNECTION_INTENTS[number];

export const INTENT_LABELS: Record<ConnectionIntent, string> = {
  general: 'Say hello: we work on similar things',
  testing: 'Testing',
  collaboration: 'Working together',
  design_partner: 'Design partnership',
  first_customer: 'Becoming a customer',
  integration: 'An integration',
  feedback: 'Product feedback',
  distribution: 'Distribution',
  technical_help: 'Technical help',
};

/** The request most likely wanted when someone answers a declared need. */
export function intentForNeeds(needs: NeedKind[]): ConnectionIntent {
  if (needs.includes('looking_for_testers') || needs.includes('offering_testing')) return 'testing';
  if (needs.includes('looking_for_integration') || needs.includes('offering_integration')) return 'integration';
  if (needs.includes('looking_for_collaborator') || needs.includes('offering_technical_help')) return 'collaboration';
  if (needs.includes('looking_for_design_partner') || needs.includes('offering_feedback')) return 'design_partner';
  return 'general';
}
