import { ArrowUpRight, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { ExploreFilter, Idea, IdeaType, StatsDetail } from '../types';
import { colorForType, ideaTypes, typeLabels } from '../data';
import { extractIdeas, readJson } from '../api';

interface ExploreViewProps {
  filter: ExploreFilter;
  stats: StatsDetail | null;
  onFilter: (filter: ExploreFilter) => void;
  onSelect: (idea: Idea) => void;
}

function countryName(code: string | null | undefined): string {
  if (!code || code === 'none') return 'Worldwide';
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase()) ?? code; }
  catch { return code; }
}

export function filterToSearch(filter: ExploreFilter): string {
  const params = new URLSearchParams();
  for (const key of ['q', 'type', 'category', 'country', 'city', 'tag'] as const) {
    const value = filter[key]?.trim();
    if (value) params.set(key, value);
  }
  return params.toString();
}

export function filterFromSearch(search: string): ExploreFilter {
  const params = new URLSearchParams(search);
  const filter: ExploreFilter = {};
  for (const key of ['q', 'category', 'country', 'city', 'tag'] as const) {
    const value = params.get(key)?.trim();
    if (value) filter[key] = value.slice(0, 100);
  }
  const type = params.get('type');
  if (type && (ideaTypes as readonly string[]).includes(type)) filter.type = type as IdeaType;
  return filter;
}

export function ExploreView({ filter, stats, onFilter, onSelect }: ExploreViewProps) {
  const [query, setQuery] = useState(filter.q ?? '');
  const [results, setResults] = useState<Idea[] | null>(null);
  const [failed, setFailed] = useState(false);
  const search = filterToSearch(filter);

  useEffect(() => { setQuery(filter.q ?? ''); }, [filter.q]);

  // Typing settles for 250 ms before it becomes part of the shared filter (and the URL).
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if ((filter.q ?? '') !== query.trim()) onFilter({ ...filter, q: query.trim() || undefined });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [filter, onFilter, query]);

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    fetch(`/api/ideas?limit=200${search ? `&${search}` : ''}`)
      .then(readJson)
      .then((value) => { if (!cancelled) setResults(extractIdeas(value)); })
      .catch(() => { if (!cancelled) { setResults([]); setFailed(true); } });
    return () => { cancelled = true; };
  }, [search]);

  const chips = useMemo(() => {
    const list: Array<{ key: keyof ExploreFilter; label: string }> = [];
    if (filter.type) list.push({ key: 'type', label: typeLabels[filter.type] });
    if (filter.category) list.push({ key: 'category', label: filter.category });
    if (filter.country) list.push({ key: 'country', label: filter.country === 'none' ? 'No location' : countryName(filter.country) });
    if (filter.city) list.push({ key: 'city', label: filter.city });
    if (filter.tag) list.push({ key: 'tag', label: `#${filter.tag}` });
    return list;
  }, [filter]);

  const remove = (key: keyof ExploreFilter) => {
    const next = { ...filter };
    delete next[key];
    if (key === 'country') delete next.city;
    onFilter(next);
  };

  const typeCount = (type: IdeaType) => stats?.byType.find((bucket) => bucket.key === type)?.count ?? 0;
  const visible = results ?? [];

  return (
    <section className="explore-view" id="explore" aria-labelledby="explore-title">
      <header className="view-heading">
        <div>
          <span>Interpretation archive</span>
          <h1 id="explore-title">Explore discoveries</h1>
          <p>Search every published idea by text, type, category, place or tag. Each list has its own link.</p>
        </div>
        <label className="explore-search">
          <Search aria-hidden="true" />
          <span className="sr-only">Search discoveries</span>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search ideas, tags, places" />
        </label>
      </header>

      <div className="explore-layout">
        <aside className="category-rail" aria-label="Filter">
          <div><SlidersHorizontal aria-hidden="true" /><span>Type</span></div>
          <button type="button" className={!filter.type ? 'active' : ''} onClick={() => remove('type')}>
            <span>All types</span><b>{stats?.totalIdeas ?? ''}</b>
          </button>
          {ideaTypes.map((type) => (
            <button type="button" key={type} className={filter.type === type ? 'active' : ''}
              style={{ '--idea-color': colorForType(type) } as React.CSSProperties}
              onClick={() => onFilter({ ...filter, type })}>
              <span><i className="type-dot" aria-hidden="true" />{typeLabels[type]}</span><b>{typeCount(type)}</b>
            </button>
          ))}
          {stats?.byCategory.length ? (
            <>
              <div><SlidersHorizontal aria-hidden="true" /><span>Categories</span></div>
              {stats.byCategory.slice(0, 12).map((bucket) => (
                <button type="button" key={bucket.key} className={filter.category === bucket.key ? 'active' : ''}
                  onClick={() => onFilter(filter.category === bucket.key ? { ...filter, category: undefined } : { ...filter, category: bucket.key })}>
                  <span>{bucket.key}</span><b>{bucket.count}</b>
                </button>
              ))}
            </>
          ) : null}
        </aside>

        <div className="explore-results">
          {chips.length ? (
            <div className="filter-chips" aria-label="Active filters">
              {chips.map((chip) => (
                <button type="button" key={chip.key} onClick={() => remove(chip.key)} aria-label={`Remove filter ${chip.label}`}>
                  {chip.label}<X aria-hidden="true" />
                </button>
              ))}
              <button type="button" className="clear-filters" onClick={() => onFilter({})}>Clear all</button>
            </div>
          ) : null}
          <div className="results-heading">
            <span>{results === null ? 'Loading…' : `${visible.length} ${visible.length === 1 ? 'idea' : 'ideas'}`}</span>
            <span>Newest first</span>
          </div>
          {visible.length ? visible.map((idea, index) => (
            <button
              type="button"
              className="explore-row"
              key={idea.id}
              onClick={() => onSelect(idea)}
              style={{ '--idea-color': colorForType(idea.type) } as React.CSSProperties}
            >
              <span className="explore-index">{String(index + 1).padStart(2, '0')}</span>
              <span className="explore-row-copy">
                <span><i aria-hidden="true" />{idea.category} · {idea.city ? `${idea.city}, ` : ''}{countryName(idea.countryCode)}</span>
                <span className="sr-only">View idea </span>
                <strong><span className="sr-only">View AI interpretation for </span>{idea.title}</strong>
                <p>{idea.summary}</p>
              </span>
              <span className="explore-type">{idea.type}</span>
              <ArrowUpRight aria-hidden="true" />
            </button>
          )) : results !== null ? (
            <p className="explore-empty">{failed ? 'The ideas could not be loaded. Try again in a moment.' : 'No ideas match this filter yet.'}</p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
