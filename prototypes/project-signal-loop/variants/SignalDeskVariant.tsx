import { ArrowRight, Check, Filter, GitCompareArrows, LockKeyhole, SlidersHorizontal } from 'lucide-react';
import { useMemo, useState } from 'react';
import { neighbors, project, type Neighbor } from '../model';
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
} from '../shared';

function DeskConnection({ neighbor }: { neighbor: Neighbor }) {
  const demo = useConnectionDemo();
  return <ConnectionFlow neighbor={neighbor} demo={demo} compact />;
}

type DeskFilter = 'all' | 'same' | 'complementary';

export function SignalDeskVariant() {
  const [selectedId, setSelectedId] = useState(neighbors[0].id);
  const [validation, setValidation] = useState('intent');
  const [filter, setFilter] = useState<DeskFilter>('all');
  const [period, setPeriod] = useState<'30' | 'all'>('30');
  const [intakeOpen, setIntakeOpen] = useState(false);
  const selected = neighbors.find((neighbor) => neighbor.id === selectedId) ?? neighbors[0];
  const filtered = useMemo(() => neighbors.filter((neighbor) => {
    if (filter === 'same') return neighbor.relation !== 'complementary';
    if (filter === 'complementary') return neighbor.relation === 'complementary';
    return true;
  }), [filter]);

  const chooseFilter = (nextFilter: DeskFilter) => {
    const nextNeighbors = neighbors.filter((neighbor) => {
      if (nextFilter === 'same') return neighbor.relation !== 'complementary';
      if (nextFilter === 'complementary') return neighbor.relation === 'complementary';
      return true;
    });
    setFilter(nextFilter);
    if (!nextNeighbors.some((neighbor) => neighbor.id === selectedId) && nextNeighbors[0]) setSelectedId(nextNeighbors[0].id);
  };

  return (
    <div className="prototype-shell signal-desk-variant variant-enter">
      <PrototypeHeader axis="Evidenz zuerst" onAddProject={() => setIntakeOpen(true)} />

      <main className="signal-desk-layout">
        <section className="desk-project-bar">
          <ProjectIdentity />
          <dl className="desk-snapshot" aria-label="Projektstatus">
            <div><dt>Aktiver Bedarf</dt><dd>{project.need}</dd></div>
            <div><dt>Antwortfenster</dt><dd>72 Stunden</dd></div>
            <div><dt>Match-Modus</dt><dd>Erklärbar · aktiviert</dd></div>
          </dl>
        </section>

        <section className="desk-grid">
          <div className="desk-panel desk-trust">
            <TrustStack compact />
            <aside className="responsibility-record">
              <span><LockKeyhole aria-hidden="true" /> Privater Einreichungsdatensatz</span>
              <dl>
                <div><dt>Beziehung</dt><dd>Teammitglied</dd></div>
                <div><dt>Öffentliche Quelle</dt><dd>{project.sourceDomain}</dd></div>
                <div><dt>Verantwortliche Stelle</dt><dd>{project.sourceParty}</dd></div>
                <div><dt>Claim</dt><dd>separat verifiziert</dd></div>
              </dl>
              <button className="secondary-button full" type="button" onClick={() => setIntakeOpen(true)}>Anderen Eintrag prüfen <ArrowRight aria-hidden="true" /></button>
            </aside>
          </div>

          <div className="desk-panel desk-evidence">
            <div className="desk-panel-heading">
              <div><span className="section-kicker">Signalqualität</span><h2>Was wissen wir wirklich?</h2></div>
              <div className="segmented-control" aria-label="Zeitraum">
                <button type="button" className={period === '30' ? 'active' : ''} aria-pressed={period === '30'} onClick={() => setPeriod('30')}>30 Tage</button>
                <button type="button" className={period === 'all' ? 'active' : ''} aria-pressed={period === 'all'} onClick={() => setPeriod('all')}>Gesamt</button>
              </div>
            </div>
            <ValidationLadder selected={validation} onSelect={setValidation} compact />
            <div className="evidence-events" aria-label="Jüngste verifizierte Ereignisse">
              <header><span>Jüngste Ereignisse</span><em>{period === '30' ? 'letzte 30 Tage' : 'gesamter Zeitraum'}</em></header>
              <ol>
                <li><Check aria-hidden="true" /><span><b>Test angenommen</b><em>verifiziertes Mitglied · heute 09:42</em></span><strong>Commitment</strong></li>
                <li><Check aria-hidden="true" /><span><b>„Ich habe dieses Problem“</b><em>dedupliziert · gestern</em></span><strong>Relevanz</strong></li>
                <li><Check aria-hidden="true" /><span><b>Quelllink geöffnet</b><em>aggregiert · ohne Mitglieds-ID</em></span><strong>Attention</strong></li>
              </ol>
            </div>
          </div>

          <div className="desk-panel desk-matches">
            <div className="desk-panel-heading">
              <div><span className="section-kicker">Nachbarschaft</span><h2>4 prüfbare Vorschläge</h2></div>
              <SlidersHorizontal aria-hidden="true" />
            </div>
            <div className="match-filters" aria-label="Projektvorschläge filtern">
              <Filter aria-hidden="true" />
              <button type="button" className={filter === 'all' ? 'active' : ''} onClick={() => chooseFilter('all')}>Alle</button>
              <button type="button" className={filter === 'same' ? 'active' : ''} onClick={() => chooseFilter('same')}>Ähnlich</button>
              <button type="button" className={filter === 'complementary' ? 'active' : ''} onClick={() => chooseFilter('complementary')}>Ergänzend</button>
            </div>
            <div className="match-table" aria-label="Projektvorschläge">
              {filtered.map((neighbor) => (
                <button
                  type="button"
                  className={selectedId === neighbor.id ? 'active' : ''}
                  key={neighbor.id}
                  onClick={() => setSelectedId(neighbor.id)}
                >
                  <span className={'relation-indicator relation-' + neighbor.relation} aria-hidden="true" />
                  <span className="match-main"><b>{neighbor.title}</b><em>{neighbor.claim}</em></span>
                  <span className="match-reasons">{neighbor.reasons.map((reason) => <i key={reason}>{reason}</i>)}</span>
                  <ArrowRight aria-hidden="true" />
                </button>
              ))}
              {filtered.length === 0 ? <p className="filter-empty">Keine Projekte erfüllen diesen Filter.</p> : null}
            </div>
            <p className="matching-boundary"><GitCompareArrows aria-hidden="true" /> Kein Kompatibilitätsscore: sichtbar sind nur die Felder, die diese Empfehlung ausgelöst haben.</p>
          </div>
        </section>

        <section className="desk-decision" aria-label="Verbindungsentscheidung">
          <NeighborBrief neighbor={selected} showAction={false} />
          <DeskConnection key={selected.id} neighbor={selected} />
        </section>
      </main>

      <PrototypeFooter />
      <AddProjectDialog open={intakeOpen} onClose={() => setIntakeOpen(false)} />
    </div>
  );
}
