import {
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  KeyRound,
  RotateCcw,
  ShieldAlert,
  UserRoundCheck,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { messageFrom, readJson } from '../api';
import type {
  AccountSession,
  ClaimTransfer,
  Idea,
  MemberOrganization,
  OneTimeProof,
  PrivateProjectClaim,
} from '../types';

interface TrustWorkspaceProps {
  session: AccountSession;
  ideas: Idea[];
  onTrustChanged: () => void;
}

const object = (value: unknown): Record<string, unknown> | null => (
  value && typeof value === 'object' ? value as Record<string, unknown> : null
);

function arrayField<T>(value: unknown, key: string): T[] {
  const candidate = object(value)?.[key];
  return Array.isArray(candidate) ? candidate as T[] : [];
}

function decisionLabel(value: string | null): string {
  return value ? value.replaceAll('_', ' ') : '';
}

export function TrustWorkspace({ session, ideas, onTrustChanged }: TrustWorkspaceProps) {
  const [claims, setClaims] = useState<PrivateProjectClaim[]>([]);
  const [organizations, setOrganizations] = useState<MemberOrganization[]>([]);
  const [transfers, setTransfers] = useState<ClaimTransfer[]>([]);
  const [claimProof, setClaimProof] = useState<(OneTimeProof & { claimId: string }) | null>(null);
  const [organizationProof, setOrganizationProof] = useState<(
    OneTimeProof & { verificationId: string }
  ) | null>(null);
  const [organizationName, setOrganizationName] = useState('');
  const [organizationDomains, setOrganizationDomains] = useState<Record<string, string>>({});
  const [transferTargets, setTransferTargets] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    const [claimValue, organizationValue, transferValue] = await Promise.all([
      fetch('/api/account/claims', { credentials: 'same-origin' }).then(readJson),
      fetch('/api/account/organizations', { credentials: 'same-origin' }).then(readJson),
      fetch('/api/account/claim-transfers', { credentials: 'same-origin' }).then(readJson),
    ]);
    setClaims(arrayField<PrivateProjectClaim>(claimValue, 'claims'));
    setOrganizations(arrayField<MemberOrganization>(organizationValue, 'organizations'));
    setTransfers(arrayField<ClaimTransfer>(transferValue, 'transfers'));
  }, []);

  useEffect(() => {
    void load().catch((error) => {
      const details = error as Error & { body?: unknown };
      setMessage(messageFrom(details.body, 'Private claim controls could not be loaded.'));
    });
  }, [load, session.actor.id]);

  const organizationIds = useMemo(() => new Set(organizations.map((organization) => organization.id)), [organizations]);
  const titleFor = (ideaId: string) => ideas.find((idea) => idea.id === ideaId)?.title
    ?? `Project ${ideaId.slice(0, 8)}`;

  const mutate = async (
    key: string,
    path: string,
    method: 'POST' | 'DELETE',
    body: Record<string, unknown> = {},
    success = 'Saved.',
  ) => {
    setBusy(key);
    setMessage('');
    try {
      const value = await fetch(path, {
        method,
        credentials: 'same-origin',
        headers: {
          'content-type': 'application/json',
          'x-idea-map-csrf': session.csrfToken,
        },
        body: JSON.stringify(body),
      }).then(readJson);
      setMessage(success);
      await load();
      onTrustChanged();
      return value;
    } catch (error) {
      const details = error as Error & { body?: unknown };
      setMessage(messageFrom(details.body, details.message || 'The trust action could not be completed.'));
      return null;
    } finally {
      setBusy('');
    }
  };

  const issueClaimProof = async (claim: PrivateProjectClaim) => {
    const value = await mutate(
      `claim-proof-${claim.id}`,
      `/api/account/claims/${encodeURIComponent(claim.id)}/challenge`,
      'POST',
      {},
      'One-time project proof created. The token below will not be shown again.',
    );
    const body = object(value);
    const instructions = object(body?.instructions);
    if (typeof body?.token === 'string' && instructions
      && typeof instructions.proofUrl === 'string' && typeof instructions.exactBody === 'string') {
      setClaimProof({
        claimId: claim.id,
        token: body.token,
        instructions: {
          proofUrl: instructions.proofUrl,
          contentType: 'text/plain',
          exactBody: instructions.exactBody,
        },
      });
    }
  };

  const verifyClaim = async (claim: PrivateProjectClaim) => {
    const value = await mutate(
      `claim-verify-${claim.id}`,
      `/api/account/claims/${encodeURIComponent(claim.id)}/verify`,
      'POST',
      {},
      'Project control checked.',
    );
    if (value) setClaimProof(null);
  };

  const createOrganization = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!organizationName.trim()) return;
    const value = await mutate(
      'organization-create',
      '/api/account/organizations',
      'POST',
      { displayName: organizationName.trim() },
      'Organization created with you as accountable owner.',
    );
    if (value) setOrganizationName('');
  };

  const issueOrganizationProof = async (organization: MemberOrganization) => {
    const domain = organizationDomains[organization.id]?.trim();
    if (!domain) {
      setMessage('Enter the organization domain first.');
      return;
    }
    const value = await mutate(
      `organization-proof-${organization.id}`,
      `/api/account/organizations/${encodeURIComponent(organization.id)}/verifications`,
      'POST',
      { domain },
      'One-time organization proof created. The token below will not be shown again.',
    );
    const body = object(value);
    const verification = object(body?.verification);
    const instructions = object(body?.instructions);
    if (typeof body?.token === 'string' && typeof verification?.id === 'string' && instructions
      && typeof instructions.proofUrl === 'string' && typeof instructions.exactBody === 'string') {
      setOrganizationProof({
        verificationId: verification.id,
        token: body.token,
        instructions: {
          proofUrl: instructions.proofUrl,
          contentType: 'text/plain',
          exactBody: instructions.exactBody,
          ...(typeof instructions.expiresAt === 'string' ? { expiresAt: instructions.expiresAt } : {}),
        },
      });
    }
  };

  const pendingTransfers = transfers.filter((transfer) => transfer.status === 'pending');

  return (
    <section className="trust-workspace" aria-labelledby="trust-workspace-heading">
      <header>
        <div>
          <span><KeyRound aria-hidden="true" />Private trust controls</span>
          <h3 id="trust-workspace-heading">My projects & organizations</h3>
        </div>
        <button type="button" onClick={() => void load()} aria-label="Refresh private trust controls">
          <RotateCcw aria-hidden="true" />
        </button>
      </header>
      {message ? <p className="trust-message" role="status">{message}</p> : null}

      <div className="trust-section">
        <h4>Project claims <em>{claims.length}</em></h4>
        {!claims.length ? <p className="trust-empty">Open a project and start a claim. Email verification alone never creates a creator badge.</p> : null}
        <div className="trust-cards">
          {claims.map((claim) => (
            <article className="trust-card" key={claim.id}>
              <header>
                <span><UserRoundCheck aria-hidden="true" /></span>
                <div><b>{titleFor(claim.ideaId)}</b><em>{claim.claimantKind} · {claim.status.replaceAll('_', ' ')}</em></div>
              </header>
              {claim.decisionCode ? <p className="trust-reason">Reason: {decisionLabel(claim.decisionCode)}</p> : null}
              {claimProof?.claimId === claim.id ? (
                <div className="proof-instructions" role="status">
                  <b>Shown once — expires after 24 hours</b>
                  <span>Publish this exact text as <code>text/plain</code> at:</span>
                  <code>{claimProof.instructions.proofUrl}</code>
                  <code>{claimProof.token}</code>
                </div>
              ) : null}
              <div className="trust-actions">
                {['pending', 'needs_reverification'].includes(claim.status) ? (
                  <>
                    <button type="button" disabled={Boolean(busy)} onClick={() => void issueClaimProof(claim)}>
                      <KeyRound aria-hidden="true" />{claimProof?.claimId === claim.id ? 'Replace proof' : 'Create proof'}
                    </button>
                    <button type="button" disabled={Boolean(busy)} onClick={() => void verifyClaim(claim)}>
                      <CheckCircle2 aria-hidden="true" />Check file
                    </button>
                    <button type="button" disabled={Boolean(busy)} onClick={() => void mutate(
                      `claim-withdraw-${claim.id}`,
                      `/api/account/claims/${encodeURIComponent(claim.id)}`,
                      'DELETE',
                      {},
                      'Pending claim withdrawn.',
                    )}><XCircle aria-hidden="true" />Withdraw</button>
                  </>
                ) : null}
                {claim.status === 'verified' ? (
                  <button className="trust-danger" type="button" disabled={Boolean(busy)} onClick={() => void mutate(
                    `claim-revoke-${claim.id}`,
                    `/api/account/claims/${encodeURIComponent(claim.id)}`,
                    'DELETE',
                    {},
                    'Claim revoked. Public creator rights were removed immediately.',
                  )}><ShieldAlert aria-hidden="true" />Revoke claim</button>
                ) : null}
                {['rejected', 'revoked', 'needs_reverification'].includes(claim.status) ? (
                  <button type="button" disabled={Boolean(busy)} onClick={() => void mutate(
                    `claim-appeal-${claim.id}`,
                    `/api/account/claims/${encodeURIComponent(claim.id)}/appeals`,
                    'POST',
                    { reason: 'new_evidence' },
                    'Appeal recorded for private operator review.',
                  )}><RotateCcw aria-hidden="true" />Appeal with new evidence</button>
                ) : null}
              </div>
              {claim.status === 'verified' ? (
                <form className="trust-inline-form" onSubmit={(event) => {
                  event.preventDefault();
                  const targetActorId = transferTargets[claim.id]?.trim();
                  if (!targetActorId) return;
                  void mutate(
                    `claim-transfer-${claim.id}`,
                    `/api/account/claims/${encodeURIComponent(claim.id)}/transfers`,
                    'POST',
                    { targetActorId },
                    'Transfer request created. Control changes only after the recipient accepts.',
                  );
                }}>
                  <label htmlFor={`transfer-${claim.id}`}>Transfer to member or verified organization ID</label>
                  <span>
                    <input id={`transfer-${claim.id}`} value={transferTargets[claim.id] ?? ''} onChange={(event) => setTransferTargets((current) => ({ ...current, [claim.id]: event.target.value }))} placeholder="Actor ID" />
                    <button type="submit" disabled={Boolean(busy) || !transferTargets[claim.id]?.trim()}><ArrowRightLeft aria-hidden="true" />Request</button>
                  </span>
                </form>
              ) : null}
            </article>
          ))}
        </div>
      </div>

      {pendingTransfers.length ? (
        <div className="trust-section">
          <h4>Pending transfers <em>{pendingTransfers.length}</em></h4>
          <div className="trust-cards">
            {pendingTransfers.map((transfer) => {
              const isRecipient = transfer.targetActorId === session.actor.id
                || Boolean(transfer.targetActorId && organizationIds.has(transfer.targetActorId));
              return (
                <article className="trust-card compact" key={transfer.id}>
                  <header><span><ArrowRightLeft aria-hidden="true" /></span><div><b>Project control transfer</b><em>Expires {new Date(transfer.expiresAt).toLocaleDateString()}</em></div></header>
                  <div className="trust-actions">
                    {isRecipient ? (
                      <>
                        <button type="button" disabled={Boolean(busy)} onClick={() => void mutate(
                          `transfer-accept-${transfer.id}`,
                          `/api/account/claim-transfers/${encodeURIComponent(transfer.id)}/accept`,
                          'POST',
                          { targetActorId: transfer.targetActorId },
                          'Transfer accepted. Prior control was revoked atomically.',
                        )}><CheckCircle2 aria-hidden="true" />Accept</button>
                        <button type="button" disabled={Boolean(busy)} onClick={() => void mutate(
                          `transfer-decline-${transfer.id}`,
                          `/api/account/claim-transfers/${encodeURIComponent(transfer.id)}/decline`,
                          'POST',
                          { targetActorId: transfer.targetActorId },
                          'Transfer declined.',
                        )}><XCircle aria-hidden="true" />Decline</button>
                      </>
                    ) : (
                      <button type="button" disabled={Boolean(busy)} onClick={() => void mutate(
                        `transfer-cancel-${transfer.id}`,
                        `/api/account/claim-transfers/${encodeURIComponent(transfer.id)}`,
                        'DELETE',
                        {},
                        'Transfer cancelled.',
                      )}><XCircle aria-hidden="true" />Cancel request</button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="trust-section">
        <h4>Organizations <em>{organizations.length}</em></h4>
        <form className="trust-inline-form organization-create" onSubmit={(event) => void createOrganization(event)}>
          <label htmlFor="organization-name">Create an accountable organization</label>
          <span>
            <input id="organization-name" maxLength={120} value={organizationName} onChange={(event) => setOrganizationName(event.target.value)} placeholder="Organization name" />
            <button type="submit" disabled={Boolean(busy) || !organizationName.trim()}><Building2 aria-hidden="true" />Create</button>
          </span>
        </form>
        <div className="trust-cards">
          {organizations.map((organization) => (
            <article className="trust-card" key={organization.id}>
              <header><span><Building2 aria-hidden="true" /></span><div><b>{organization.displayName}</b><em>{organization.role} · {organization.verification?.status ?? 'domain not verified'}</em></div></header>
              {organization.verification?.status === 'verified' ? (
                <p className="trust-verified"><CheckCircle2 aria-hidden="true" />Domain verified: {organization.verification.domain}</p>
              ) : (
                <div className="trust-inline-form">
                  <label htmlFor={`domain-${organization.id}`}>Organization domain</label>
                  <span>
                    <input id={`domain-${organization.id}`} value={organizationDomains[organization.id] ?? organization.verification?.domain ?? ''} onChange={(event) => setOrganizationDomains((current) => ({ ...current, [organization.id]: event.target.value }))} placeholder="example.org" />
                    <button type="button" disabled={Boolean(busy)} onClick={() => void issueOrganizationProof(organization)}><KeyRound aria-hidden="true" />Create proof</button>
                  </span>
                </div>
              )}
              {organizationProof && organization.verification?.id === organizationProof.verificationId ? (
                <div className="proof-instructions" role="status">
                  <b>Shown once — organization domain proof</b>
                  <code>{organizationProof.instructions.proofUrl}</code>
                  <code>{organizationProof.token}</code>
                </div>
              ) : null}
              {organization.verification?.status === 'pending' ? (
                <div className="trust-actions">
                  <button type="button" disabled={Boolean(busy)} onClick={() => void mutate(
                    `organization-verify-${organization.verification!.id}`,
                    `/api/account/organization-verifications/${encodeURIComponent(organization.verification!.id)}/verify`,
                    'POST',
                    {},
                    'Organization domain checked.',
                  )}><CheckCircle2 aria-hidden="true" />Check domain file</button>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
