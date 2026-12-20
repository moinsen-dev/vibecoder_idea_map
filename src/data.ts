export const categoryColors: Record<string, string> = {
  Lifestyle: '#ceff28',
  Marketing: '#ff7668',
  Productivity: '#63d5f3',
  Developer: '#9d8cff',
  Education: '#ffd966',
  Finance: '#53e6a0',
};

export function colorForCategory(category: string): string {
  if (categoryColors[category]) return categoryColors[category];
  const colors = ['#ceff28', '#63d5f3', '#ff7668', '#9d8cff', '#53e6a0'];
  const hash = [...category].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return colors[hash % colors.length];
}

export const ideaTypes = ['app', 'tool', 'automation', 'experiment', 'other'] as const;

/** Globe, legend, feed and Explore all colour an idea by its type: five fixed colours a visitor can learn. */
export const typeColors: Record<(typeof ideaTypes)[number], string> = {
  app: '#ceff28',
  tool: '#63d5f3',
  automation: '#ff7668',
  experiment: '#9d8cff',
  other: '#ffd966',
};

export const typeLabels: Record<(typeof ideaTypes)[number], string> = {
  app: 'Apps',
  tool: 'Tools',
  automation: 'Automations',
  experiment: 'Experiments',
  other: 'Other',
};

export function colorForType(type: string): string {
  return typeColors[type as keyof typeof typeColors] ?? typeColors.other;
}
