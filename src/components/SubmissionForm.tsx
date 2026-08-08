import { ArrowRight, Link2, LoaderCircle } from 'lucide-react';
import { useCallback, useState, type FormEvent } from 'react';
import type { SubmissionState } from '../types';
import { TurnstileWidget } from './TurnstileWidget';

interface SubmissionFormProps {
  state: SubmissionState;
  url: string;
  onUrlChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>, turnstileToken?: string) => void;
  turnstileResetKey: number;
}

export function SubmissionForm({ state, url, onUrlChange, onSubmit, turnstileResetKey }: SubmissionFormProps) {
  const busy = state.kind === 'processing';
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
            placeholder="Paste a link to an idea..."
            value={url}
            onChange={(event) => onUrlChange(event.target.value)}
            required
            disabled={busy}
          />
          <span className="compact-placeholder" aria-hidden="true">Paste a link...</span>
        </label>
        <button className="discover-button" type="submit" disabled={busy || Boolean(siteKey && !turnstileToken)}>
          {busy ? <LoaderCircle className="spinner" aria-hidden="true" /> : null}
          <span>{busy ? 'Analyzing' : 'Discover'}</span>
          {!busy ? <ArrowRight aria-hidden="true" /> : null}
        </button>
      </form>
      {siteKey ? <TurnstileWidget siteKey={siteKey} resetKey={turnstileResetKey} onToken={receiveToken} /> : null}
      <p className={`submission-message ${state.kind}`} role="status" aria-live="polite">
        {state.message}
      </p>
    </section>
  );
}
