import { ArrowRight, CircleHelp, Network, Radar, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { neighbors, project, relationLegend, type Neighbor } from '../model';
import {
  AddProjectDialog,
  ConnectionFlow,
  NeighborBrief,
  ProjectIdentity,
  PrototypeFooter,
  PrototypeHeader,
  SourceBadge,
  TrustStack,
  ValidationLadder,
  useConnectionDemo,
} from '../shared';

function OrbitConnection({ neighbor }: { neighbor: Neighbor }) {
  const demo = useConnectionDemo();
  return <ConnectionFlow neighbor={neighbor} demo={demo} compact />;
}

export function OrbitVariant() {
  const [selectedId, setSelectedId] = useState(neighbors[1].id);
  const [validation, setValidation] = useState('commitment');
  const [panel, setPanel] = useState<'reason' | 'connect'>('reason');
  const [intakeOpen, setIntakeOpen] = useState(false);
  const selected = neighbors.find((neighbor) => neighbor.id === selectedId) ?? neighbors[0];

  const selectNeighbor = (id: string) => {
    setSelectedId(id);
    setPanel('reason');
  };

  return (
    <div className="prototype-shell orbit-variant variant-enter">
      <PrototypeHeader axis="Räumlich zuerst" onAddProject={() => setIntakeOpen(true)}>
        <SourceBadge />
      </PrototypeHeader>

      <main className="orbit-layout">
        <section className="orbit-canvas" aria-labelledby="neighborhood-heading">
          <ProjectIdentity />
          <div className="graph-heading">
            <div>
              <span className="section-kicker"><Radar aria-hidden="true" /> Erklärbare Nachbarschaft</span>
              <h2 id="neighborhood-heading">Welche Projekte liegen inhaltlich nah?</h2>
            </div>
            <div className="relation-legend" aria-label="Kantenlegende">
              {relationLegend.map((item) => <span className={'relation-' + item.id} key={item.id}><i aria-hidden="true" />{item.label}</span>)}
            </div>
          </div>

          <div className="orbit-graph" role="group" aria-label="Projektgraph. Alternativ stehen alle Projekte als auswählbare Liste bereit.">
            <svg className="orbit-lines" viewBox="0 0 100 100" aria-hidden="true" preserveAspectRatio="none">
              <defs>
                <marker id="orbit-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3 z" /></marker>
              </defs>
              {neighbors.map((neighbor) => (
                <line
                  key={neighbor.id}
                  className={'edge edge-' + neighbor.relation + (selectedId === neighbor.id ? ' selected' : '')}
                  x1="50"
                  y1="50"
                  x2={neighbor.x}
                  y2={neighbor.y}
                  markerEnd={neighbor.relation === 'complementary' ? 'url(#orbit-arrow)' : undefined}
                />
              ))}
            </svg>
            <div className="center-project" aria-label={'Ausgewähltes Projekt ' + project.title}>
              <span className="center-rings" aria-hidden="true"><i /><b /></span>
              <Network aria-hidden="true" />
              <strong>{project.title}</strong>
              <em>{project.need}</em>
            </div>
            {neighbors.map((neighbor) => (
              <button
                className={'orbit-node relation-' + neighbor.relation + (selectedId === neighbor.id ? ' selected' : '')}
                style={{ left: neighbor.x + '%', top: neighbor.y + '%' }}
                type="button"
                key={neighbor.id}
                aria-pressed={selectedId === neighbor.id}
                aria-label={neighbor.title + ', ' + neighbor.relationLabel + '. ' + neighbor.reasons.join(', ')}
                onClick={() => selectNeighbor(neighbor.id)}
              >
                <span aria-hidden="true"><i /></span>
                <b>{neighbor.title}</b>
                <em>{neighbor.relationLabel}</em>
              </button>
            ))}
            <span className="graph-helper"><Sparkles aria-hidden="true" /> Nähe beruht nur auf Quelle, Projektfeldern und aktiven Bedürfnissen.</span>
          </div>

          <div className="orbit-accessible-list" aria-label="Projektliste">
            {neighbors.map((neighbor) => (
              <button type="button" key={neighbor.id} className={selectedId === neighbor.id ? 'active' : ''} onClick={() => selectNeighbor(neighbor.id)}>
                <span className={'relation-dot relation-' + neighbor.relation} aria-hidden="true" />
                <span><b>{neighbor.title}</b><em>{neighbor.relationLabel}</em></span>
                <ArrowRight aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>

        <aside className="orbit-inspector" aria-label="Ausgewähltes Nachbarprojekt">
          <div className="inspector-tabs" role="tablist" aria-label="Nachbarprojekt">
            <button role="tab" aria-selected={panel === 'reason'} className={panel === 'reason' ? 'active' : ''} type="button" onClick={() => setPanel('reason')}><CircleHelp aria-hidden="true" /> Warum nah?</button>
            <button role="tab" aria-selected={panel === 'connect'} className={panel === 'connect' ? 'active' : ''} type="button" onClick={() => setPanel('connect')}>Verbinden <ArrowRight aria-hidden="true" /></button>
          </div>
          {panel === 'reason' ? <NeighborBrief neighbor={selected} onConnect={() => setPanel('connect')} /> : <OrbitConnection key={selected.id} neighbor={selected} />}
          <TrustStack compact />
        </aside>

        <section className="orbit-validation">
          <ValidationLadder selected={validation} onSelect={setValidation} compact />
        </section>
      </main>

      <PrototypeFooter />
      <AddProjectDialog open={intakeOpen} onClose={() => setIntakeOpen(false)} />
    </div>
  );
}
