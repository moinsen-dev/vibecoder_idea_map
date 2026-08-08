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
