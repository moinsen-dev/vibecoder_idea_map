import { ChevronRight, CircleUserRound, FolderSearch, KeyRound, ShieldCheck, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ACCOUNT_SIGN_IN_HREF } from '../account-navigation';
import { extractAccountSession, messageFrom, readJson } from '../api';
import type { AccountState, AccountSession, PrivateModerationAppeal } from '../types';
import { useModalFocusTrap } from './useModalFocusTrap';

interface AccountPanelProps {
  account: AccountState;
  open: boolean;
  onClose: () => void;
  onSession: (session: AccountSession) => void;
  onDeleted: () => void;
  onOpenPortfolio: () => void;
  onOpenTrust: () => void;
}

function memberLabel(email: string): string {
  const localPart = email.split('@')[0]?.replace(/[._-]+/g, ' ').trim() || 'Member';
  return localPart.replace(/(^|\s)([a-z])/g, (_match, lead: string, letter: string) => `${lead}${letter.toUpperCase()}`);
}

export function AccountPanel({
  account,
  open,
  onClose,
  onSession,
  onDeleted,
  onOpenPortfolio,
  onOpenTrust,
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
            <span><CircleUserRound aria-hidden="true" />Konto</span>
            <h2 id="account-heading">Profil</h2>
          </div>
          <button ref={closeButton} type="button" onClick={onClose} aria-label="Profil schließen"><X aria-hidden="true" /></button>
        </header>
        {message ? <p className="account-message" role="alert">{message}</p> : null}

        {account.kind === 'loading' ? <p className="account-note">Profil wird geladen…</p> : null}

        {account.kind === 'signed-out' ? (
          <div className="account-copy">
            <p>Du bist gerade nicht eingeloggt. Die öffentliche Karte bleibt frei zugänglich; ein Konto brauchst du nur zum Einreichen, Prüfen oder Verwalten von Projekten.</p>
            <a className="account-primary" href={ACCOUNT_SIGN_IN_HREF}>Jetzt anmelden</a>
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
              <span className="account-avatar"><CircleUserRound aria-hidden="true" /></span>
              <span className="account-identity-copy">
                <em>Eingeloggt als</em>
                <b>{memberLabel(session.actor.email)}</b>
                <small>{session.actor.email}</small>
              </span>
              <span className="account-verified-state"><ShieldCheck aria-hidden="true" />E-Mail bestätigt</span>
            </div>

            {session.account.status === 'pending' ? (
              <form className="activation-form" onSubmit={activate}>
                <p>Complete this one-time setup before publishing. Each confirmation is versioned and recorded separately.</p>
                <label><input type="checkbox" checked={terms} onChange={(event) => setTerms(event.target.checked)} />
                  <span>I accept the <a href="/nutzungsbedingungen" target="_blank" rel="noopener">terms of use</a>.</span>
                </label>
                <label><input type="checkbox" checked={privacy} onChange={(event) => setPrivacy(event.target.checked)} />
                  <span>I have read the <a href="/datenschutz" target="_blank" rel="noopener">privacy notice</a>.</span>
                </label>
                <label><input type="checkbox" checked={adult} onChange={(event) => setAdult(event.target.checked)} />
                  <span>I confirm that I am at least 18 years old.</span>
                </label>
                <button className="account-primary" type="submit" disabled={busy || !terms || !privacy || !adult} aria-describedby="activation-hint">
                  {busy ? 'Activating…' : 'Activate account'}
                </button>
                {!terms || !privacy || !adult ? <small className="activation-hint" id="activation-hint">Tick all three boxes to activate your account.</small> : null}
              </form>
            ) : null}

            {session.account.status === 'active' ? (
              <>
                <div className="account-ready">
                  <p>Einreichungen werden diesem Konto nur intern zugeordnet. Öffentlich erscheint weder deine E-Mail-Adresse noch dieser Profilname.</p>
                  <dl>
                    <div><dt>Veröffentlichen</dt><dd>{session.canPublish ? 'Aktiv' : 'Richtlinie bestätigen'}</dd></div>
                    <div><dt>Limit</dt><dd>{session.account.limitTier}</dd></div>
                  </dl>
                </div>
                <nav className="profile-destinations" aria-label="Private Arbeitsbereiche">
                  <button type="button" onClick={onOpenPortfolio}>
                    <FolderSearch aria-hidden="true" />
                    <span><b>Portfolio</b><em>Ordner lokal scannen und öffentliche Vorschläge prüfen</em></span>
                    <ChevronRight aria-hidden="true" />
                  </button>
                  <button type="button" onClick={onOpenTrust}>
                    <KeyRound aria-hidden="true" />
                    <span><b>Projekte &amp; Organisationen</b><em>Claims, Nachweise und Organisationszugriff verwalten</em></span>
                    <ChevronRight aria-hidden="true" />
                  </button>
                </nav>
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

      </section>
    </div>
  );
}
