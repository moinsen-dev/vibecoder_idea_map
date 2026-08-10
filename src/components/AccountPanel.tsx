import { CheckCircle2, ShieldCheck, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ACCOUNT_SIGN_IN_HREF } from '../account-navigation';
import { extractAccountSession, messageFrom, readJson } from '../api';
import type { AccountState, AccountSession, Idea, PrivateModerationAppeal } from '../types';
import { useModalFocusTrap } from './useModalFocusTrap';
import { TrustWorkspace } from './TrustWorkspace';
import { CorpusReview } from './CorpusReview';

interface AccountPanelProps {
  account: AccountState;
  ideas: Idea[];
  open: boolean;
  onClose: () => void;
  onSession: (session: AccountSession) => void;
  onDeleted: () => void;
  onTrustChanged: () => void;
}

export function AccountPanel({
  account,
  ideas,
  open,
  onClose,
  onSession,
  onDeleted,
  onTrustChanged,
}: AccountPanelProps) {
  const dialog = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const session = account.kind === 'member' ? account.session : null;
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [message, setMessage] = useState('');
  const [appeals, setAppeals] = useState<PrivateModerationAppeal[]>([]);

  useEffect(() => {
    setTerms(session?.policies.terms ?? false);
    setPrivacy(session?.policies.privacy ?? false);
    setAdult(session?.policies.adult ?? false);
    setConfirmDelete(false);
    setMessage('');
    setAppeals([]);
  }, [session?.actor.id, session?.policyVersions.adult, session?.policyVersions.privacy, session?.policyVersions.terms]);

  useEffect(() => {
    if (!open || !session) return;
    void fetch('/api/account/appeals', { credentials: 'same-origin' })
      .then(readJson)
      .then((value) => {
        const body = value && typeof value === 'object' ? value as Record<string, unknown> : null;
        setAppeals(Array.isArray(body?.appeals) ? body.appeals as PrivateModerationAppeal[] : []);
      })
      .catch(() => setAppeals([]));
  }, [open, session?.actor.id]);

  useModalFocusTrap({ open, dialogRef: dialog, initialFocusRef: closeButton, onClose });

  if (!open) return null;

  const activate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!session || !terms || !privacy || !adult) return;
    setBusy(true);
    setMessage('');
    try {
      const payload = await fetch('/api/account/activation', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'content-type': 'application/json',
          'x-idea-map-csrf': session.csrfToken,
        },
        body: JSON.stringify({
          termsAccepted: true,
          privacyAcknowledged: true,
          adultDeclared: true,
          versions: session.policyVersions,
        }),
      }).then(readJson);
      const activated = extractAccountSession(payload);
      if (!activated) throw new Error('The account session could not be refreshed.');
      onSession(activated);
      setMessage('Account activated. You can now submit public project links.');
    } catch (error) {
      const details = error as Error & { body?: unknown };
      setMessage(messageFrom(details.body, details.message || 'The account could not be activated.'));
    } finally {
      setBusy(false);
    }
  };

  const deleteAccount = async () => {
    if (!session) return;
    setBusy(true);
    setMessage('');
    try {
      await fetch('/api/account/me', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: {
          'content-type': 'application/json',
          'x-idea-map-csrf': session.csrfToken,
        },
        body: '{}',
      }).then(readJson);
      onDeleted();
    } catch (error) {
      const details = error as Error & { body?: unknown };
      setMessage(messageFrom(details.body, details.message || 'The account could not be deleted.'));
    } finally {
      setBusy(false);
    }
  };

  const appealAccount = async () => {
    if (!session) return;
    setBusy(true);
    setMessage('');
    try {
      const value = await fetch('/api/account/appeals', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'content-type': 'application/json',
          'x-idea-map-csrf': session.csrfToken,
        },
        body: JSON.stringify({ reason: 'decision_incorrect' }),
      }).then(readJson) as { appeal?: PrivateModerationAppeal };
      if (value.appeal) setAppeals((current) => [value.appeal!, ...current.filter((item) => item.id !== value.appeal!.id)]);
      setMessage('Account appeal recorded for private operator review.');
    } catch (error) {
      const details = error as Error & { body?: unknown };
      setMessage(messageFrom(details.body, details.message || 'The account appeal could not be recorded.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="account-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section ref={dialog} className="account-panel" role="dialog" aria-modal="true" aria-labelledby="account-heading" tabIndex={-1}>
        <header>
          <div>
            <span><ShieldCheck aria-hidden="true" />Verified account</span>
            <h2 id="account-heading">Your Idea Map account</h2>
          </div>
          <button ref={closeButton} type="button" onClick={onClose} aria-label="Close account panel"><X aria-hidden="true" /></button>
        </header>

        {account.kind === 'loading' ? <p className="account-note">Checking your account…</p> : null}

        {account.kind === 'signed-out' ? (
          <div className="account-copy">
            <p>Browsing the map stays public. A verified email account is required only to submit or claim a project.</p>
            <a className="account-primary" href={ACCOUNT_SIGN_IN_HREF}>Continue to sign in</a>
          </div>
        ) : null}

        {account.kind === 'unavailable' ? (
          <div className="account-copy">
            <p>{account.message}</p>
            <p className="account-note">The public map remains available while account actions fail closed.</p>
          </div>
        ) : null}

        {session ? (
          <div className="account-copy">
            <div className="account-identity">
              <CheckCircle2 aria-hidden="true" />
              <span><b>{session.actor.email}</b><em>Verified email · {session.account.status}</em></span>
            </div>

            {session.account.status === 'pending' ? (
              <form className="activation-form" onSubmit={activate}>
                <p>Complete this one-time setup before publishing. Each confirmation is versioned and recorded separately.</p>
                <label><input type="checkbox" checked={terms} onChange={(event) => setTerms(event.target.checked)} />
                  <span>I accept the <a href="/nutzungsbedingungen">terms of use</a>.</span>
                </label>
                <label><input type="checkbox" checked={privacy} onChange={(event) => setPrivacy(event.target.checked)} />
                  <span>I have read the <a href="/datenschutz">privacy notice</a>.</span>
                </label>
                <label><input type="checkbox" checked={adult} onChange={(event) => setAdult(event.target.checked)} />
                  <span>I confirm that I am at least 18 years old.</span>
                </label>
                <button className="account-primary" type="submit" disabled={busy || !terms || !privacy || !adult}>
                  {busy ? 'Activating…' : 'Activate account'}
                </button>
              </form>
            ) : null}

            {session.account.status === 'active' ? (
              <>
                <div className="account-ready">
                  <p>Your submissions are attributed privately to this account. Public pages show only a verified-member trust label.</p>
                  <dl>
                    <div><dt>Publishing</dt><dd>{session.canPublish ? 'Enabled' : 'Policy update required'}</dd></div>
                    <div><dt>Limit tier</dt><dd>{session.account.limitTier}</dd></div>
                  </dl>
                </div>
                <CorpusReview />
                <TrustWorkspace session={session} ideas={ideas} onTrustChanged={onTrustChanged} />
              </>
            ) : null}

            {session.account.status === 'suspended' ? (
              <div className="account-warning">
                <p>Publishing is paused for this account. Public browsing and rights reports remain available.</p>
                {session.account.suspensionReasonCode ? <p>Reason: {session.account.suspensionReasonCode.replaceAll('_', ' ')}</p> : null}
                {appeals.some((appeal) => appeal.targetKind === 'account' && appeal.status === 'pending')
                  ? <p>Your appeal is pending private operator review.</p>
                  : <button type="button" disabled={busy} onClick={() => void appealAccount()}>Appeal account restriction</button>}
              </div>
            ) : null}

            <div className="account-danger">
              {!confirmDelete ? (
                <button type="button" onClick={() => setConfirmDelete(true)}><Trash2 aria-hidden="true" />Delete account data</button>
              ) : (
                <div>
                  <p>This removes private identity links and cancels open account actions, except for a narrowly scoped active legal hold. Published ideas and immutable public revision history remain.</p>
                  <span>
                    <button type="button" onClick={() => setConfirmDelete(false)}>Cancel</button>
                    <button className="danger-confirm" type="button" disabled={busy} onClick={() => void deleteAccount()}>
                      {busy ? 'Deleting…' : 'Permanently delete'}
                    </button>
                  </span>
                </div>
              )}
            </div>
          </div>
        ) : null}

        {message ? <p className="account-message" role="status">{message}</p> : null}
      </section>
    </div>
  );
}
