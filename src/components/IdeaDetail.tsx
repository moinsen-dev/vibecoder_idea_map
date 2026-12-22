import { Bot, Building2, Check, Copy, ExternalLink, Flag, HandHeart, Link2, Send, ShieldCheck, Sparkles, UserRound, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { AccountState, Idea, MemberOrganization } from '../types';
import { submissionTrustLabel } from '../types';
import { colorForType } from '../data';
import { messageFrom, normalizeIdea, readJson, reportIdFrom } from '../api';
import { useModalFocusTrap } from './useModalFocusTrap';
import { ContactForm } from './ContactForm';
import { NEED_LABELS, intentForNeeds, isLooking } from '../needs';

interface IdeaDetailProps {
  idea: Idea | null;
  account: AccountState;
  onClose: () => void;
  onAccount: () => void;
  onTrust: () => void;
  onTrustChanged: () => void;
  onSelect: (idea: Idea) => void;
}

type SimilarIdea = Idea & { reasons: string[] };

function countryName(code: string | null): string {
  if (!code) return 'Worldwide / not stated';
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase()) ?? code; }
  catch { return code; }
}

export function IdeaDetail({ idea, account, onClose, onAccount, onTrust, onTrustChanged, onSelect }: IdeaDetailProps) {
  const [similar, setSimilar] = useState<SimilarIdea[]>([]);
  const [contactLoaded, setContactLoaded] = useState(false);
  const claimSection = useRef<HTMLElement>(null);
  const claimButton = useRef<HTMLButtonElement>(null);
  const [contactAvailable, setContactAvailable] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const dialog = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const reportPanel = useRef<HTMLElement>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportKind, setReportKind] = useState('incorrect');
  const [reportDetails, setReportDetails] = useState('');
  const [reportEmail, setReportEmail] = useState('');
  const [reportName, setReportName] = useState('');
  const [reportGoodFaith, setReportGoodFaith] = useState(false);
  const [reportSensitiveOffence, setReportSensitiveOffence] = useState(false);
  const [reportState, setReportState] = useState<{ kind: 'idle' | 'sending' | 'sent' | 'error'; message: string }>({ kind: 'idle', message: '' });
  const [claimControllerId, setClaimControllerId] = useState('');
  const [claimOrganizations, setClaimOrganizations] = useState<MemberOrganization[]>([]);
  const [claimState, setClaimState] = useState<{ kind: 'idle' | 'sending' | 'sent' | 'error'; message: string }>({ kind: 'idle', message: '' });

  useModalFocusTrap({ open: Boolean(idea), dialogRef: dialog, initialFocusRef: closeButton, onClose });

  useEffect(() => {
    if (!idea) return;
    document.body.classList.add('detail-open');
    return () => {
      document.body.classList.remove('detail-open');
    };
  }, [idea]);

  useEffect(() => {
    setReportOpen(false);
    setReportKind('incorrect');
    setReportDetails('');
    setReportEmail('');
    setReportName('');
    setReportGoodFaith(false);
    setReportSensitiveOffence(false);
    setReportState({ kind: 'idle', message: '' });
    setClaimState({ kind: 'idle', message: '' });
  }, [idea?.id]);

  useEffect(() => {
    if (account.kind !== 'member' || account.session.account.status !== 'active') {
      setClaimOrganizations([]);
      setClaimControllerId('');
      return;
    }
    setClaimControllerId(account.session.actor.id);
    let cancelled = false;
    fetch('/api/account/organizations', { credentials: 'same-origin' })
      .then(readJson)
      .then((value) => {
        if (cancelled) return;
        const body = value && typeof value === 'object' ? value as Record<string, unknown> : null;
        const organizations = Array.isArray(body?.organizations)
          ? body.organizations as MemberOrganization[]
          : [];
        setClaimOrganizations(organizations.filter((organization) => organization.verification?.status === 'verified'));
      })
      .catch(() => {
        if (!cancelled) setClaimOrganizations([]);
      });
    return () => { cancelled = true; };
  }, [account]);

  useEffect(() => {
    setSimilar([]);
    setCopied(false);
    setContactAvailable(false);
    setContactLoaded(false);
    setContactOpen(false);
    if (!idea) return;
    let cancelled = false;
    fetch(`/api/ideas/${encodeURIComponent(idea.id)}`).then(readJson).then((value) => {
      if (cancelled) return;
      const body = value && typeof value === 'object' ? value as Record<string, unknown> : {};
      const contact = body.contact && typeof body.contact === 'object' ? body.contact as { available?: unknown } : null;
      setContactAvailable(contact?.available === true);
      setContactLoaded(true);
      const list = Array.isArray(body.similar) ? body.similar : [];
      setSimilar(list.flatMap((entry) => {
        const normalized = normalizeIdea(entry);
        const reasons = entry && typeof entry === 'object' && Array.isArray((entry as { reasons?: unknown }).reasons)
          ? ((entry as { reasons: unknown[] }).reasons.filter((reason): reason is string => typeof reason === 'string'))
          : [];
        return normalized ? [{ ...normalized, reasons }] : [];
      }));
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [idea?.id]);

  const copyLink = async () => {
    if (!idea) return;
    const link = `${window.location.origin}/i/${encodeURIComponent(idea.id)}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      window.prompt('Copy this link', link);
    }
  };

  useEffect(() => {
    if (reportOpen) reportPanel.current?.scrollIntoView({ block: 'start' });
  }, [reportOpen]);

  const submitReport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!idea) return;
    setReportState({ kind: 'sending', message: 'Sending report…' });
    try {
      const result = await fetch(`/api/ideas/${encodeURIComponent(idea.id)}/reports`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: reportKind,
          ...(reportDetails.trim() ? { details: reportDetails.trim() } : {}),
          ...(!reportSensitiveOffence && reportEmail.trim() ? { email: reportEmail.trim() } : {}),
          ...(reportKind === 'illegal' && !reportSensitiveOffence && reportName.trim() ? { name: reportName.trim() } : {}),
          ...(reportKind === 'illegal' ? { goodFaith: reportGoodFaith, sensitiveOffence: reportSensitiveOffence } : {}),
        }),
      }).then(readJson);
      const reportId = reportIdFrom(result);
      setReportState({
        kind: 'sent',
        message: reportId
          ? `Report received. Reference: ${reportId}. We will review the idea and its source.`
          : 'Report received. We will review the idea and its source.',
      });
      setReportDetails('');
    } catch (error) {
      const details = error as Error & { body?: unknown };
      setReportState({ kind: 'error', message: messageFrom(details.body, details.message || 'The report could not be sent.') });
    }
  };

  const startClaim = async () => {
    if (!idea) return;
    if (account.kind !== 'member' || !account.session.canPublish) {
      onAccount();
      return;
    }
    setClaimState({ kind: 'sending', message: 'Creating a private control claim…' });
    try {
      await fetch(`/api/account/ideas/${encodeURIComponent(idea.id)}/claims`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'content-type': 'application/json',
          'x-idea-map-csrf': account.session.csrfToken,
        },
        body: JSON.stringify({
          ...(claimControllerId && claimControllerId !== account.session.actor.id
            ? { claimantActorId: claimControllerId }
            : {}),
        }),
      }).then(readJson);
      setClaimState({
        kind: 'sent',
        message: 'Claim created. Continue in your private account panel to prove source control.',
      });
      onTrustChanged();
    } catch (error) {
      const details = error as Error & { body?: unknown };
      setClaimState({
        kind: 'error',
        message: messageFrom(details.body, details.message || 'The claim could not be created.'),
      });
    }
  };

  if (!idea) return null;
  const color = colorForType(idea.type);
  const claimable = !['verified_creator', 'verified_organization'].includes(idea.trust.claim);
  const edited = idea.trust.interpretation === 'submitter_edited';
  const confidence = idea.confidence === null ? 'Not scored' : `${Math.round(idea.confidence * 100)}%`;
  const claimLabel = idea.trust.claim === 'verified_creator'
    ? 'Verified creator'
    : idea.trust.claim === 'verified_organization'
      ? 'Verified organization'
      : idea.trust.claim === 'pending'
        ? 'Claim under review'
        : idea.trust.claim === 'revoked'
          ? 'Claim revoked'
          : 'Not claimed';

  return (
    <div className="idea-detail-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <article
        ref={dialog}
        className="idea-detail-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="idea-detail-title"
        data-ai-generated={idea.trust.interpretation === 'ai_generated' ? 'true' : undefined}
        tabIndex={-1}
        style={{ '--idea-color': color } as React.CSSProperties}
      >
        <header className="idea-detail-header">
          <div>
            <span>{edited ? 'Edited by its submitter' : 'AI interpretation'}</span>
            <p>{idea.sourceDomain}</p>
          </div>
          <button ref={closeButton} type="button" onClick={onClose} aria-label="Close idea interpretation">
            <X aria-hidden="true" />
          </button>
        </header>

        <div className="idea-detail-body">
          <span className="detail-signal" aria-hidden="true"><i /></span>
          <h2 id="idea-detail-title">{idea.title}</h2>
          <p className="detail-summary">{idea.summary}</p>

          <section className="detail-trust" aria-label="Public trust signals">
            <span><ShieldCheck aria-hidden="true" /><b>{submissionTrustLabel(idea.trust.submission, 'long')}</b><em>Identity remains private</em></span>
            <span><Bot aria-hidden="true" /><b>{edited ? 'Edited by submitter' : 'AI interpretation'}</b><em>Check the original source</em></span>
            <span><UserRound aria-hidden="true" /><b>{claimLabel}</b><em>Creator claim status</em></span>
          </section>

          <dl className="detail-facts">
            <div><dt>Category</dt><dd>{idea.category}</dd></div>
            <div><dt>Format</dt><dd>{idea.type}</dd></div>
            <div><dt>Location</dt><dd>{idea.city ? `${idea.city}, ${countryName(idea.countryCode)}` : countryName(idea.countryCode)}</dd></div>
            <div><dt>AI confidence</dt><dd>{confidence}</dd></div>
          </dl>

          {idea.tags.length ? (
            <div className="detail-tags" aria-label="Idea tags">
              {idea.tags.map((tag) => <span key={tag}>{tag}</span>)}
            </div>
          ) : null}

          {idea.needs.length || contactAvailable ? (
            <section className="maker-needs" aria-labelledby="needs-heading">
              <h3 id="needs-heading"><HandHeart aria-hidden="true" />Connect with the maker</h3>
              {idea.needs.some(isLooking) ? (
                <p><b>Looking for</b>{idea.needs.filter(isLooking).map((kind) => <span key={kind} className="need-chip looking">{NEED_LABELS[kind]}</span>)}</p>
              ) : null}
              {idea.needs.some((kind) => !isLooking(kind)) ? (
                <p><b>Offers</b>{idea.needs.filter((kind) => !isLooking(kind)).map((kind) => <span key={kind} className="need-chip offering">{NEED_LABELS[kind]}</span>)}</p>
              ) : null}
              {contactAvailable && !contactOpen ? (
                <button type="button" className="contact-open" onClick={() => {
                  if (account.kind === 'member' && account.session.canPublish) setContactOpen(true);
                  else onAccount();
                }}>
                  <HandHeart aria-hidden="true" />{account.kind === 'member' && account.session.canPublish ? 'Ask to connect' : 'Sign in to ask the maker'}
                </button>
              ) : null}
              {contactOpen && account.kind === 'member' ? (
                <ContactForm session={account.session} ideaId={idea.id} ideaTitle={idea.title}
                  intent={intentForNeeds(idea.needs)} onClose={() => setContactOpen(false)} onSent={() => undefined} />
              ) : null}
              {!contactAvailable ? <p className="maker-closed">The maker does not take contact requests through Idea Map right now.</p> : null}
            </section>
          ) : null}
          {contactLoaded && !idea.needs.length && !contactAvailable ? (
            <section className="maker-needs" aria-labelledby="maker-heading">
              <h3 id="maker-heading"><HandHeart aria-hidden="true" />Who made this?</h3>
              <p className="maker-closed">Nobody can be asked through Idea Map right now. The original source is the way to reach the people behind it.</p>
              <div className="maker-ways">
                <a className="contact-open" href={idea.sourceUrl} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" />Go to {idea.sourceDomain}</a>
                {claimable ? (
                  <button type="button" className="contact-open quiet" onClick={() => {
                    claimSection.current?.scrollIntoView({ block: 'center' });
                    claimButton.current?.focus({ preventScroll: true });
                  }}>I made this</button>
                ) : null}
              </div>
            </section>
          ) : null}

          {similar.length ? (
            <section className="similar-ideas" aria-labelledby="similar-heading">
              <h3 id="similar-heading"><Sparkles aria-hidden="true" />Similar ideas</h3>
              <ul>
                {similar.map((item) => (
                  <li key={item.id} style={{ '--idea-color': colorForType(item.type) } as React.CSSProperties}>
                    <button type="button" onClick={() => onSelect(item)}>
                      <strong>{item.title}</strong>
                      <em>{item.reasons.join(' · ')}</em>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {reportOpen ? (
            <section ref={reportPanel} className="report-panel" aria-labelledby="report-heading">
              <header>
                <div>
                  <h3 id="report-heading">Report, correct or remove</h3>
                  <p>Tell us what is wrong. Do not include passwords, payment data or sensitive personal information.</p>
                </div>
                <button type="button" onClick={() => setReportOpen(false)} aria-label="Close report form"><X aria-hidden="true" /></button>
              </header>
              {reportState.kind === 'sent' ? (
                <p className="report-success" role="status">{reportState.message}</p>
              ) : (
                <form onSubmit={submitReport}>
                  <label>
                    <span>Reason</span>
                    <select value={reportKind} onChange={(event) => setReportKind(event.target.value)}>
                      <option value="incorrect">The interpretation is incorrect</option>
                      <option value="personal_data">It contains my personal data</option>
                      <option value="rights">I am the creator or rights holder</option>
                      <option value="illegal">The source or content may be unlawful</option>
                      <option value="other">Something else</option>
                    </select>
                  </label>
                  {reportKind === 'illegal' ? (
                    <>
                      <p className="report-context">This notice concerns idea <code>{idea.id}</code> and the linked source <a href={idea.sourceUrl} target="_blank" rel="noreferrer">{idea.sourceDomain}</a>.</p>
                      <label className="report-check">
                        <input type="checkbox" checked={reportSensitiveOffence} onChange={(event) => setReportSensitiveOffence(event.target.checked)} />
                        <span>This notice concerns suspected child sexual abuse or exploitation. Do not provide your name or email.</span>
                      </label>
                      {!reportSensitiveOffence ? (
                        <label>
                          <span>Name of person submitting notice</span>
                          <input required maxLength={160} autoComplete="name" value={reportName} onChange={(event) => setReportName(event.target.value)} />
                        </label>
                      ) : null}
                    </>
                  ) : null}
                  <label>
                    <span>Details {reportKind === 'illegal' ? null : <em>optional</em>}</span>
                    <textarea required={reportKind === 'illegal'} maxLength={1000} rows={4} value={reportDetails} onChange={(event) => setReportDetails(event.target.value)} placeholder={reportKind === 'illegal' ? 'Why do you consider this content unlawful? Include the legal or factual reason.' : 'What should we check, correct or remove?'} />
                  </label>
                  {!reportSensitiveOffence ? (
                    <label>
                      <span>Email for a reply {reportKind === 'illegal' ? null : <em>optional</em>}</span>
                      <input required={reportKind === 'illegal'} type="email" maxLength={254} autoComplete="email" value={reportEmail} onChange={(event) => setReportEmail(event.target.value)} placeholder="name@example.org" />
                    </label>
                  ) : null}
                  {reportKind === 'illegal' ? (
                    <label className="report-check">
                      <input required type="checkbox" checked={reportGoodFaith} onChange={(event) => setReportGoodFaith(event.target.checked)} />
                      <span>I confirm in good faith that the information in this notice is accurate and complete.</span>
                    </label>
                  ) : null}
                  {reportState.message ? <p className={`report-message ${reportState.kind}`} role="status">{reportState.message}</p> : null}
                  <button className="report-submit" type="submit" disabled={reportState.kind === 'sending'}>
                    <Send aria-hidden="true" />Send report
                  </button>
                </form>
              )}
            </section>
          ) : null}

          <section ref={claimSection} className="connection-preview" aria-labelledby="connection-heading">
            <div className="connection-copy">
              <h3 id="connection-heading">Project control</h3>
              <p>Email verification does not prove ownership. A creator or organization badge requires control of the cited project source.</p>
            </div>
            <div className="connection-roles">
              <span><UserRound aria-hidden="true" /><b>Creator</b><em>{claimLabel}</em></span>
            </div>
            {claimable ? (
              <div className="claim-entry">
                {account.kind === 'member' && account.session.canPublish ? (
                  <label>
                    <span>Claim as</span>
                    <select value={claimControllerId || account.session.actor.id} onChange={(event) => setClaimControllerId(event.target.value)}>
                      <option value={account.session.actor.id}>My verified member account</option>
                      {claimOrganizations.map((organization) => (
                        <option value={organization.id} key={organization.id}>{organization.displayName} · verified organization</option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <button ref={claimButton} type="button" disabled={claimState.kind === 'sending'} onClick={() => void startClaim()} aria-label={`Start a source-control claim for ${idea.title}`}>
                  {claimControllerId && claimControllerId !== (account.kind === 'member' ? account.session.actor.id : '')
                    ? <Building2 aria-hidden="true" />
                    : <UserRound aria-hidden="true" />}
                  {account.kind === 'member' && account.session.canPublish ? 'Start source-control claim' : 'Sign in to claim'}
                </button>
                {claimState.message ? <p className={`claim-message ${claimState.kind}`} role="status">{claimState.message}</p> : null}
                {claimState.kind === 'sent' ? <button className="claim-manage" type="button" onClick={onTrust}>Open private claim controls</button> : null}
              </div>
            ) : null}
          </section>
        </div>

        <footer className="idea-detail-footer">
          <span><Link2 aria-hidden="true" />{idea.sourceDomain}</span>
          <div>
            <button type="button" onClick={() => void copyLink()}>
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}{copied ? 'Link copied' : 'Copy link'}
            </button>
            <button type="button" onClick={() => setReportOpen(true)}><Flag aria-hidden="true" />Report or correct</button>
            <a href={idea.sourceUrl} target="_blank" rel="noreferrer">
              Open original source <ExternalLink aria-hidden="true" />
            </a>
          </div>
        </footer>
      </article>
    </div>
  );
}
