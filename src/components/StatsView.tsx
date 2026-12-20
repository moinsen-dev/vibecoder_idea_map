import { Activity, Building2, CalendarDays, Globe2, Hash, Lightbulb, Radar, Sparkles } from 'lucide-react';
import { typeColors, typeLabels } from '../data';
import type { ExploreFilter, IdeaType, StatsDetail } from '../types';

interface StatsViewProps {
  stats: StatsDetail | null;
  onExplore: (filter: ExploreFilter) => void;
}

const format = new Intl.NumberFormat('en-US');

function countryName(code: string): string {
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase()) ?? code; }
  catch { return code; }
}

function shortDate(value: string): string {
  return new Date(`${value}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/** Every number counts ideas across the whole map, and every row opens the matching list in Explore. */
export function StatsView({ stats, onExplore }: StatsViewProps) {
  if (!stats) {
    return (
      <section className="stats-view" id="stats" aria-labelledby="stats-title">
        <header className="view-heading stats-heading"><div><h1 id="stats-title">Stats across the map</h1><p>Loading…</p></div></header>
      </section>
    );
  }
  const maxWeek = Math.max(...stats.weekly.map((week) => week.count), 1);
  const maxCategory = Math.max(...stats.byCategory.map((bucket) => bucket.count), 1);
  const maxType = Math.max(...stats.byType.map((bucket) => bucket.count), 1);

  return (
    <section className="stats-view" id="stats" aria-labelledby="stats-title">
      <header className="view-heading stats-heading">
        <div>
          <span>Live map signals</span>
          <h1 id="stats-title">Stats across the map</h1>
          <p>Counts over every published idea. Click any row to see the ideas behind it. Visitors are never tracked.</p>
        </div>
        <Radar aria-hidden="true" />
      </header>

      <div className="stats-primary" aria-label="Primary statistics">
        <div><Lightbulb aria-hidden="true" /><strong>{format.format(stats.totalIdeas)}</strong><span>ideas</span></div>
        <div><Globe2 aria-hidden="true" /><strong>{format.format(stats.countries)}</strong><span>countries</span></div>
        <div><Building2 aria-hidden="true" /><strong>{format.format(stats.cities)}</strong><span>cities</span></div>
        <div><CalendarDays aria-hidden="true" /><strong>{format.format(stats.thisWeek)}</strong><span>this week</span></div>
        <div><Activity aria-hidden="true" /><strong>{format.format(stats.today)}</strong><span>today</span></div>
      </div>

      <div className="stats-grid">
        <section className="signal-panel weekly-panel" aria-labelledby="weekly-signals">
          <header><h2 id="weekly-signals">New ideas per week</h2><span>Last 12 weeks</span></header>
          <ol className="week-bars">
            {stats.weekly.map((week) => (
              <li key={week.weekStart} title={`Week of ${shortDate(week.weekStart)}: ${week.count}`}>
                <b style={{ height: `${Math.max(week.count ? 6 : 2, (week.count / maxWeek) * 100)}%` }} />
                <span>{shortDate(week.weekStart)}</span>
                <em className="sr-only">{week.count} ideas</em>
              </li>
            ))}
          </ol>
        </section>

        <section className="signal-panel" aria-labelledby="type-signals">
          <header><h2 id="type-signals">What people build</h2><span>By type</span></header>
          <div className="signal-bars">
            {stats.byType.map(({ key, count }) => (
              <button type="button" key={key} onClick={() => onExplore({ type: key as IdeaType })}
                style={{ '--signal-color': typeColors[key as IdeaType] ?? typeColors.other } as React.CSSProperties}>
                <span>{typeLabels[key as IdeaType] ?? key}</span>
                <i><b style={{ width: `${(count / maxType) * 100}%` }} /></i>
                <strong>{count}</strong>
              </button>
            ))}
          </div>
        </section>

        <section className="signal-panel" aria-labelledby="category-signals">
          <header><h2 id="category-signals">Categories</h2><span>Top {stats.byCategory.length}</span></header>
          <div className="signal-bars">
            {stats.byCategory.map(({ key, count }) => (
              <button type="button" key={key} onClick={() => onExplore({ category: key })}>
                <span>{key}</span>
                <i><b style={{ width: `${(count / maxCategory) * 100}%` }} /></i>
                <strong>{count}</strong>
              </button>
            ))}
          </div>
        </section>

        <section className="signal-panel location-panel" aria-labelledby="location-signals">
          <header><h2 id="location-signals">Countries</h2><span>Explicit evidence only</span></header>
          <ol>
            {stats.byCountry.map(({ key, count }, index) => (
              <li key={key}>
                <button type="button" onClick={() => onExplore({ country: key })}>
                  <span>{String(index + 1).padStart(2, '0')}</span><strong>{countryName(key)}</strong><b>{count}</b>
                </button>
              </li>
            ))}
          </ol>
          <p><Globe2 aria-hidden="true" /><span><strong>{stats.unlocated}</strong> ideas stay unlocated because the source names no country. <button type="button" className="inline-link" onClick={() => onExplore({ country: 'none' })}>Show them</button></span></p>
        </section>

        <section className="signal-panel location-panel" aria-labelledby="city-signals">
          <header><h2 id="city-signals">Cities</h2><span>City level, never exact</span></header>
          {stats.byCity.length ? (
            <ol>
              {stats.byCity.map(({ key, country, count }, index) => (
                <li key={`${country}-${key}`}>
                  <button type="button" onClick={() => onExplore({ country, city: key })}>
                    <span>{String(index + 1).padStart(2, '0')}</span><strong>{key}, {countryName(country)}</strong><b>{count}</b>
                  </button>
                </li>
              ))}
            </ol>
          ) : <p>No city is known yet.</p>}
        </section>

        <section className="signal-panel" aria-labelledby="tag-signals">
          <header><h2 id="tag-signals"><Hash aria-hidden="true" />Top tags</h2><span>Click to filter</span></header>
          <div className="tag-cloud">
            {stats.topTags.map(({ key, count }) => (
              <button type="button" key={key} onClick={() => onExplore({ tag: key })}>{key}<b>{count}</b></button>
            ))}
          </div>
          {stats.newestCountries.length ? (
            <p className="newest-countries"><Sparkles aria-hidden="true" />Newest on the map: {stats.newestCountries.map((entry) => countryName(entry.country)).join(', ')}</p>
          ) : null}
        </section>
      </div>
    </section>
  );
}
