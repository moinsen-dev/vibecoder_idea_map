import { Ban, Check, Flag, HandHeart, KeyRound, LoaderCircle, Mail, Sparkles, Undo2, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { messageFrom, normalizeIdea, readJson } from '../api';
import { colorForType } from '../data';
import { INTENT_LABELS, NEED_KINDS, NEED_LABELS, isLooking, type ConnectionIntent, type NeedKind } from '../needs';
import type { AccountSession, Idea } from '../types';
import { ContactForm } from './ContactForm';

export type MatchingState = {
  enabled: boolean;
  /** Mail notice about new requests: whether this server sends any, and whether this member wants them. */
  contactEmail: { available: boolean; enabled: boolean };
  ideas: Array<{ id: string; matching: boolean; needs: NeedKind[] }>;
  matches: Array<{ forIdea: { id: string; title: string }; idea: Idea; reasons: string[]; suggestedIntent: ConnectionIntent }>;
};

type Connection = {
  id: string;
  direction: 'incoming' | 'outgoing';
  status: 'pending' | 'accepted' | 'declined' | 'blocked' | 'expired' | 'withdrawn' | 'revoked';
  intent: ConnectionIntent;
  message: string | null;
  recipientIdea: { id: string; title: string } | null;
  requesterIdea: { id: string; title: string } | null;
  createdAt: string;
  contact: { email: string } | null;
};

type Token = { id: string; label: string; createdAt: string; lastUsedAt: string | null; expiresAt: string };

export function readMatching(value: unknown): MatchingState {
  const body = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const matches = (Array.isArray(body.matches) ? body.matches : []).flatMap((entry) => {
    const raw = entry as Record<string, unknown>;
    const idea = normalizeIdea(raw?.idea);
    const forIdea = raw?.forIdea as { id: string; title: string } | undefined;
    if (!idea || !forIdea) return [];
    return [{
      forIdea,
      idea,
      reasons: Array.isArray(raw.reasons) ? raw.reasons.filter((reason): reason is string => typeof reason === 'string') : [],
      suggestedIntent: (typeof raw.suggestedIntent === 'string' ? raw.suggestedIntent : 'general') as ConnectionIntent,
    }];
  });
  const contactEmail = body.contactEmail as { available?: unknown; enabled?: unknown } | undefined;
  return {
    enabled: body.enabled !== false,
    contactEmail: { available: contactEmail?.available === true, enabled: contactEmail?.enabled !== false },
    ideas: Array.isArray(body.ideas) ? body.ideas as MatchingState['ideas'] : [],
    matches,
  };
}

const send = (session: AccountSession, url: string, method: string, body: unknown = {}) => fetch(url, {
  method,
  credentials: 'same-origin',
  headers: { 'content-type': 'application/json', 'x-idea-map-csrf': session.csrfToken },
  body: JSON.stringify(body),
}).then(readJson);

function dateLabel(value: string | null): string {
  if (!value) return 'never';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Chips for what this idea looks for and offers, plus the switch that keeps it out of suggestions. */
export function NeedsEditor({ session, ideaId, needs, matching, onSaved }: {
  session: AccountSession;
  ideaId: string;
  needs: NeedKind[];
  matching: boolean;
  onSaved: () => void;
}) {
  const [selected, setSelected] = useState<NeedKind[]>(needs);
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<{ kind: 'idle' | 'saving' | 'error'; message: string }>({ kind: 'idle', message: '' });
  useEffect(() => { setSelected(needs); }, [needs]);

  const save = async (nextNeeds: NeedKind[], nextMatching: boolean) => {
    setState({ kind: 'saving', message: '' });
    try {
      await send(session, `/api/account/ideas/${encodeURIComponent(ideaId)}/needs`, 'PUT', { needs: nextNeeds });
      if (nextMatching !== matching) {
        await send(session, `/api/account/ideas/${encodeURIComponent(ideaId)}/matching`, 'PUT', { enabled: nextMatching });
      }
      setState({ kind: 'idle', message: '' });
      setOpen(false);
      onSaved();
    } catch (failure) {
      const details = failure as Error & { body?: unknown };
      setState({ kind: 'error', message: messageFrom(details.body, 'Could not save.') });
    }
  };

  const toggle = (kind: NeedKind) => setSelected((current) => current.includes(kind)
    ? current.filter((value) => value !== kind)
    : [...current, kind]);

  return (
    <div className="needs-editor">
      <div className="needs-summary">
        {needs.length ? needs.map((kind) => (
          <span key={kind} className={`need-chip ${isLooking(kind) ? 'looking' : 'offering'}`}>
            {isLooking(kind) ? 'Looking for: ' : 'Offers: '}{NEED_LABELS[kind]}
          </span>
        )) : <em>No needs or offers declared.</em>}
        {!matching ? <em className="matching-off">Not suggested to others</em> : null}
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}>
          <HandHeart aria-hidden="true" />{open ? 'Close' : 'Looking for / offering'}
        </button>
      </div>
      {open ? (
        <fieldset className="needs-choices">
          <legend>What this idea looks for and offers. Shown publicly for 90 days, then it expires.</legend>
          <div>
            <b>Looking for</b>
            {NEED_KINDS.filter(isLooking).map((kind) => (
              <label key={kind}><input type="checkbox" checked={selected.includes(kind)} onChange={() => toggle(kind)} />{NEED_LABELS[kind]}</label>
            ))}
          </div>
          <div>
            <b>Offers</b>
            {NEED_KINDS.filter((kind) => !isLooking(kind)).map((kind) => (
              <label key={kind}><input type="checkbox" checked={selected.includes(kind)} onChange={() => toggle(kind)} />{NEED_LABELS[kind]}</label>
            ))}
          </div>
          <div className="needs-actions">
            <button type="button" disabled={state.kind === 'saving'} onClick={() => void save(selected, matching)}>Save</button>
            <button type="button" disabled={state.kind === 'saving'} onClick={() => void save(selected, !matching)}>
              {matching ? 'Save and stop suggesting this idea' : 'Save and suggest this idea again'}
            </button>
          </div>
          {state.kind === 'error' ? <p className="contact-error" role="alert">{state.message}</p> : null}
        </fieldset>
      ) : null}
    </div>
  );
}

/** Suggestions with their reasons, the person-to-person requests, and the programs allowed to act for this member. */
export function ConnectionsPanel({ session, matching, onOpenIdea, onChanged, onOpenRequests }: {
  session: AccountSession;
  matching: MatchingState | null;
  onOpenIdea: (idea: Idea) => void;
  onChanged: () => void;
  onOpenRequests: (count: number) => void;
}) {
  const [connections, setConnections] = useState<Connection[] | null>(null);
  const [tokens, setTokens] = useState<Token[] | null>(null);
  const [contactFor, setContactFor] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; message: string } | null>(null);

  const load = useCallback(async () => {
    const [connectionBody, tokenBody] = await Promise.all([
      fetch('/api/account/connections', { credentials: 'same-origin' }).then(readJson).catch(() => null),
      fetch('/api/account/tokens', { credentials: 'same-origin' }).then(readJson).catch(() => ({ tokens: [] })),
    ]);
    const list = (connectionBody as { connections?: Connection[] } | null)?.connections;
    setConnections(list ?? []);
    if (list) onOpenRequests(list.filter((entry) => entry.direction === 'incoming' && entry.status === 'pending').length);
    setTokens(((tokenBody as { tokens?: Token[] }).tokens) ?? []);
  }, [onOpenRequests]);
  useEffect(() => { void load(); }, [load]);

  const act = async (url: string, method: string, body: unknown, success: string) => {
    setNotice(null);
    try {
      await send(session, url, method, body);
      setNotice({ kind: 'ok', message: success });
      await load();
      onChanged();
    } catch (failure) {
      const details = failure as Error & { body?: unknown };
      setNotice({ kind: 'error', message: messageFrom(details.body, 'That did not work.') });
    }
  };
  const respond = (connection: Connection, action: string, success: string) =>
    act(`/api/account/connections/${encodeURIComponent(connection.id)}/${action}`, 'POST', {}, success);

  const incoming = connections?.filter((entry) => entry.direction === 'incoming') ?? [];
  const outgoing = connections?.filter((entry) => entry.direction === 'outgoing') ?? [];
  const statusLabel: Record<Connection['status'], string> = {
    pending: 'Waiting for an answer', accepted: 'Connected', declined: 'Declined', blocked: 'Not available',
    expired: 'Expired', withdrawn: 'Withdrawn', revoked: 'Ended',
  };

  const renderConnection = (entry: Connection) => {
    const theirIdea = entry.direction === 'incoming' ? entry.requesterIdea : entry.recipientIdea;
    const myIdea = entry.direction === 'incoming' ? entry.recipientIdea : entry.requesterIdea;
    return (
      <li key={entry.id} className={`connection ${entry.status}`}>
        <header>
          <strong>{INTENT_LABELS[entry.intent]}</strong>
          <span className={`status-badge ${entry.status === 'accepted' ? 'ok' : entry.status === 'pending' ? 'wait' : 'no'}`}>{statusLabel[entry.status]}</span>
        </header>
        <p className="connection-ideas">
          {entry.direction === 'incoming' && !theirIdea ? 'From a member who named no idea' : (
            <>{entry.direction === 'incoming' ? 'From the maker of ' : 'To the maker of '}<b>{theirIdea?.title ?? 'a removed idea'}</b></>
          )}
          {myIdea ? <> · about <b>{myIdea.title}</b></> : null}
        </p>
        {entry.message ? <blockquote>{entry.message}</blockquote> : null}
        {entry.contact ? (
          <p className="connection-contact"><Mail aria-hidden="true" /><a href={`mailto:${entry.contact.email}`}>{entry.contact.email}</a></p>
        ) : null}
        <div className="my-idea-actions">
          {entry.direction === 'incoming' && entry.status === 'pending' ? (
            <>
              <button type="button" onClick={() => void respond(entry, 'accept', 'Connected. You both see each other’s email now.')}><Check aria-hidden="true" />Accept and share emails</button>
              <button type="button" onClick={() => void respond(entry, 'decline', 'Declined. They will not be suggested again.')}><X aria-hidden="true" />Decline</button>
            </>
          ) : null}
          {entry.direction === 'incoming' && ['pending', 'accepted'].includes(entry.status) ? (
            <>
              <button type="button" className="danger" onClick={() => {
                if (window.confirm('Block this person? They cannot contact you again through Idea Map.')) void respond(entry, 'block', 'Blocked.');
              }}><Ban aria-hidden="true" />Block</button>
              <button type="button" className="danger" onClick={() => {
                if (window.confirm('Report this request to the operator and block the sender?')) void respond(entry, 'report', 'Reported and blocked.');
              }}><Flag aria-hidden="true" />Report</button>
            </>
          ) : null}
          {entry.direction === 'outgoing' && entry.status === 'pending' ? (
            <button type="button" onClick={() => void respond(entry, 'withdraw', 'Request withdrawn.')}><Undo2 aria-hidden="true" />Withdraw</button>
          ) : null}
          {entry.status === 'accepted' ? (
            <button type="button" onClick={() => {
              if (window.confirm('End this connection? Neither of you will see the other’s email here any more.')) void respond(entry, 'revoke', 'Connection ended.');
            }}><Undo2 aria-hidden="true" />End connection</button>
          ) : null}
        </div>
      </li>
    );
  };

  return (
    <>
      <section className="my-matches" aria-labelledby="matches-title">
        <header>
          <h2 id="matches-title"><Sparkles aria-hidden="true" />People working on similar things</h2>
          {matching ? (
            <button type="button" className="matching-switch" onClick={() => void act('/api/account/matching', 'PUT', { enabled: !matching.enabled },
              matching.enabled ? 'You no longer get or appear in suggestions.' : 'Suggestions are on again.')}>
              {matching.enabled ? 'Turn suggestions off' : 'Turn suggestions on'}
            </button>
          ) : null}
        </header>
        <p className="section-hint">Suggested from the public text of your ideas (compared by the local AI) and from what you look for and offer. Nobody is contacted unless you ask.</p>
        {!matching ? <p className="my-ideas-empty"><LoaderCircle className="spinner" aria-hidden="true" />Loading…</p> : null}
        {matching && !matching.enabled ? <p className="my-ideas-empty">Suggestions are off. Your ideas are not suggested to others either.</p> : null}
        {matching?.enabled && !matching.matches.length ? (
          <p className="my-ideas-empty">Nobody fits yet. Say what your ideas look for and offer: suggestions appear as soon as someone with a similar idea or a matching offer joins.</p>
        ) : null}
        {matching?.enabled && matching.matches.length ? (
          <ul className="match-list">
            {matching.matches.map((match) => (
              <li key={match.idea.id} style={{ '--idea-color': colorForType(match.idea.type) } as React.CSSProperties}>
                <button type="button" className="match-idea" onClick={() => onOpenIdea(match.idea)}>
                  <strong>{match.idea.title}</strong>
                  <span>{match.idea.summary}</span>
                </button>
                <p className="match-reasons">For <b>{match.forIdea.title}</b>: {match.reasons.join(' · ')}</p>
                {contactFor === match.idea.id ? (
                  <ContactForm session={session} ideaId={match.idea.id} ideaTitle={match.idea.title} intent={match.suggestedIntent}
                    fromIdeaId={match.forIdea.id} onClose={() => setContactFor(null)} onSent={() => { void load(); }} />
                ) : (
                  <button type="button" className="contact-open" onClick={() => setContactFor(match.idea.id)}><HandHeart aria-hidden="true" />Ask to connect</button>
                )}
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="my-connections" aria-labelledby="connections-title">
        <h2 id="connections-title" tabIndex={-1}><HandHeart aria-hidden="true" />Contact requests</h2>
        {matching?.contactEmail.available ? (
          <label className="contact-email">
            <input type="checkbox" checked={matching.contactEmail.enabled} onChange={(event) => void act('/api/account/contact-email', 'PUT',
              { enabled: event.target.checked }, event.target.checked ? 'You get an email for new requests.' : 'No more emails about requests.')} />
            Email me when someone asks to connect
          </label>
        ) : null}
        {notice ? <p className={`my-idea-notice ${notice.kind}`} role="status">{notice.message}</p> : null}
        {connections && !connections.length ? <p className="my-ideas-empty">No requests yet.</p> : null}
        {incoming.length ? (<><h3>To you</h3><ul className="connection-list">{incoming.map(renderConnection)}</ul></>) : null}
        {outgoing.length ? (<><h3>From you</h3><ul className="connection-list">{outgoing.map(renderConnection)}</ul></>) : null}
      </section>

      <section className="my-tokens" aria-labelledby="tokens-title">
        <h2 id="tokens-title"><KeyRound aria-hidden="true" />Connected programs</h2>
        <p className="section-hint">Programs such as an AI assistant with the Idea Map MCP server can manage your ideas after you approved them here. They cannot contact other people.</p>
        {tokens && !tokens.length ? <p className="my-ideas-empty">No programs connected.</p> : null}
        {tokens?.length ? (
          <ul className="token-list">
            {tokens.map((token) => (
              <li key={token.id}>
                <div>
                  <strong>{token.label}</strong>
                  <span>Connected {dateLabel(token.createdAt)} · last used {dateLabel(token.lastUsedAt)} · expires {dateLabel(token.expiresAt)}</span>
                </div>
                <button type="button" className="danger" onClick={() => void act(`/api/account/tokens/${encodeURIComponent(token.id)}`, 'DELETE', {}, `${token.label} disconnected.`)}>
                  <X aria-hidden="true" />Disconnect
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </>
  );
}
