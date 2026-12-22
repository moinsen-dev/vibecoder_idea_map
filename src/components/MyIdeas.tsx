import { Archive, ArchiveRestore, ExternalLink, Eye, HandHeart, LoaderCircle, Pencil, RefreshCw, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { messageFrom, normalizeIdea, readJson } from '../api';
import { colorForType } from '../data';
import type { AccountSession, Idea, MemberIdea, MemberSubmission, SourceRelation } from '../types';
import { ConnectionsPanel, NeedsEditor, readMatching, type MatchingState } from './Connections';

interface MyIdeasProps {
  session: AccountSession;
  onOpenIdea: (idea: Idea) => void;
  onChanged: () => void;
  onSubmitNew: () => void;
  openRequests: number;
  onOpenRequests: (count: number) => void;
}

const statusText: Record<string, { label: string; tone: 'ok' | 'wait' | 'no' | 'retry' }> = {
  queued: { label: 'Waiting to be read', tone: 'wait' },
  processing: { label: 'Being read now', tone: 'wait' },
  published: { label: 'Published', tone: 'ok' },
  rejected: { label: 'Not published', tone: 'no' },
  insufficient_content: { label: 'Not enough to read', tone: 'no' },
  unreadable: { label: 'Could not be read', tone: 'no' },
  ai_unavailable: { label: 'Technical failure', tone: 'retry' },
  failed: { label: 'Technical failure', tone: 'retry' },
};

const reasonText: Record<string, string> = {
  concrete_idea: 'A concrete idea was found.',
  no_concrete_idea: 'The page does not describe a concrete app, tool or automation.',
  insufficient_content: 'The page has too little readable text.',
  spam: 'The page looked like advertising or spam.',
  unsupported_claims: 'The page makes claims the text does not support.',
  ai_unavailable: 'The local AI was busy or timed out. Submit the same link again to retry.',
  ai_timeout: 'The local AI timed out. Submit the same link again to retry.',
  internal_error: 'Something went wrong on our side. Submit the same link again to retry.',
  fetch_timeout: 'The page took too long to answer.',
  url_policy_blocked: 'This address cannot be read for safety reasons.',
  unreadable_source: 'The page could not be opened without a login or bot check.',
};

const refreshText: Record<string, string> = {
  queued: 'New reading queued…',
  processing: 'Reading the source again…',
  updated: 'Updated from a new reading of the source.',
  unchanged: 'The new reading found nothing to publish; your idea stays as it was.',
  failed: 'The new reading failed; your idea stays as it was.',
};

function toMemberIdea(value: unknown): MemberIdea | null {
  const base = normalizeIdea(value);
  if (!base || !value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  return {
    ...base,
    visibility: raw.visibility === 'archived' ? 'archived' : 'published',
    archivedBy: raw.archivedBy === 'submitter' || raw.archivedBy === 'operator' ? raw.archivedBy : null,
    revision: typeof raw.revision === 'number' ? raw.revision : 1,
    canManage: raw.canManage === true,
    isMaker: raw.isMaker === true,
  };
}

function readSubmissions(value: unknown): { submissions: MemberSubmission[]; managed: MemberIdea[] } {
  const body = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const submissions = (Array.isArray(body.submissions) ? body.submissions : []).flatMap((entry): MemberSubmission[] => {
    if (!entry || typeof entry !== 'object') return [];
    const raw = entry as Record<string, unknown>;
    if (typeof raw.id !== 'string' || typeof raw.url !== 'string') return [];
    return [{
      id: raw.id,
      url: raw.url,
      sourceDomain: typeof raw.sourceDomain === 'string' ? raw.sourceDomain : '',
      status: typeof raw.status === 'string' ? raw.status : 'failed',
      reason: typeof raw.reason === 'string' ? raw.reason : null,
      relation: raw.relation === 'own' || raw.relation === 'found' ? raw.relation : null,
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
      ideas: (Array.isArray(raw.ideas) ? raw.ideas : []).flatMap((idea) => toMemberIdea(idea) ?? []),
      refresh: raw.refresh && typeof raw.refresh === 'object' ? raw.refresh as MemberSubmission['refresh'] : null,
    }];
  });
  const managed = (Array.isArray(body.managedIdeas) ? body.managedIdeas : []).flatMap((idea) => toMemberIdea(idea) ?? []);
  return { submissions, managed };
}

function dateLabel(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function MyIdeas({ session, onOpenIdea, onChanged, onSubmitNew, openRequests, onOpenRequests }: MyIdeasProps) {
  const [data, setData] = useState<{ submissions: MemberSubmission[]; managed: MemberIdea[] } | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ id: string; message: string; kind: 'ok' | 'error' } | null>(null);
  const [connectionsVersion, setConnectionsVersion] = useState(0);
  const [matching, setMatching] = useState<MatchingState | null>(null);

  const loadMatching = useCallback(async () => {
    try {
      setMatching(readMatching(await fetch('/api/account/matching', { credentials: 'same-origin' }).then(readJson)));
    } catch {
      setMatching({ enabled: true, ideas: [], matches: [], contactEmail: { available: false, enabled: true } });
    }
  }, []);
  useEffect(() => { void loadMatching(); }, [loadMatching]);

  const load = useCallback(async () => {
    try {
      const value = await fetch('/api/account/submissions', { credentials: 'same-origin' }).then(readJson);
      setData(readSubmissions(value));
      setError('');
    } catch (failure) {
      const details = failure as Error & { body?: unknown };
      setError(messageFrom(details.body, 'Your submissions could not be loaded.'));
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  // While a link or a new reading is still being processed, look again every three seconds.
  const pending = data?.submissions.some((submission) => ['queued', 'processing'].includes(submission.status)
    || ['queued', 'processing'].includes(submission.refresh?.status ?? '')) ?? false;
  useEffect(() => {
    if (!pending) return;
    const timer = window.setInterval(() => {
      void load().then(onChanged);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [load, onChanged, pending]);

  const mutate = async (idea: MemberIdea, path: string, init: { method: string; body?: unknown }, success: string) => {
    setBusy(idea.id);
    setNotice(null);
    try {
      await fetch(`/api/account/ideas/${encodeURIComponent(idea.id)}${path}`, {
        method: init.method,
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-idea-map-csrf': session.csrfToken },
        body: JSON.stringify(init.body ?? {}),
      }).then(readJson);
      setNotice({ id: idea.id, message: success, kind: 'ok' });
      setEditing(null);
      await load();
      onChanged();
    } catch (failure) {
      const details = failure as Error & { body?: unknown };
      setNotice({ id: idea.id, message: messageFrom(details.body, details.message || 'That did not work.'), kind: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const declare = async (submission: MemberSubmission, relation: SourceRelation) => {
    setBusy(submission.id);
    setNotice(null);
    try {
      await fetch(`/api/account/submissions/${encodeURIComponent(submission.id)}/relation`, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-idea-map-csrf': session.csrfToken },
        body: JSON.stringify({ relation }),
      }).then(readJson);
      await Promise.all([load(), loadMatching()]);
      setConnectionsVersion((current) => current + 1);
      onChanged();
    } catch (failure) {
      const details = failure as Error & { body?: unknown };
      setNotice({ id: submission.id, message: messageFrom(details.body, 'That could not be saved.'), kind: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const renderIdea = (idea: MemberIdea) => {
    const archived = idea.visibility === 'archived';
    return (
      <li key={idea.id} className={`my-idea${archived ? ' archived' : ''}`} style={{ '--idea-color': colorForType(idea.type) } as React.CSSProperties}>
        <div className="my-idea-head">
          <i aria-hidden="true" />
          <div>
            <strong>{idea.title}</strong>
            <span>
              {idea.type} · {idea.category} · {idea.city ? `${idea.city}, ` : ''}{idea.countryCode ?? 'no location'} · revision {idea.revision}
              {idea.trust.interpretation === 'submitter_edited' ? ' · edited by you' : ''}
              {archived ? (idea.archivedBy === 'submitter' ? ' · withdrawn by you' : ' · removed by the operator') : ''}
            </span>
          </div>
        </div>
        <p>{idea.summary}</p>
        {editing === idea.id ? (
          <EditForm idea={idea} busy={busy === idea.id} onCancel={() => setEditing(null)}
            onSave={(body) => void mutate(idea, '', { method: 'PATCH', body }, 'Saved as a new revision.')} />
        ) : (
          <div className="my-idea-actions">
            {!archived ? <button type="button" onClick={() => onOpenIdea(idea)}><Eye aria-hidden="true" />View</button> : null}
            {idea.canManage && !archived ? (
              <>
                <button type="button" onClick={() => { setEditing(idea.id); setNotice(null); }}><Pencil aria-hidden="true" />Edit</button>
                <button type="button" disabled={busy === idea.id} onClick={() => {
                  if (idea.trust.interpretation === 'submitter_edited'
                    && !window.confirm('Reading the source again replaces your own edits with a fresh AI interpretation. Continue?')) return;
                  void mutate(idea, '/refresh', { method: 'POST' }, 'New reading queued. This takes up to a minute.');
                }}>
                  <RefreshCw aria-hidden="true" />Read source again
                </button>
                <button type="button" className="danger" disabled={busy === idea.id} onClick={() => {
                  if (window.confirm(`Withdraw “${idea.title}” from the public map? You can restore it later.`)) {
                    void mutate(idea, '/withdraw', { method: 'POST' }, 'Withdrawn from the public map.');
                  }
                }}><Archive aria-hidden="true" />Withdraw</button>
              </>
            ) : null}
            {idea.canManage && archived && idea.archivedBy === 'submitter' ? (
              <button type="button" disabled={busy === idea.id} onClick={() => void mutate(idea, '/restore', { method: 'POST' }, 'Back on the map.')}>
                <ArchiveRestore aria-hidden="true" />Restore
              </button>
            ) : null}
            {!idea.canManage ? <em>A verified creator manages this idea now.</em> : null}
          </div>
        )}
        {idea.isMaker && !archived && editing !== idea.id ? (
          <NeedsEditor session={session} ideaId={idea.id} needs={idea.needs}
            matching={matching?.ideas.find((entry) => entry.id === idea.id)?.matching ?? true}
            onSaved={() => { void load(); void loadMatching(); onChanged(); }} />
        ) : null}
        {notice?.id === idea.id ? <p className={`my-idea-notice ${notice.kind}`} role="status">{notice.message}</p> : null}
      </li>
    );
  };

  return (
    <section className="my-ideas" aria-labelledby="my-ideas-title">
      <header className="view-heading">
        <div>
          <span>Private to you</span>
          <h1 id="my-ideas-title">My ideas</h1>
          <p>Everything you submitted and what happened to it, who works on similar things, and who asked to connect. Nobody else sees this page.</p>
        </div>
        <button type="button" className="my-ideas-new" onClick={onSubmitNew}>Submit a link</button>
      </header>
      {openRequests ? (
        <button type="button" className="open-requests" onClick={() => {
          const heading = document.getElementById('connections-title');
          heading?.scrollIntoView({ block: 'start' });
          heading?.focus({ preventScroll: true });
        }}>
          <HandHeart aria-hidden="true" />
          {openRequests === 1 ? 'One person wants to connect with you.' : `${openRequests} people want to connect with you.`} <b>Answer</b>
        </button>
      ) : null}
      {error ? <p className="my-ideas-error" role="alert">{error}</p> : null}
      {!data && !error ? <p className="my-ideas-empty"><LoaderCircle className="spinner" aria-hidden="true" />Loading…</p> : null}
      {data && !data.submissions.length && !data.managed.length ? (
        <div className="my-ideas-empty">
          <strong>Nothing submitted yet.</strong>
          <p>Paste a public link to something you or someone else built with AI. The local AI reads it and puts it on the map.</p>
          <button type="button" onClick={onSubmitNew}>Submit your first link</button>
        </div>
      ) : null}
      {data?.submissions.length ? (
        <ol className="my-submissions">
          {data.submissions.map((submission) => {
            const status = statusText[submission.status] ?? { label: submission.status, tone: 'no' as const };
            const reason = submission.reason ? reasonText[submission.reason] ?? null : null;
            return (
              <li key={submission.id} className="my-submission">
                <header>
                  <a href={submission.url} target="_blank" rel="noreferrer">{submission.sourceDomain}<ExternalLink aria-hidden="true" /></a>
                  <span className={`status-badge ${status.tone}`}>
                    {['queued', 'processing'].includes(submission.status) ? <LoaderCircle className="spinner" aria-hidden="true" /> : null}
                    {status.label}
                  </span>
                  <time dateTime={submission.createdAt}>{dateLabel(submission.createdAt)}</time>
                </header>
                {submission.status !== 'published' && reason ? <p className="submission-reason">{reason}</p> : null}
                {submission.refresh ? <p className={`refresh-state ${submission.refresh.status}`}>{refreshText[submission.refresh.status]}</p> : null}
                {['queued', 'processing', 'published'].includes(submission.status) ? (
                  <RelationQuestion submission={submission} busy={busy === submission.id} onDeclare={(relation) => void declare(submission, relation)} />
                ) : null}
                {notice?.id === submission.id ? <p className={`my-idea-notice ${notice.kind}`} role="status">{notice.message}</p> : null}
                {submission.ideas.length ? <ul className="my-idea-list">{submission.ideas.map(renderIdea)}</ul> : null}
              </li>
            );
          })}
        </ol>
      ) : null}
      {data?.managed.length ? (
        <section className="my-managed" aria-labelledby="managed-title">
          <h2 id="managed-title">Ideas you manage as verified creator</h2>
          <ul className="my-idea-list">{data.managed.map(renderIdea)}</ul>
        </section>
      ) : null}
      {data ? <ConnectionsPanel key={connectionsVersion} session={session} matching={matching} onOpenRequests={onOpenRequests} onOpenIdea={onOpenIdea} onChanged={() => void loadMatching()} /> : null}
    </section>
  );
}

/** Only the maker can be asked for contact, and submitting a link does not make someone its maker: so ask once. */
function RelationQuestion({ submission, busy, onDeclare }: {
  submission: MemberSubmission;
  busy: boolean;
  onDeclare: (relation: SourceRelation) => void;
}) {
  const { relation } = submission;
  if (relation) {
    const next = relation === 'own' ? 'found' : 'own';
    return (
      <p className="relation-state">
        {relation === 'own' ? 'Your own project. People can ask to connect.' : 'Something you found. Nobody is asked to contact you about it.'}
        <button type="button" className="inline-link" disabled={busy} onClick={() => {
          if (next === 'found' && !window.confirm('Mark this as something you found? Declared needs and open contact requests for it are removed.')) return;
          onDeclare(next);
        }}>{next === 'own' ? 'It is my own project' : 'I only found it'}</button>
      </p>
    );
  }
  return (
    <div className="relation-question" role="group" aria-label={`Is ${submission.sourceDomain} yours?`}>
      <p><b>Is this yours?</b> People can ask to connect only when you say so.</p>
      <div>
        <button type="button" disabled={busy} onClick={() => onDeclare('own')}>My own project</button>
        <button type="button" disabled={busy} onClick={() => onDeclare('found')}>Something I found</button>
      </div>
    </div>
  );
}

function EditForm({ idea, busy, onCancel, onSave }: {
  idea: MemberIdea;
  busy: boolean;
  onCancel: () => void;
  onSave: (body: { title: string; summary: string; tags: string[]; country: string | null; city: string | null }) => void;
}) {
  const [title, setTitle] = useState(idea.title);
  const [summary, setSummary] = useState(idea.summary);
  const [tags, setTags] = useState(idea.tags.join(', '));
  const [country, setCountry] = useState(idea.countryCode ?? '');
  const [city, setCity] = useState(idea.city ?? '');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const code = country.trim().toUpperCase();
    onSave({
      title: title.trim(),
      summary: summary.trim(),
      tags: tags.split(',').map((tag) => tag.trim()).filter(Boolean).slice(0, 6),
      country: code || null,
      city: code && city.trim() ? city.trim() : null,
    });
  };
  return (
    <form className="my-idea-edit" onSubmit={submit}>
      <label><span>Title</span><input value={title} minLength={3} maxLength={90} required onChange={(event) => setTitle(event.target.value)} /></label>
      <label><span>Summary</span><textarea value={summary} minLength={12} maxLength={280} required rows={3} onChange={(event) => setSummary(event.target.value)} /></label>
      <label><span>Tags (comma separated, up to 6)</span><input value={tags} onChange={(event) => setTags(event.target.value)} /></label>
      <div className="my-idea-edit-place">
        <label><span>Country code</span><input value={country} maxLength={2} placeholder="DE" pattern="[A-Za-z]{2}" onChange={(event) => setCountry(event.target.value)} /></label>
        <label><span>City</span><input value={city} maxLength={80} placeholder="Hamburg" disabled={!country.trim()} onChange={(event) => setCity(event.target.value)} /></label>
      </div>
      <p className="my-idea-edit-hint">Only city level is shown on the map. Leave the country empty if the source names no place.</p>
      <div className="my-idea-actions">
        <button type="submit" disabled={busy}>{busy ? <LoaderCircle className="spinner" aria-hidden="true" /> : null}Save</button>
        <button type="button" onClick={onCancel}><X aria-hidden="true" />Cancel</button>
      </div>
    </form>
  );
}
