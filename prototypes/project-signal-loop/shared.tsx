import {
  ArrowRight,
  BadgeCheck,
  Ban,
  Bot,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleUserRound,
  ExternalLink,
  FileCheck2,
  Flag,
  Handshake,
  Link2,
  LockKeyhole,
  MailCheck,
  MapPin,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { ConnectionStatus, Neighbor, SignalId } from './model';
import { project, signalOptions, validationSteps } from './model';

export interface ConnectionDemo {
  status: ConnectionStatus;
  signal: SignalId;
  note: string;
  handoff: string;
  error: string;
  useful: boolean | null;
  setSignal: (signal: SignalId) => void;
  setNote: (note: string) => void;
  setHandoff: (handoff: string) => void;
  send: () => void;
  showRecipient: () => void;
  decide: (decision: 'accepted' | 'declined' | 'blocked' | 'reported') => void;
  complete: (useful: boolean) => void;
  reset: () => void;
}

export function useConnectionDemo(): ConnectionDemo {
  const [status, setStatus] = useState<ConnectionStatus>('idle');
  const [signal, setSignal] = useState<SignalId>('test');
  const [note, setNote] = useState('Ich teste Quiet Route zwei Wochen auf meinem Arbeitsweg und gebe strukturiertes Feedback zu Ruhe, Umwegen und Barrieren.');
  const [handoff, setHandoff] = useState('relay');
  const [error, setError] = useState('');
  const [useful, setUseful] = useState<boolean | null>(null);

  const send = () => {
    if (note.trim().length < 20) {
      setError('Bitte beschreibe in mindestens 20 Zeichen, was du konkret beitragen möchtest.');
      return;
    }
    setError('');
    setStatus('sent');
  };

  const showRecipient = () => setStatus('recipient');
  const decide = (decision: 'accepted' | 'declined' | 'blocked' | 'reported') => setStatus(decision);
  const complete = (isUseful: boolean) => {
    setUseful(isUseful);
    setStatus('completed');
  };
  const reset = () => {
    setStatus('idle');
    setError('');
    setUseful(null);
  };

  return {
    status,
    signal,
    note,
    handoff,
    error,
    useful,
    setSignal,
    setNote,
    setHandoff,
    send,
    showRecipient,
    decide,
    complete,
    reset,
  };
}

interface PrototypeHeaderProps {
  axis: string;
  onAddProject: () => void;
  children?: ReactNode;
}

export function PrototypeHeader({ axis, onAddProject, children }: PrototypeHeaderProps) {
  return (
    <header className="prototype-header">
      <a className="prototype-brand" href="#project" aria-label="Idea Map Projektstart">
        <span className="prototype-brand-mark" aria-hidden="true"><i /></span>
        <span>IDEA <b>MAP</b></span>
      </a>
      <div className="prototype-context">
        <span>Project Signal Loop</span>
        <i aria-hidden="true" />
        <span>{axis}</span>
      </div>
      <div className="prototype-actions">
        {children}
        <span className="member-state" aria-label="Aktives verifiziertes Mitglied"><ShieldCheck aria-hidden="true" /> Verifiziert</span>
        <button className="quiet-button" type="button" onClick={onAddProject}><Plus aria-hidden="true" /> Projekt hinzufügen</button>
      </div>
    </header>
  );
}

export function PrototypeFooter() {
  return (
    <footer className="prototype-footer">
      <span>Lokaler Konzeptprototyp · simulierte Projektdaten</span>
      <span>Keine Veröffentlichung · keine echte Kontaktfreigabe</span>
    </footer>
  );
}

interface TrustStackProps {
  compact?: boolean;
}

export function TrustStack({ compact = false }: TrustStackProps) {
  return (
    <section className={compact ? 'trust-stack compact' : 'trust-stack'} aria-labelledby="trust-heading">
      <header>
        <span className="section-kicker">Drei getrennte Aussagen</span>
        <h2 id="trust-heading">Wer steht wofür?</h2>
      </header>
      <details open>
        <summary><UserCheck aria-hidden="true" /><span><b>Von verifiziertem Mitglied eingereicht</b><em>Account geprüft · keine Eigentumsaussage</em></span><ChevronRight aria-hidden="true" /></summary>
        <p>Idea Map kennt das einreichende Konto privat. Dessen Name und E-Mail bleiben öffentlich unsichtbar.</p>
      </details>
      <details>
        <summary><FileCheck2 aria-hidden="true" /><span><b>Quelle nennt {project.sourceParty}</b><em>Quellenangabe · noch kein Kontrollnachweis</em></span><ChevronRight aria-hidden="true" /></summary>
        <p>Die öffentliche Projektseite nennt dieses Team. Idea Map zeigt die Quelle, bestätigt damit aber noch keine Kontrolle.</p>
      </details>
      <details>
        <summary><BadgeCheck aria-hidden="true" /><span><b>Projektkontrolle separat verifiziert</b><em>Organisation · widerrufbarer Nachweis</em></span><ChevronRight aria-hidden="true" /></summary>
        <p>Ein eigener, widerrufbarer Kontrollnachweis wurde für genau dieses Projekt akzeptiert. Das ist unabhängig vom Einreichen.</p>
      </details>
      <div className="ai-provenance"><Bot aria-hidden="true" /><span><b>AI interpretation</b> · Zusammenfassung aus der verlinkten Quelle, keine menschliche Bestätigung.</span></div>
    </section>
  );
}

interface ValidationLadderProps {
  selected: string;
  onSelect: (id: string) => void;
  compact?: boolean;
}

export function ValidationLadder({ selected, onSelect, compact = false }: ValidationLadderProps) {
  const selectedStep = validationSteps.find((step) => step.id === selected) ?? validationSteps[0];
  return (
    <section className={compact ? 'validation-ladder compact' : 'validation-ladder'} aria-labelledby="validation-heading">
      <header>
        <div>
          <span className="section-kicker">Privater Projektfunnel</span>
          <h2 id="validation-heading">Von Sichtbarkeit zu echtem Schritt</h2>
        </div>
        <span className="private-label"><LockKeyhole aria-hidden="true" /> nur Projektteam</span>
      </header>
      <div className="ladder-steps" aria-label="Validierungsstufen">
        {validationSteps.map((step, index) => (
          <button
            className={'ladder-step tone-' + step.color + (selected === step.id ? ' active' : '')}
            type="button"
            key={step.id}
            aria-pressed={selected === step.id}
            onClick={() => onSelect(step.id)}
          >
            <span className="ladder-index">0{index + 1}</span>
            <span><b>{step.label}</b><em>{step.detail}</em></span>
            <strong>{step.value}</strong>
          </button>
        ))}
      </div>
      <p className="ladder-explainer" role="status"><Sparkles aria-hidden="true" /><span><b>{selectedStep.label}:</b> {selectedStep.detail}. Keine öffentliche Like-Zahl und kein Marktbeweis.</span></p>
    </section>
  );
}

interface NeighborBriefProps {
  neighbor: Neighbor;
  onConnect?: () => void;
  showAction?: boolean;
}

export function NeighborBrief({ neighbor, onConnect, showAction = true }: NeighborBriefProps) {
  return (
    <article className="neighbor-brief" aria-live="polite">
      <header>
        <div>
          <span className={'relation-chip relation-' + neighbor.relation}>{neighbor.relationLabel}</span>
          <h2>{neighbor.title}</h2>
        </div>
        <span className="distance-label"><MapPin aria-hidden="true" /> {neighbor.location}</span>
      </header>
      <p>{neighbor.summary}</p>
      <dl>
        <div><dt>Warum nah?</dt><dd>{neighbor.reasons.map((reason) => <span key={reason}><Check aria-hidden="true" />{reason}</span>)}</dd></div>
        <div><dt>Aktueller Bedarf</dt><dd>{neighbor.need}</dd></div>
        <div><dt>Aktuelles Angebot</dt><dd>{neighbor.offer}</dd></div>
        <div><dt>Vertrauen</dt><dd>{neighbor.claim}</dd></div>
      </dl>
      {showAction && onConnect ? <button className="primary-button" type="button" onClick={onConnect}>Verbindung vorbereiten <ArrowRight aria-hidden="true" /></button> : null}
    </article>
  );
}

interface ConnectionFlowProps {
  neighbor: Neighbor;
  demo: ConnectionDemo;
  compact?: boolean;
}

export function ConnectionFlow({ neighbor, demo, compact = false }: ConnectionFlowProps) {
  const selectedSignal = signalOptions.find((option) => option.id === demo.signal) ?? signalOptions[0];
  const wrapperClass = compact ? 'connection-flow compact' : 'connection-flow';

  if (demo.status === 'sent') {
    return (
      <section className={wrapperClass} aria-labelledby="connection-heading">
        <FlowStatus icon={<MailCheck aria-hidden="true" />} title="Anfrage gesendet" tone="pending">
          <p>{neighbor.title} sieht dein öffentliches Profil, dein gewähltes Signal und deine Begründung. Kontaktdaten bleiben verborgen.</p>
          <div className="status-actions">
            <button className="primary-button" type="button" onClick={demo.showRecipient}>Empfängeransicht simulieren <ArrowRight aria-hidden="true" /></button>
            <button className="text-button" type="button" onClick={demo.reset}>Anfrage zurückziehen</button>
          </div>
        </FlowStatus>
      </section>
    );
  }

  if (demo.status === 'recipient') {
    return (
      <section className={wrapperClass} aria-labelledby="connection-heading">
        <span className="section-kicker">Private Empfängeransicht</span>
        <h2 id="connection-heading">Mara möchte {neighbor.title} helfen</h2>
        <div className="request-preview">
          <span>{selectedSignal.label}</span>
          <p>„{demo.note}“</p>
          <em>Kontakt bleibt bis zur Annahme verborgen.</em>
        </div>
        <div className="decision-grid" aria-label="Anfrage entscheiden">
          <button className="primary-button" type="button" onClick={() => demo.decide('accepted')}><Handshake aria-hidden="true" /> Annehmen</button>
          <button className="secondary-button" type="button" onClick={() => demo.decide('declined')}>Ablehnen</button>
          <button className="secondary-button danger" type="button" onClick={() => demo.decide('blocked')}><Ban aria-hidden="true" /> Blockieren</button>
          <button className="secondary-button danger" type="button" onClick={() => demo.decide('reported')}><Flag aria-hidden="true" /> Melden</button>
        </div>
      </section>
    );
  }

  if (demo.status === 'accepted') {
    return (
      <section className={wrapperClass} aria-labelledby="connection-heading">
        <FlowStatus icon={<Handshake aria-hidden="true" />} title="Beide Seiten haben zugestimmt" tone="success">
          <p>Erst jetzt wird der gewählte Kontaktweg in dieser privaten Verbindung sichtbar.</p>
          <div className="handoff-card">
            <span>Freigegebener Kontakt</span>
            <strong>{demo.handoff === 'relay' ? '@mara-quietroute · Idea Map Relay' : 'mara.test@example.org'}</strong>
            <em>Nicht öffentlich · widerrufbar · nur für diese Verbindung</em>
          </div>
          <div className="outcome-actions">
            <span>Hat der Test stattgefunden?</span>
            <button className="primary-button" type="button" onClick={() => demo.complete(true)}>Ja, war nützlich</button>
            <button className="secondary-button" type="button" onClick={() => demo.complete(false)}>Ja, aber nicht nützlich</button>
          </div>
        </FlowStatus>
      </section>
    );
  }

  if (demo.status === 'completed') {
    return (
      <section className={wrapperClass} aria-labelledby="connection-heading">
        <FlowStatus icon={<CheckCircle2 aria-hidden="true" />} title={demo.useful ? 'Nützliches Ergebnis erfasst' : 'Ergebnis ehrlich erfasst'} tone={demo.useful ? 'success' : 'neutral'}>
          <p>{demo.useful ? 'Der Test zählt als beobachtetes nützliches Ergebnis – nicht als Zahlungs- oder Marktbeweis.' : 'Der Test fand statt, wurde aber nicht als nützlich markiert. Das bleibt wertvolles Lernsignal.'}</p>
          <button className="secondary-button" type="button" onClick={demo.reset}><RotateCcw aria-hidden="true" /> Ablauf erneut testen</button>
        </FlowStatus>
      </section>
    );
  }

  if (demo.status === 'declined' || demo.status === 'blocked' || demo.status === 'reported') {
    const content = demo.status === 'declined'
      ? ['Anfrage abgelehnt', 'Kein Kontakt wurde freigegeben. Diese Anfrage wird nicht erneut hervorgehoben.']
      : demo.status === 'blocked'
        ? ['Verbindung blockiert', 'Beide Projekte werden einander nicht erneut vorgeschlagen. Kein Kontakt wurde freigegeben.']
        : ['Anfrage gemeldet', 'Die Meldung ist privat an die Moderation gegangen. Kein Kontakt wurde freigegeben.'];
    return (
      <section className={wrapperClass} aria-labelledby="connection-heading">
        <FlowStatus icon={demo.status === 'reported' ? <Flag aria-hidden="true" /> : <Ban aria-hidden="true" />} title={content[0]} tone="neutral">
          <p>{content[1]}</p>
          <button className="secondary-button" type="button" onClick={demo.reset}><RotateCcw aria-hidden="true" /> Neuen Ablauf starten</button>
        </FlowStatus>
      </section>
    );
  }

  return (
    <section className={wrapperClass} aria-labelledby="connection-heading">
      <header>
        <span className="section-kicker">Strukturierte Anfrage</span>
        <h2 id="connection-heading">Mit {neighbor.title} verbinden</h2>
        <p>Ein konkreter Anlass statt einer offenen Nachricht.</p>
      </header>
      <fieldset className="signal-choice">
        <legend>Was möchtest du beitragen?</legend>
        {signalOptions.map((option) => (
          <label key={option.id} className={demo.signal === option.id ? 'selected' : ''}>
            <input type="radio" name={'signal-' + neighbor.id} value={option.id} checked={demo.signal === option.id} onChange={() => demo.setSignal(option.id)} />
            <span><b>{option.label}</b><em>{option.detail}</em></span>
          </label>
        ))}
      </fieldset>
      <label className="field-label">
        <span>Konkrete Begründung <em>privat</em></span>
        <textarea rows={4} maxLength={360} value={demo.note} onChange={(event) => demo.setNote(event.target.value)} />
        <small>{demo.note.length}/360 · keine sensiblen Daten eingeben</small>
      </label>
      <fieldset className="handoff-choice">
        <legend>Kontakt erst nach Annahme</legend>
        <label><input type="radio" name={'handoff-' + neighbor.id} value="relay" checked={demo.handoff === 'relay'} onChange={() => demo.setHandoff('relay')} /> Idea Map Relay</label>
        <label><input type="radio" name={'handoff-' + neighbor.id} value="email" checked={demo.handoff === 'email'} onChange={() => demo.setHandoff('email')} /> E-Mail freigeben</label>
      </fieldset>
      {demo.error ? <p className="form-error" role="alert">{demo.error}</p> : null}
      <button className="primary-button full" type="button" onClick={demo.send}><Send aria-hidden="true" /> Anfrage senden</button>
      <p className="privacy-note"><LockKeyhole aria-hidden="true" /> Kein offener Posteingang. Ablehnen, Blockieren und Melden bleiben jederzeit möglich.</p>
    </section>
  );
}

interface FlowStatusProps {
  icon: ReactNode;
  title: string;
  tone: string;
  children: ReactNode;
}

function FlowStatus({ icon, title, tone, children }: FlowStatusProps) {
  return (
    <div className={'flow-status tone-' + tone} role="status">
      <span className="flow-status-icon">{icon}</span>
      <h2 id="connection-heading">{title}</h2>
      {children}
    </div>
  );
}

interface AddProjectDialogProps {
  open: boolean;
  onClose: () => void;
}

export function AddProjectDialog({ open, onClose }: AddProjectDialogProps) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const [saved, setSaved] = useState(false);
  const [relationship, setRelationship] = useState('finder');
  const [responsibility, setResponsibility] = useState('organization');

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    closeButton.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      previous?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaved(true);
  };

  return (
    <div className="prototype-dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="prototype-dialog" role="dialog" aria-modal="true" aria-labelledby="intake-heading">
        <header>
          <div><span className="section-kicker">Drittprojekt einreichen</span><h2 id="intake-heading">Quelle und Verantwortung zuerst</h2></div>
          <button ref={closeButton} className="icon-button" type="button" onClick={onClose} aria-label="Dialog schließen"><X aria-hidden="true" /></button>
        </header>
        {saved ? (
          <div className="intake-success" role="status">
            <CheckCircle2 aria-hidden="true" />
            <h3>Lokaler Entwurf ist vollständig</h3>
            <p>Der Eintrag würde als „von verifiziertem Mitglied eingereicht“ starten. Weder der angegebene Name noch das Einreichen erzeugen einen Creator-Badge.</p>
            <ul>
              <li><Check aria-hidden="true" /> Name, kanonischer Link und Quelle vorhanden</li>
              <li><Check aria-hidden="true" /> Beziehung zum Projekt explizit: gefunden</li>
              <li><Check aria-hidden="true" /> Organisation/Team statt fremder natürlicher Person</li>
            </ul>
            <button className="primary-button" type="button" onClick={() => { setSaved(false); onClose(); }}>Entwurf schließen</button>
          </div>
        ) : (
          <form className="intake-form" onSubmit={submit}>
            <div className="field-grid">
              <label className="field-label"><span>Projektname</span><input required defaultValue="Harbor Notes" /></label>
              <label className="field-label"><span>Kanonischer Projektlink</span><input required type="url" defaultValue="https://harbornotes.example" /></label>
              <label className="field-label"><span>Quellenbezeichnung</span><input required defaultValue="Offizielle Projektseite" /></label>
              <label className="field-label"><span>Öffentlicher Beleglink</span><input required type="url" defaultValue="https://harbornotes.example/about" /></label>
              <label className="field-label"><span>Deine Beziehung</span><select value={relationship} onChange={(event) => setRelationship(event.target.value)}><option value="creator">Creator:in</option><option value="team">Teammitglied</option><option value="finder">Anderswo gefunden</option><option value="unknown">Unbekannt</option></select></label>
              <label className="field-label"><span>Verantwortliche Stelle</span><select value={responsibility} onChange={(event) => setResponsibility(event.target.value)}><option value="organization">Organisation oder Team</option><option value="unknown">Nicht feststellbar</option></select></label>
            </div>
            {responsibility === 'organization' ? <label className="field-label"><span>Name laut Quelle <em>nicht automatisch verifiziert</em></span><input required defaultValue="Harbor Notes Collective" /></label> : <p className="responsibility-empty">Öffentlich erscheint „Verantwortung nicht festgestellt“. Eine fremde natürliche Person wird nicht veröffentlicht.</p>}
            <aside className="intake-boundary"><ShieldCheck aria-hidden="true" /><p><b>Was daraus öffentlich werden kann:</b> Projektname, Link, Quellenangabe und eine belegte Organisation/Team-Angabe. Deine private E-Mail und eine fremde natürliche Person bleiben draußen.</p></aside>
            <div className="dialog-actions"><button className="secondary-button" type="button" onClick={onClose}>Abbrechen</button><button className="primary-button" type="submit">Entwurf prüfen <ArrowRight aria-hidden="true" /></button></div>
          </form>
        )}
      </section>
    </div>
  );
}

export function ProjectIdentity() {
  return (
    <div className="project-identity" id="project">
      <span className="project-orbit" aria-hidden="true"><i /><b /></span>
      <div>
        <span className="section-kicker">{project.category} · {project.stage}</span>
        <h1>{project.title}</h1>
        <p>{project.summary}</p>
        <div className="project-need"><Handshake aria-hidden="true" /><span><b>Sucht jetzt:</b> {project.need}</span><em>{project.needExpiry}</em></div>
      </div>
      <a href={project.sourceUrl} target="_blank" rel="noreferrer">Quelle öffnen <ExternalLink aria-hidden="true" /></a>
    </div>
  );
}

export function SourceBadge() {
  return <span className="source-badge"><Link2 aria-hidden="true" /> {project.sourceDomain} · AI interpretation</span>;
}
