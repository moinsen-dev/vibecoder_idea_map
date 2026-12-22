import { ArrowRight, ArrowUpRight, LoaderCircle, Search } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { extractIdeas, messageFrom, normalizeIdea, readJson } from '../api';
import { colorForType } from '../data';
import type { FindVerdict, LandscapeData, Neighbour, Relation } from '../types';
import { Landscape } from './Landscape';

interface FindViewProps {
  onOpen: (id: string) => void;
  onExplore: () => void;
}

type Question = { text: string } | { ideaId: string; title: string };
type State =
  | { kind: 'idle' }
  | { kind: 'working'; message: string }
  | { kind: 'error'; message: string }
  | { kind: 'answer'; question: Question; near: Neighbour[]; verdict: FindVerdict | null; note: string | null };

const EXAMPLES = ['Remember grocery prices from receipts', 'Run AI models on my own laptop', 'Find a babysitter at short notice'];
const TINIDEAS_URL = 'https://tinideas.app/';
const wait = (ms: number) => new Promise((resolve) => { window.setTimeout(resolve, ms); });

/** "https://example.org", "www.example.org" and "example.org/app" are links; anything with a space is a description. */
export function linkFrom(value: string): URL | null {
  const input = value.trim();
  if (/\s/.test(input) || !/^(https?:\/\/)?([a-z0-9-]+\.)+[a-z]{2,}(:\d+)?([/?#].*)?$/i.test(input)) return null;
  try { return new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`); } catch { return null; }
}

export function headlineFor(verdict: FindVerdict | null, same: number, own: boolean): string {
  if (!verdict) return own ? 'Meeting your neighbours…' : 'Reading the nearest projects…';
  if (verdict === 'open') return own ? 'You have this spot to yourself.' : 'Nothing like it on this map yet.';
  if (verdict === 'related') return own ? 'Nobody here does the same. These are close.' : 'Not exactly. These come close.';
  if (own) return same === 1 ? 'One project does the same job.' : `${same} projects do the same job.`;
  return same === 1 ? 'Yes. One project does this.' : `Yes. ${same} projects do this.`;
}

async function post(path: string, body: unknown, signal: AbortSignal): Promise<Record<string, unknown>> {
  return await fetch(path, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal,
  }).then(readJson) as Record<string, unknown>;
}

function neighboursFrom(value: unknown): Neighbour[] {
  return Array.isArray(value) ? value.flatMap((entry) => {
    const idea = normalizeIdea(entry);
    const closeness = Number((entry as { closeness?: unknown }).closeness);
    return idea ? [{ ...idea, closeness: Number.isFinite(closeness) ? closeness : 0 }] : [];
  }) : [];
}

const address = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, '').replace(/#.*$/, '').replace(/\/(?=\?|$)/, '');

/** The same page, or the only project of a site when its home page was pasted. Never a neighbour on a shared host. */
export function knownProject<T extends { sourceUrl: string }>(link: URL, ideas: T[]): T | undefined {
  const wanted = address(link.toString());
  const exact = ideas.find((idea) => address(idea.sourceUrl) === wanted);
  if (exact || /[/?]/.test(wanted)) return exact;
  const sameSite = ideas.filter((idea) => address(idea.sourceUrl).split('/')[0] === wanted);
  return sameSite.length === 1 ? sameSite[0] : undefined;
}

/** Turns a pasted project link into a project on the map: the known one, or a new one read by the local AI. */
async function projectFor(link: URL, signal: AbortSignal, progress: (message: string) => void): Promise<{ id: string; title: string }> {
  const known = knownProject(link, extractIdeas(await fetch('/api/ideas?limit=200', { signal }).then(readJson)));
  if (known) return known;
  progress('The local AI is reading your page. This takes about half a minute…');
  const { suggestion } = await post('/api/suggestions', { url: link.toString() }, signal) as { suggestion: { id: string } };
  for (let attempt = 0; attempt < 90; attempt += 1) {
    await wait(2000);
    const { suggestion: current } = await fetch(`/api/suggestions/${encodeURIComponent(suggestion.id)}`, { signal }).then(readJson) as {
      suggestion: { processing: string | null; ideas: Array<{ id: string; title: string }> };
    };
    if (current.ideas[0]) {
      // The new project needs its place on the map before it can have neighbours.
      return current.ideas[0];
    }
    if (current.processing && !['queued', 'processing'].includes(current.processing)) {
      throw new Error(current.processing === 'rejected'
        ? 'The local AI found no concrete project on this page. Try the page that says what it does.'
        : 'This page could not be read. Check the link, or describe your project in a few words.');
    }
  }
  throw new Error('Reading this page takes longer than usual. Look again in a few minutes.');
}

export function FindView({ onOpen, onExplore }: FindViewProps) {
  const [input, setInput] = useState('');
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [landscape, setLandscape] = useState<LandscapeData | null>(null);
  const running = useRef<AbortController | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const answer = useRef<HTMLHeadingElement>(null);

  const loadLandscape = useCallback(() => fetch('/api/landscape').then(readJson)
    .then((value) => setLandscape(value as LandscapeData)).catch(() => undefined), []);
  useEffect(() => { void loadLandscape(); }, [loadLandscape]);
  useEffect(() => () => running.current?.abort(), []);

  const ask = async (value: string) => {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    const { signal } = controller;
    const link = linkFrom(value);
    if (!link && value.trim().length < 8) {
      setState({ kind: 'error', message: 'Describe it in a few words, or paste a project link.' });
      return;
    }
    try {
      let question: Question = { text: value.trim() };
      setState({ kind: 'working', message: link ? 'Looking for your project…' : 'Searching the map…' });
      if (link) {
        const project = await projectFor(link, signal, (message) => { if (!signal.aborted) setState({ kind: 'working', message }); });
        question = { ideaId: project.id, title: project.title };
      }
      const body = 'text' in question ? question : { ideaId: question.ideaId };
      const near = neighboursFrom((await post('/api/find', body, signal)).neighbours);
      if (signal.aborted) return;
      setState({ kind: 'answer', question, near, verdict: null, note: null });
      if (link) void loadLandscape();
      try {
        const checked = await post('/api/find/check', body, signal) as {
          verdict: FindVerdict; judgements: Array<{ id: string; relation: Relation }>;
        };
        if (signal.aborted) return;
        const byId = new Map(checked.judgements.map((entry) => [entry.id, entry]));
        const rank: Record<Relation, number> = { same: 0, related: 1, different: 2 };
        const judged = near.map((idea) => ({ ...idea, relation: byId.get(idea.id)?.relation ?? 'different' as const }));
        judged.sort((a, b) => rank[a.relation] - rank[b.relation] || b.closeness - a.closeness);
        setState({ kind: 'answer', question, near: judged, verdict: checked.verdict, note: null });
      } catch (error) {
        if (signal.aborted) return;
        const details = error as Error & { body?: unknown };
        setState({ kind: 'answer', question, near, verdict: null, note: messageFrom(details.body, 'The local AI could not compare these. They are only the nearest on the map.') });
      }
    } catch (error) {
      if (signal.aborted) return;
      const details = error as Error & { body?: unknown };
      setState({ kind: 'error', message: messageFrom(details.body, details.message || 'The search did not work. Try again in a moment.') });
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void ask(input);
  };

  const result = state.kind === 'answer' ? state : null;
  const question = result?.question;
  useEffect(() => { if (question) answer.current?.focus({ preventScroll: true }); }, [question]);
  const own = Boolean(result && 'ideaId' in result.question);
  const same = result?.near.filter((idea) => idea.relation === 'same').length ?? 0;
  const shown = result?.near.filter((idea) => idea.relation !== 'different') ?? [];
  const others = result?.near.filter((idea) => idea.relation === 'different') ?? [];
  const gap = result?.verdict === 'open' || result?.verdict === 'related';

  const row = (idea: Neighbour) => (
    <li key={idea.id}>
      <button type="button" onClick={() => onOpen(idea.id)} style={{ '--idea-color': colorForType(idea.type) } as React.CSSProperties}>
        <span className="find-row-head">
          <strong>{idea.title}</strong>
          {idea.relation === 'same' ? <b className="same">Same job</b> : idea.relation === 'related' ? <b>Close by</b> : null}
        </span>
        <span className="find-row-note">{idea.summary}</span>
        <span className="find-row-source">{idea.sourceDomain}</span>
      </button>
    </li>
  );

  return (
    <section className={`find-view${result ? ' has-answer' : ''}`} aria-labelledby="find-title">
      <header className="find-head">
        <h1 id="find-title">Does it already exist?</h1>
        <p>Describe what you want to build or find. The map shows who already works on it, or that nobody here does yet.</p>
        <form className="find-form" onSubmit={submit}>
          <label>
            <Search aria-hidden="true" />
            <span className="sr-only">Your idea or a project link</span>
            <input ref={field} value={input} maxLength={400} autoComplete="off" enterKeyHint="search"
              onChange={(event) => setInput(event.target.value)} placeholder="An app that… or a link" />
          </label>
          <button className="discover-button" type="submit">
            {state.kind === 'working' ? <LoaderCircle className="spinner" aria-hidden="true" /> : null}
            <span>Look it up</span>
            {state.kind === 'working' ? null : <ArrowRight aria-hidden="true" />}
          </button>
        </form>
        {result ? null : (
          <div className="find-examples" aria-label="Examples">
            {EXAMPLES.map((example) => (
              <button type="button" key={example} onClick={() => { setInput(example); void ask(example); }}>{example}</button>
            ))}
          </div>
        )}
        <p className={`find-status${state.kind === 'error' ? ' error' : ''}`} role="status">
          {state.kind === 'working' || state.kind === 'error' ? state.message : ''}
        </p>
      </header>

      <div className="find-body">
        {result ? (
          <div className="find-answer">
            <h2 ref={answer} tabIndex={-1} aria-live="polite">
              {result.note ? 'The nearest projects on the map' : headlineFor(result.verdict, same, own)}
            </h2>
            {result.question && 'title' in result.question ? <p className="find-own">Your project: {result.question.title}</p> : null}
            {result.note ? <p className="find-own">{result.note}</p> : null}
            {result.verdict || result.note ? <ul>{(result.verdict ? shown : result.near).map(row)}</ul> : (
              // Not matches yet, only what is being read: titles, so nothing here looks like an answer.
              <ol className="find-reading">{result.near.map((idea) => <li key={idea.id}>{idea.title}</li>)}</ol>
            )}
            {gap || own ? (
              <aside className="find-next">
                <p>{own ? 'Looking for people to build it with?' : 'Want it to exist? Write it down and find people who join in.'}</p>
                <a href={TINIDEAS_URL} target="_blank" rel="noopener">{own ? 'Find collaborators on TinIdeas' : 'Start the idea on TinIdeas'}<ArrowUpRight aria-hidden="true" /></a>
              </aside>
            ) : result.verdict ? (
              <aside className="find-next">
                <p>Building this too? Add your link and see what sets you apart.</p>
                <button type="button" onClick={() => { setInput(''); field.current?.focus(); }}>Add my project<ArrowRight aria-hidden="true" /></button>
              </aside>
            ) : null}
            {result.verdict && others.length ? (
              <details>
                <summary>{others.length === 1 ? '1 nearby project does' : `${others.length} nearby projects do`} something else</summary>
                <ul>{others.map(row)}</ul>
              </details>
            ) : null}
          </div>
        ) : null}
        <Landscape
          data={landscape}
          near={result?.near ?? []}
          open={result?.verdict === 'open'}
          ownId={result && 'ideaId' in result.question ? result.question.ideaId : null}
          onOpen={onOpen}
        />
      </div>
      {result ? null : <button type="button" className="find-explore" onClick={onExplore}>Browse all projects<ArrowRight aria-hidden="true" /></button>}
    </section>
  );
}
