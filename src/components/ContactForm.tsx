import { HandHeart, LoaderCircle, Send, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { messageFrom, readJson } from '../api';
import { CONNECTION_INTENTS, INTENT_LABELS, type ConnectionIntent } from '../needs';
import type { AccountSession } from '../types';

const blockerText: Record<string, string> = {
  own_idea: 'This is your own idea.',
  already_pending: 'You already asked. The maker has not answered yet.',
  already_accepted: 'You are already connected. Find the email under My ideas.',
  asked_you: 'This maker already asked you. Answer their request under My ideas.',
  not_available: 'The maker cannot be contacted through Idea Map.',
  maker_not_open: 'The maker does not take contact requests right now.',
  no_known_maker: 'The person who made this is not known on Idea Map yet. Try the original source.',
};

interface ContactFormProps {
  session: AccountSession;
  ideaId: string;
  ideaTitle: string;
  intent: ConnectionIntent;
  fromIdeaId?: string;
  onClose: () => void;
  onSent: () => void;
}

/**
 * A bounded, structured introduction request. The maker sees the purpose, the note and the sender's idea; email
 * addresses are exchanged only if they accept.
 */
export function ContactForm({ session, ideaId, ideaTitle, intent: initialIntent, fromIdeaId, onClose, onSent }: ContactFormProps) {
  const [state, setState] = useState<{ available: boolean; reason: string | null; makerVerified: boolean; ownIdeas: Array<{ id: string; title: string }> } | null>(null);
  const [intent, setIntent] = useState<ConnectionIntent>(initialIntent);
  const [fromIdea, setFromIdea] = useState(fromIdeaId ?? '');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState<{ kind: 'idle' | 'sending' | 'sent' | 'error'; message: string }>({ kind: 'idle', message: '' });

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/account/ideas/${encodeURIComponent(ideaId)}/contact`, { credentials: 'same-origin' })
      .then(readJson)
      .then((value) => {
        if (cancelled) return;
        const body = value as { available?: boolean; reason?: string | null; makerVerified?: boolean; ownIdeas?: Array<{ id: string; title: string }> };
        setState({ available: body.available === true, reason: body.reason ?? null, makerVerified: body.makerVerified === true, ownIdeas: body.ownIdeas ?? [] });
        if (!fromIdeaId && body.ownIdeas?.length === 1) setFromIdea(body.ownIdeas[0].id);
      })
      .catch(() => {
        if (!cancelled) setState({ available: false, reason: 'not_available', makerVerified: false, ownIdeas: [] });
      });
    return () => { cancelled = true; };
  }, [ideaId, fromIdeaId]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setStatus({ kind: 'sending', message: '' });
    try {
      await fetch('/api/account/connections', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-idea-map-csrf': session.csrfToken },
        body: JSON.stringify({ recipientIdeaId: ideaId, requesterIdeaId: fromIdea || null, intent, message: message.trim() || null }),
      }).then(readJson);
      setStatus({ kind: 'sent', message: 'Request sent. If the maker accepts, you both see each other’s email under My ideas.' });
      onSent();
    } catch (failure) {
      const details = failure as Error & { body?: unknown };
      setStatus({ kind: 'error', message: messageFrom(details.body, 'The request could not be sent.') });
    }
  };

  return (
    <section className="contact-form" aria-labelledby={`contact-${ideaId}`}>
      <header>
        <h3 id={`contact-${ideaId}`}><HandHeart aria-hidden="true" />Ask the maker of “{ideaTitle}”</h3>
        <button type="button" onClick={onClose} aria-label="Close contact request"><X aria-hidden="true" /></button>
      </header>
      {!state ? <p><LoaderCircle className="spinner" aria-hidden="true" />Checking…</p> : null}
      {state && !state.available && status.kind !== 'sent' ? (
        <p className="contact-blocked" role="status">{blockerText[state.reason ?? ''] ?? blockerText.not_available}</p>
      ) : null}
      {status.kind === 'sent' ? <p className="contact-sent" role="status">{status.message}</p> : null}
      {state?.available && status.kind !== 'sent' ? (
        <form onSubmit={submit}>
          <label>
            <span>What are you asking for?</span>
            <select value={intent} onChange={(event) => setIntent(event.target.value as ConnectionIntent)}>
              {CONNECTION_INTENTS.map((value) => <option key={value} value={value}>{INTENT_LABELS[value]}</option>)}
            </select>
          </label>
          {state.ownIdeas.length ? (
            <label>
              <span>Your idea <em>optional</em></span>
              <select value={fromIdea} onChange={(event) => setFromIdea(event.target.value)}>
                <option value="">None</option>
                {state.ownIdeas.map((own) => <option key={own.id} value={own.id}>{own.title}</option>)}
              </select>
            </label>
          ) : null}
          <label>
            <span>A short note <em>optional, up to 500 characters</em></span>
            <textarea rows={3} maxLength={500} value={message} onChange={(event) => setMessage(event.target.value)}
              placeholder="Who you are and what you would like to do together. No email address needed." />
          </label>
          <p className="contact-hint">The maker sees your note, the purpose and your idea, never your email. Only if they accept, you both see each other’s email.</p>
          {!state.makerVerified ? <p className="contact-hint">This member says the project is their own. Idea Map has not verified that.</p> : null}
          {status.kind === 'error' ? <p className="contact-error" role="alert">{status.message}</p> : null}
          <button type="submit" disabled={status.kind === 'sending'}>
            {status.kind === 'sending' ? <LoaderCircle className="spinner" aria-hidden="true" /> : <Send aria-hidden="true" />}Send request
          </button>
        </form>
      ) : null}
    </section>
  );
}
