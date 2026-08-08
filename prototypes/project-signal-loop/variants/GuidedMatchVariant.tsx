import { ArrowLeft, ArrowRight, Check, CheckCircle2, Compass, FileCheck2, Handshake, LockKeyhole, Network, Send, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { neighbors, project, signalOptions } from '../model';
import {
  AddProjectDialog,
  ConnectionFlow,
  NeighborBrief,
  ProjectIdentity,
  PrototypeFooter,
  PrototypeHeader,
  TrustStack,
  ValidationLadder,
  useConnectionDemo,
  type ConnectionDemo,
} from '../shared';

const guidedSteps = [
  { label: 'Projektbasis', short: 'Quelle' },
  { label: 'Signal verstehen', short: 'Signal' },
  { label: 'Nachbar wählen', short: 'Nähe' },
  { label: 'Anfrage bauen', short: 'Anfrage' },
  { label: 'Beidseitig entscheiden', short: 'Consent' },
  { label: 'Ergebnis erfassen', short: 'Outcome' },
];

export function GuidedMatchVariant() {
  const [step, setStep] = useState(0);
  const [selectedId, setSelectedId] = useState(neighbors[1].id);
  const [validation, setValidation] = useState('relevance');
  const [intakeOpen, setIntakeOpen] = useState(false);
  const demo = useConnectionDemo();
  const selected = neighbors.find((neighbor) => neighbor.id === selectedId) ?? neighbors[0];

  const compositionDemo: ConnectionDemo = {
    ...demo,
    showRecipient: () => {
      demo.showRecipient();
      setStep(4);
    },
  };
  const consentDemo: ConnectionDemo = {
    ...demo,
    decide: (decision) => {
      demo.decide(decision);
      if (decision === 'accepted') setStep(5);
    },
  };

  const changeStep = (next: number) => {
    if (next < 0 || next >= guidedSteps.length) return;
    setStep(next);
  };

  return (
    <div className="prototype-shell guided-variant variant-enter">
      <PrototypeHeader axis="Handlung zuerst" onAddProject={() => setIntakeOpen(true)} />

      <main className="guided-layout">
        <aside className="guided-rail" aria-label="Geführter Ablauf">
          <header><span className="section-kicker">Ein glaubwürdiger nächster Schritt</span><h1>Von der Quelle zur nützlichen Verbindung</h1><p>Sechs kurze Entscheidungen. Keine offene Inbox, kein Likes-Zähler.</p></header>
          <ol>
            {guidedSteps.map((item, index) => (
              <li key={item.label} className={step === index ? 'active' : step > index ? 'complete' : ''}>
                <button type="button" aria-current={step === index ? 'step' : undefined} onClick={() => changeStep(index)}>
                  <span>{step > index ? <Check aria-hidden="true" /> : String(index + 1).padStart(2, '0')}</span>
                  <span><b>{item.label}</b><em>{item.short}</em></span>
                </button>
              </li>
            ))}
          </ol>
          <div className="guided-privacy"><LockKeyhole aria-hidden="true" /><p><b>Private Grenze:</b> Kontakt wird erst nach Zustimmung beider Seiten sichtbar.</p></div>
        </aside>

        <section className="guided-stage" aria-live="polite">
          <header className="guided-stage-header">
            <div><span>Schritt {step + 1} von {guidedSteps.length}</span><strong>{guidedSteps[step].label}</strong></div>
            <div className="guided-progress" aria-hidden="true"><i style={{ transform: 'scaleX(' + ((step + 1) / guidedSteps.length) + ')' }} /></div>
          </header>

          <div className="guided-stage-body" key={step}>
            {step === 0 ? (
              <div className="guided-project-step step-enter">
                <ProjectIdentity />
                <div className="guided-two-column">
                  <TrustStack />
                  <section className="source-record" aria-labelledby="source-record-heading">
                    <span className="source-record-icon"><FileCheck2 aria-hidden="true" /></span>
                    <span className="section-kicker">Pflichtangaben erfüllt</span>
                    <h2 id="source-record-heading">Ein Projekt ist nicht automatisch sein Einreicher</h2>
                    <dl>
                      <div><dt>Name</dt><dd>{project.title}</dd></div>
                      <div><dt>Quelle</dt><dd>{project.sourceDomain}</dd></div>
                      <div><dt>Beziehung</dt><dd>Teammitglied · privat</dd></div>
                      <div><dt>Verantwortung laut Quelle</dt><dd>{project.sourceParty}</dd></div>
                      <div><dt>Kontrollnachweis</dt><dd>separat verifiziert</dd></div>
                    </dl>
                    <button className="secondary-button full" type="button" onClick={() => setIntakeOpen(true)}>Drittprojekt-Eintrag ausprobieren</button>
                  </section>
                </div>
              </div>
            ) : null}

            {step === 1 ? (
              <div className="guided-signal-step step-enter">
                <div className="guided-step-copy"><span className="step-icon"><Sparkles aria-hidden="true" /></span><span className="section-kicker">Ehrliche Hierarchie</span><h2>184 Views sind Reichweite. Eine angenommene Testanfrage ist Commitment.</h2><p>Wähle jede Stufe, um ihre Aussage zu sehen. Nur das Projektteam sieht diese privaten Aggregate oberhalb der Anonymitätsschwelle.</p></div>
                <ValidationLadder selected={validation} onSelect={setValidation} />
                <section className="signal-action" aria-labelledby="signal-action-heading">
                  <h3 id="signal-action-heading">Was würde ein verifiziertes Mitglied tun?</h3>
                  <div>
                    {signalOptions.map((option) => (
                      <button key={option.id} type="button" className={demo.signal === option.id ? 'active' : ''} onClick={() => demo.setSignal(option.id)}>
                        <span><b>{option.label}</b><em>{option.detail}</em></span><ArrowRight aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                </section>
              </div>
            ) : null}

            {step === 2 ? (
              <div className="guided-neighbor-step step-enter">
                <div className="guided-step-copy"><span className="step-icon"><Compass aria-hidden="true" /></span><span className="section-kicker">Keine Blackbox</span><h2>Wähle ein Projekt, weil der Grund nachvollziehbar ist.</h2><p>Die Position ist kein Score. Klicken zeigt die Quellfelder, den aktiven Bedarf und das Angebot.</p></div>
                <div className="guided-neighbor-grid">
                  <div className="guided-neighbor-list" aria-label="Projektvorschläge">
                    {neighbors.map((neighbor) => (
                      <button type="button" key={neighbor.id} className={selectedId === neighbor.id ? 'active relation-' + neighbor.relation : 'relation-' + neighbor.relation} onClick={() => setSelectedId(neighbor.id)}>
                        <span className="neighbor-number">{String(neighbors.indexOf(neighbor) + 1).padStart(2, '0')}</span>
                        <span><b>{neighbor.title}</b><em>{neighbor.relationLabel}</em><small>{neighbor.reasons.join(' · ')}</small></span>
                        <Network aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                  <NeighborBrief neighbor={selected} showAction={false} />
                </div>
              </div>
            ) : null}

            {step === 3 ? (
              <div className="guided-request-step step-enter">
                <div className="guided-step-copy compact-copy"><span className="step-icon"><Send aria-hidden="true" /></span><span className="section-kicker">Kein offenes DM</span><h2>Eine Anfrage braucht einen konkreten Beitrag.</h2><p>Empfänger:innen sehen Profil, Signal und Begründung. Kontakt bleibt noch verborgen.</p></div>
                <div className="guided-request-grid"><NeighborBrief neighbor={selected} showAction={false} /><ConnectionFlow neighbor={selected} demo={compositionDemo} /></div>
              </div>
            ) : null}

            {step === 4 ? (
              <div className="guided-consent-step step-enter">
                <div className="guided-step-copy compact-copy"><span className="step-icon"><Handshake aria-hidden="true" /></span><span className="section-kicker">Double opt-in</span><h2>{demo.status === 'recipient' ? 'Jetzt entscheidet die andere Seite.' : 'Kontakt bleibt ohne zwei Zustimmungen privat.'}</h2><p>Ablehnung, Blockierung und Meldung sind gleichwertige, wirksame Endzustände.</p></div>
                {demo.status === 'recipient' || demo.status === 'declined' || demo.status === 'blocked' || demo.status === 'reported'
                  ? <ConnectionFlow neighbor={selected} demo={consentDemo} />
                  : <LockedStep title="Noch keine Anfrage vorhanden" copy="Baue zuerst die strukturierte Anfrage. Der Prototyp überspringt keine Zustimmung." action="Zur Anfrage" onAction={() => setStep(3)} />}
              </div>
            ) : null}

            {step === 5 ? (
              <div className="guided-outcome-step step-enter">
                <div className="guided-step-copy compact-copy"><span className="step-icon"><CheckCircle2 aria-hidden="true" /></span><span className="section-kicker">North-star Moment</span><h2>Ein Gespräch zählt erst, wenn es wirklich stattgefunden hat.</h2><p>„Nützlich“ ist stärker als eine Annahme, bleibt aber ausdrücklich kein Zahlungs- oder Marktbeweis.</p></div>
                {demo.status === 'accepted' || demo.status === 'completed'
                  ? <ConnectionFlow neighbor={selected} demo={demo} />
                  : <LockedStep title="Noch keine beidseitige Zustimmung" copy="Ohne gegenseitige Annahme gibt es weder Kontaktfreigabe noch Outcome." action="Zur Zustimmung" onAction={() => setStep(4)} />}
              </div>
            ) : null}
          </div>

          <footer className="guided-stage-footer">
            <button className="secondary-button" type="button" disabled={step === 0} onClick={() => changeStep(step - 1)}><ArrowLeft aria-hidden="true" /> Zurück</button>
            {step < 3 ? <button className="primary-button" type="button" onClick={() => changeStep(step + 1)}>Weiter: {guidedSteps[step + 1].short} <ArrowRight aria-hidden="true" /></button> : null}
            {step === 3 && demo.status === 'idle' ? <span>Fülle die Anfrage aus und sende sie, um fortzufahren.</span> : null}
            {step === 4 && demo.status === 'recipient' ? <span>Die Empfängerseite entscheidet jetzt.</span> : null}
            {step === 5 && demo.status === 'completed' ? <button className="secondary-button" type="button" onClick={() => { demo.reset(); setStep(0); }}>Ablauf neu starten</button> : null}
          </footer>
        </section>
      </main>

      <PrototypeFooter />
      <AddProjectDialog open={intakeOpen} onClose={() => setIntakeOpen(false)} />
    </div>
  );
}

interface LockedStepProps {
  title: string;
  copy: string;
  action: string;
  onAction: () => void;
}

function LockedStep({ title, copy, action, onAction }: LockedStepProps) {
  return (
    <div className="locked-step">
      <LockKeyhole aria-hidden="true" />
      <h3>{title}</h3>
      <p>{copy}</p>
      <button className="primary-button" type="button" onClick={onAction}>{action} <ArrowRight aria-hidden="true" /></button>
    </div>
  );
}
