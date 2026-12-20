import { Bot, ChevronRight, GripHorizontal, ShieldCheck } from 'lucide-react';
import type { Idea } from '../types';
import { colorForType } from '../data';

interface IdeaFeedProps {
  ideas: Idea[];
  latestId: string | null;
  onSelect: (idea: Idea) => void;
}

function relativeTime(value: string): string {
  const age = Math.max(0, Date.now() - new Date(value).getTime());
  if (age < 60_000) return 'Just now';
  const minutes = Math.floor(age / 60_000);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function countryName(code: string | null): string {
  if (!code) return 'Worldwide';
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase()) ?? code; }
  catch { return code; }
}

export function IdeaFeed({ ideas, latestId, onSelect }: IdeaFeedProps) {
  return (
    <aside className="feed" id="explore" aria-labelledby="feed-heading">
      <GripHorizontal className="feed-handle" aria-hidden="true" />
      <div className="feed-heading">
        <i aria-hidden="true" />
        <h2 id="feed-heading">Just discovered</h2>
      </div>
      <ol aria-live="polite" aria-relevant="additions">
        {ideas.length === 0 ? (
          <li className="feed-empty">
            <strong>The map is ready.</strong>
            <span>The first accepted idea will appear here.</span>
          </li>
        ) : null}
        {ideas.slice(0, 12).map((idea) => {
          const color = colorForType(idea.type);
          return (
            <li className={idea.id === latestId ? 'is-latest' : ''} key={idea.id} style={{ '--idea-color': color } as React.CSSProperties}>
              <button className="idea-row" type="button" onClick={() => onSelect(idea)}>
                <span className="idea-dot" aria-hidden="true" />
                <span className="idea-copy">
                  <time dateTime={idea.publishedAt}>{relativeTime(idea.publishedAt)}</time>
                  <span className="sr-only">View AI interpretation for </span>
                  <strong>{idea.title}</strong>
                  <span className="idea-meta">
                    <em>{idea.type} · {idea.category}</em>
                    <i aria-hidden="true">•</i>
                    <span>{idea.city ? `${idea.city}, ${countryName(idea.countryCode)}` : countryName(idea.countryCode)}</span>
                  </span>
                  <span className="idea-trust">
                    <span><ShieldCheck aria-hidden="true" />{idea.trust.submission === 'verified_member_submitter' ? 'Verified member' : 'Legacy submission'}</span>
                    <span><Bot aria-hidden="true" />{idea.trust.interpretation === 'submitter_edited' ? 'Edited by submitter' : 'AI interpretation'}</span>
                  </span>
                </span>
                <span className="mini-pulse" aria-hidden="true"><i /></span>
                <ChevronRight aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
