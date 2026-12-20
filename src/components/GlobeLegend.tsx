import { BarChart3 } from 'lucide-react';
import { ideaTypes, typeColors, typeLabels } from '../data';
import type { IdeaType, StatsDetail } from '../types';

interface GlobeLegendProps {
  stats: StatsDetail | null;
  hidden: Set<IdeaType>;
  onToggle: (type: IdeaType) => void;
  onShowOnly: (type: IdeaType) => void;
  onStats: () => void;
}

/** What the coloured points mean, how many there are, and a click to show or hide each kind. */
export function GlobeLegend({ stats, hidden, onToggle, onShowOnly, onStats }: GlobeLegendProps) {
  const count = (type: IdeaType) => stats?.byType.find((bucket) => bucket.key === type)?.count ?? 0;
  return (
    <section className="globe-legend" aria-label="Map legend">
      <header>
        <h2>On the map</h2>
        <span>{stats ? `${stats.totalIdeas} ideas · ${stats.countries} ${stats.countries === 1 ? 'country' : 'countries'}` : 'Loading'}</span>
      </header>
      <ul>
        {ideaTypes.map((type) => (
          <li key={type}>
            <button
              type="button"
              aria-pressed={!hidden.has(type)}
              className={hidden.has(type) ? 'off' : ''}
              onClick={() => onToggle(type)}
              onDoubleClick={() => onShowOnly(type)}
              title={`Show or hide ${typeLabels[type].toLowerCase()} · double-click to show only these`}
              style={{ '--legend-color': typeColors[type] } as React.CSSProperties}
            >
              <i aria-hidden="true" />
              <span>{typeLabels[type]}</span>
              <b>{count(type)}</b>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="legend-stats" onClick={onStats}>
        <BarChart3 aria-hidden="true" />All statistics
      </button>
    </section>
  );
}
