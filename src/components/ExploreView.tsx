import { ArrowUpRight, Search, SlidersHorizontal } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Idea } from '../types';
import { colorForCategory } from '../data';

interface ExploreViewProps {
  ideas: Idea[];
  onSelect: (idea: Idea) => void;
}

function countryName(code: string | null): string {
  if (!code) return 'Worldwide';
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase()) ?? code; }
  catch { return code; }
}

export function ExploreView({ ideas, onSelect }: ExploreViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const categories = useMemo(() => ['All', ...new Set(ideas.map((idea) => idea.category))], [ideas]);
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return ideas.filter((idea) => {
      const matchesCategory = category === 'All' || idea.category === category;
      const haystack = `${idea.title} ${idea.summary} ${idea.category} ${idea.tags.join(' ')}`.toLowerCase();
      return matchesCategory && (!needle || haystack.includes(needle));
    });
  }, [category, ideas, query]);

  return (
    <section className="explore-view" id="explore" aria-labelledby="explore-title">
      <header className="view-heading">
        <div>
          <span>Interpretation archive</span>
          <h1 id="explore-title">Explore discoveries</h1>
          <p>Browse the ideas the local AI found before opening their original sources.</p>
        </div>
        <label className="explore-search">
          <Search aria-hidden="true" />
          <span className="sr-only">Search discoveries</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search ideas, tags, categories" />
        </label>
      </header>

      <div className="explore-layout">
        <aside className="category-rail" aria-label="Filter by category">
          <div><SlidersHorizontal aria-hidden="true" /><span>Categories</span></div>
          {categories.map((item) => (
            <button type="button" className={category === item ? 'active' : ''} key={item} onClick={() => setCategory(item)}>
              <span>{item}</span>
              <b>{item === 'All' ? ideas.length : ideas.filter((idea) => idea.category === item).length}</b>
            </button>
          ))}
        </aside>

        <div className="explore-results">
          <div className="results-heading"><span>{visible.length} {visible.length === 1 ? 'interpretation' : 'interpretations'}</span><span>Newest first</span></div>
          {visible.length ? visible.map((idea, index) => {
            const color = colorForCategory(idea.category);
            return (
              <button
                type="button"
                className="explore-row"
                key={idea.id}
                onClick={() => onSelect(idea)}
                style={{ '--idea-color': color } as React.CSSProperties}
              >
                <span className="explore-index">{String(index + 1).padStart(2, '0')}</span>
                <span className="explore-row-copy">
                  <span><i aria-hidden="true" />{idea.category} · {idea.city ? `${idea.city}, ` : ''}{countryName(idea.countryCode)}</span>
                  <span className="sr-only">View AI interpretation for </span>
                  <strong>{idea.title}</strong>
                  <p>{idea.summary}</p>
                </span>
                <span className="explore-type">{idea.type}</span>
                <ArrowUpRight aria-hidden="true" />
              </button>
            );
          }) : <p className="explore-empty">No interpretations match this filter.</p>}
        </div>
      </div>
    </section>
  );
}
