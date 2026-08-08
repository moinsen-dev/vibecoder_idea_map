export type SignalId = 'problem' | 'try' | 'test' | 'help';
export type ConnectionStatus = 'idle' | 'sent' | 'recipient' | 'accepted' | 'declined' | 'blocked' | 'reported' | 'completed';

export interface Neighbor {
  id: string;
  title: string;
  summary: string;
  category: string;
  stage: string;
  sourceDomain: string;
  claim: string;
  relation: 'same-problem' | 'same-workflow' | 'complementary';
  relationLabel: string;
  reasons: string[];
  need: string;
  offer: string;
  location: string;
  x: number;
  y: number;
}

export const project = {
  title: 'Quiet Route',
  summary: 'Ein Routenplaner, der ruhige Nebenstraßen, wenig Verkehr und reizärmere Wege für den täglichen Arbeitsweg bevorzugt.',
  category: 'Mobility',
  stage: 'Public beta',
  sourceDomain: 'quietroute.app',
  sourceUrl: 'https://quietroute.app',
  sourceParty: 'Quiet Route Studio',
  need: '5 Tester:innen für ruhige Pendelstrecken',
  needExpiry: 'läuft bis 22. Aug.',
};

export const neighbors: Neighbor[] = [
  {
    id: 'calmpath',
    title: 'CalmPath',
    summary: 'Barrierearme Stadtwege mit Fokus auf Lärm, Licht und Zugänglichkeit.',
    category: 'Accessibility',
    stage: 'Private beta',
    sourceDomain: 'calmpath.eu',
    claim: 'Verifizierte Creatorin',
    relation: 'same-problem',
    relationLabel: 'Gleiches Problem',
    reasons: ['Reizärmere Stadtwege', 'Zielgruppe: sensible Pendler:innen'],
    need: 'Sucht Routing-Daten für Hamburg',
    offer: 'Bietet Accessibility-Test',
    location: 'Hamburg',
    x: 18,
    y: 24,
  },
  {
    id: 'nightsteps',
    title: 'NightSteps',
    summary: 'Community-geprüfte Nachtwege mit Beleuchtungs- und Sicherheitsmerkmalen.',
    category: 'Safety',
    stage: 'Pilot',
    sourceDomain: 'nightsteps.city',
    claim: 'Verifizierte Organisation',
    relation: 'complementary',
    relationLabel: 'Ergänzt Bedarf & Angebot',
    reasons: ['Bietet Straßendaten', 'Sucht Integration mit Routenplanern'],
    need: 'Sucht Routing-Integration',
    offer: 'Bietet 4.200 geprüfte Wegsegmente',
    location: 'Berlin',
    x: 81,
    y: 21,
  },
  {
    id: 'wayline',
    title: 'Wayline',
    summary: 'Ein Tagebuch für Wege, Stimmung und wiederkehrende Mobilitätsmuster.',
    category: 'Wellbeing',
    stage: 'Prototype',
    sourceDomain: 'wayline.tools',
    claim: 'Nicht beansprucht',
    relation: 'same-workflow',
    relationLabel: 'Gleicher Workflow',
    reasons: ['Plant und bewertet Wege', 'Deutschsprachige Testgruppe'],
    need: 'Sucht 10 frühe Nutzer:innen',
    offer: 'Bietet Tagebuch-Feedback',
    location: 'Köln',
    x: 79,
    y: 74,
  },
  {
    id: 'softstreets',
    title: 'Soft Streets',
    summary: 'Offener Datensatz für Lärm, Baustellen und Fußverkehr in Städten.',
    category: 'Open data',
    stage: 'Live',
    sourceDomain: 'softstreets.org',
    claim: 'Quelle nennt Soft Streets e.V. · nicht verifiziert',
    relation: 'complementary',
    relationLabel: 'Ergänzt Bedarf & Angebot',
    reasons: ['Bietet Lärmdaten', 'Gleiche Region: Norddeutschland'],
    need: 'Sucht Feedback zur API',
    offer: 'Bietet offene Lärmdaten',
    location: 'Bremen',
    x: 17,
    y: 75,
  },
];

export const signalOptions: Array<{ id: SignalId; label: string; detail: string }> = [
  { id: 'problem', label: 'Ich habe dieses Problem', detail: 'Verifiziertes Relevanzsignal' },
  { id: 'try', label: 'Ich möchte es ausprobieren', detail: 'Konkrete Testabsicht' },
  { id: 'test', label: 'Ich kann es testen', detail: 'Kann eine Anfrage auslösen' },
  { id: 'help', label: 'Ich kann mit Daten helfen', detail: 'Passendes Angebot' },
];

export const validationSteps = [
  { id: 'attention', label: 'Aufmerksamkeit', value: '184', detail: 'Seitenaufrufe · reine Distribution, keine Nachfrage', color: 'cyan' },
  { id: 'relevance', label: 'Relevanz', value: '7', detail: 'Verifizierte Mitglieder haben dieses Problem', color: 'violet' },
  { id: 'intent', label: 'Testabsicht', value: '4', detail: 'Möchten testen oder einen konkreten Beitrag leisten', color: 'lime' },
  { id: 'commitment', label: 'Commitment', value: '2', detail: 'Beide Seiten haben eine Einführung akzeptiert', color: 'coral' },
  { id: 'outcome', label: 'Nützliches Ergebnis', value: '1', detail: 'Test fand statt und wurde beidseitig als nützlich markiert', color: 'gold' },
];

export const relationLegend = [
  { id: 'same-problem', label: 'Gleiches Problem' },
  { id: 'same-workflow', label: 'Gleicher Workflow' },
  { id: 'complementary', label: 'Ergänzender Bedarf' },
];
