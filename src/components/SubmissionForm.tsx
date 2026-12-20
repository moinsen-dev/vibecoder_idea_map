import { ArrowRight, Link2, LoaderCircle } from 'lucide-react';
import { useCallback, useState, type FormEvent } from 'react';
import type { AccountState, SubmissionState } from '../types';
import { TurnstileWidget } from './TurnstileWidget';

interface SubmissionFormProps {
  state: SubmissionState;
  url: string;
  onUrlChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>, turnstileToken?: string) => void;
  turnstileResetKey: number;
  account: AccountState;
  onAccount: () => void;
}

export function SubmissionForm({ state, url, onUrlChange, onSubmit, turnstileResetKey, account, onAccount }: SubmissionFormProps) {
  const busy = state.kind === 'processing';
  const canPublish = account.kind === 'member' && account.session.canPublish;
  const suspended = account.kind === 'member' && account.session.account.status === 'suspended';
  const actionLabel = account.kind === 'loading'
    ? 'Checking account'
    : suspended
      ? 'Account paused'
      : account.kind === 'member' && !account.session.canPublish
      ? 'Complete setup'
      : account.kind === 'member'
        ? 'Discover'
        : 'Sign in to submit';
  const siteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim() ?? '';
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const receiveToken = useCallback((token: string | null) => setTurnstileToken(token), []);
  return (
    <section className="submission-region" aria-label="Discover an idea">
      <form className="submission-form" onSubmit={(event) => onSubmit(event, turnstileToken ?? undefined)}>
        <label className="url-field">
          <span className="sr-only">Public idea URL</span>
          <Link2 aria-hidden="true" />
          <input
            type="url"
            inputMode="url"
            autoComplete="url"
            placeholder={canPublish ? 'Paste a public project link...' : 'Activate your free account to paste a link'}
            value={url}
            onChange={(event) => onUrlChange(event.target.value)}
            required
            disabled={busy || !canPublish}
          />
          <span className="compact-placeholder" aria-hidden="true">{canPublish ? 'Paste a link...' : 'Account needed'}</span>
        </label>
        <button className="discover-button" type={canPublish ? 'submit' : 'button'} onClick={canPublish ? undefined : onAccount} disabled={busy || account.kind === 'loading' || (canPublish && Boolean(siteKey && !turnstileToken))}>
          {busy ? <LoaderCircle className="spinner" aria-hidden="true" /> : null}
          <span>{busy ? 'Analyzing' : actionLabel}</span>
          {!busy ? <ArrowRight aria-hidden="true" /> : null}
        </button>
      </form>
      {siteKey ? <TurnstileWidget siteKey={siteKey} resetKey={turnstileResetKey} onToken={receiveToken} /> : null}
      <p className="submission-trust">
        {canPublish
          ? 'Verified member submission · AI interpretation'
          : suspended
            ? 'Account paused · Browsing and rights reports stay public'
            : 'Verified account required · Browsing stays public'}
      </p>
      <p className={`submission-message ${state.kind}`} role="status" aria-live="polite">
        {state.message}
      </p>
    </section>
  );
}
