import { Activity, Globe2, Lightbulb, Radar } from 'lucide-react';
import { useMemo } from 'react';
import type { Idea, Metrics } from '../types';
import { colorForCategory } from '../data';

interface StatsViewProps { ideas: Idea[]; metrics: Metrics }

const format = new Intl.NumberFormat('en-US');

function countryName(code: string): string {
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase()) ?? code; }
  catch { return code; }
}

export function StatsView({ ideas, metrics }: StatsViewProps) {
  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    ideas.forEach((idea) => counts.set(idea.category, (counts.get(idea.category) ?? 0) + 1));
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [ideas]);
  const locations = useMemo(() => {
    const counts = new Map<string, number>();
    ideas.forEach((idea) => {
      const label = idea.countryCode ? countryName(idea.countryCode) : 'Worldwide / unstated';
      counts.set(label, (counts.get(label) ?? 0) + 1);
    });
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [ideas]);
  const maxCategory = Math.max(...categories.map(([, count]) => count), 1);
  const worldwide = ideas.filter((idea) => !idea.countryCode).length;

  return (
    <section className="stats-view" id="stats" aria-labelledby="stats-title">
      <header className="view-heading stats-heading">
        <div>
          <span>Live map signals</span>
          <h1 id="stats-title">Stats across the map</h1>
          <p>Transparent totals from published interpretations, without tracking visitors.</p>
        </div>
        <Radar aria-hidden="true" />
      </header>

      <div className="stats-primary" aria-label="Primary statistics">
        <div><Lightbulb aria-hidden="true" /><strong>{format.format(metrics.totalIdeas)}</strong><span>published ideas</span></div>
        <div><Globe2 aria-hidden="true" /><strong>{format.format(metrics.representedCountries)}</strong><span>represented countries</span></div>
        <div><Activity aria-hidden="true" /><strong>{format.format(metrics.ideasToday)}</strong><span>published today</span></div>
      </div>

      <div className="stats-grid">
        <section className="signal-panel" aria-labelledby="category-signals">
          <header><h2 id="category-signals">Category signals</h2><span>Loaded ideas</span></header>
          <div className="signal-bars">
            {categories.map(([name, count]) => (
              <div key={name} style={{ '--signal-color': colorForCategory(name) } as React.CSSProperties}>
                <span>{name}</span>
                <i><b style={{ width: `${(count / maxCategory) * 100}%` }} /></i>
                <strong>{count}</strong>
              </div>
            ))}
          </div>
        </section>

        <section className="signal-panel location-panel" aria-labelledby="location-signals">
          <header><h2 id="location-signals">Location signals</h2><span>Explicit evidence only</span></header>
          <ol>
            {locations.map(([name, count], index) => (
              <li key={name}><span>{String(index + 1).padStart(2, '0')}</span><strong>{name}</strong><b>{count}</b></li>
            ))}
          </ol>
          <p><Globe2 aria-hidden="true" /><span><strong>{worldwide}</strong> ideas intentionally remain unlocated when the source gives no reliable country.</span></p>
        </section>
      </div>
    </section>
  );
}
