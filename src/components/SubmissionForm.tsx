import { ArrowRight, Link2, LoaderCircle } from 'lucide-react';
import type { FormEvent, ReactNode } from 'react';
import type { AccountState, SubmissionState } from '../types';

interface SubmissionFormProps {
  state: SubmissionState;
  url: string;
  onUrlChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  account: AccountState;
  onAccount: () => void;
  children?: ReactNode;
}

export function SubmissionForm({ state, url, onUrlChange, onSubmit, account, onAccount, children }: SubmissionFormProps) {
  const busy = state.kind === 'processing';
  const canPublish = account.kind === 'member' && account.session.canPublish;
  const suspended = account.kind === 'member' && account.session.account.status === 'suspended';
  // Visitors without an account may suggest a link; an operator reviews it before the AI reads the source.
  const canSuggest = account.kind === 'signed-out' || account.kind === 'unavailable';
  const canSend = canPublish || canSuggest;
  const actionLabel = account.kind === 'loading'
    ? 'Checking account'
    : suspended
      ? 'Account paused'
      : account.kind === 'member' && !account.session.canPublish
      ? 'Complete setup'
      : account.kind === 'member'
        ? 'Discover'
        : 'Suggest';
  return (
    <section className="submission-region" aria-label="Discover an idea">
      <form className="submission-form" onSubmit={onSubmit}>
        <label className="url-field">
          <span className="sr-only">Public idea URL</span>
          <Link2 aria-hidden="true" />
          <input
            type="url"
            inputMode="url"
            autoComplete="url"
            placeholder={canSend ? 'Paste a public project link...' : 'Activate your free account to paste a link'}
            value={url}
            onChange={(event) => onUrlChange(event.target.value)}
            required
            disabled={busy || !canSend}
          />
          <span className="compact-placeholder" aria-hidden="true">{canSend ? 'Paste a link...' : 'Account needed'}</span>
        </label>
        <button className="discover-button" type={canSend ? 'submit' : 'button'} onClick={canSend ? undefined : onAccount} disabled={busy || account.kind === 'loading'}>
          {busy ? <LoaderCircle className="spinner" aria-hidden="true" /> : null}
          <span>{busy ? 'Analyzing' : actionLabel}</span>
          {!busy ? <ArrowRight aria-hidden="true" /> : null}
        </button>
      </form>
      <p className="submission-trust">
        {canPublish
          ? 'Verified member submission · AI interpretation'
          : suspended
            ? 'Account paused · Browsing and rights reports stay public'
            : canSuggest
              ? (
                <>
                  No account needed · Reviewed before the AI reads it ·{' '}
                  <button type="button" className="inline-link" onClick={onAccount}>Sign in to publish directly</button>
                </>
              )
              : 'Verified account required · Browsing stays public'}
      </p>
      <p className={`submission-message ${state.kind}`} role="status" aria-live="polite">
        {state.message}
      </p>
      {children}
    </section>
  );
}
