import {
  AlertTriangle,
  AppWindow,
  ArrowDownAZ,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  FileText,
  FolderOpen,
  Link2,
  Link2Off,
  ListFilter,
  LockKeyhole,
  Search,
  ShieldCheck,
  Undo2,
  UserRound,
  X,
} from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  directoryPicker,
  missingPublicationFields,
  proposalsFromDirectoryHandle,
  proposalsFromFileSelection,
  type CorpusProposal,
} from '../corpus-review';

const PAGE_SIZE = 25;

type ProposalPatch = Partial<Pick<
  CorpusProposal,
  'title' | 'summary' | 'source' | 'link' | 'responsible' | 'responsibility' | 'visibility' | 'selectedForPublication'
>>;

type PortfolioFilter = 'all' | 'review' | 'ready' | 'incomplete' | 'approved' | 'private';
type PortfolioStatus = Exclude<PortfolioFilter, 'all'>;
type PortfolioSort = 'title' | 'folder' | 'status';

const missingLabels: Record<string, string> = {
  title: 'öffentlicher Titel',
  summary: 'Kurzbeschreibung',
  source: 'Quelle',
  'public link': 'öffentlicher Link',
  'responsible party': 'Verantwortliche Person oder Organisation',
  'private draft': 'Freigabeabsicht',
};

const statusOrder: Record<PortfolioStatus, number> = {
  review: 0,
  incomplete: 1,
  ready: 2,
  approved: 3,
  private: 4,
};

function statusFor(proposal: CorpusProposal): PortfolioStatus {
  if (proposal.selectedForPublication) return 'approved';
  if (proposal.visibility === 'private_draft') return 'private';
  if (missingPublicationFields(proposal).length === 0) return 'ready';
  if (proposal.title.trim() && proposal.summary.trim()) return 'review';
  return 'incomplete';
}

function statusLabel(status: PortfolioStatus): string {
  return {
    review: 'Zu prüfen',
    ready: 'Bereit',
    incomplete: 'Unvollständig',
    approved: 'Freigegeben',
    private: 'Privat',
  }[status];
}

function sourceHostname(link: string): string {
  try {
    return new URL(link).hostname.replace(/^www\./, '');
  } catch {
    return link;
  }
}

export function CorpusReview() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [rootName, setRootName] = useState('');
  const [proposals, setProposals] = useState<CorpusProposal[]>([]);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query.trim().toLowerCase());
  const [activeFilter, setActiveFilter] = useState<PortfolioFilter>('all');
  const [sort, setSort] = useState<PortfolioSort>('status');
  const [page, setPage] = useState(0);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    fileInput.current?.setAttribute('webkitdirectory', '');
    fileInput.current?.setAttribute('directory', '');
  }, []);

  const loadResult = (result: { rootName: string; proposals: CorpusProposal[] }) => {
    setRootName(result.rootName);
    setProposals(result.proposals);
    setActiveId(result.proposals[0]?.id ?? null);
    setCheckedIds(new Set());
    setActiveFilter('all');
    setPage(0);
    setQuery('');
    setMessage(result.proposals.length
      ? `${result.proposals.length} private Projekte wurden lokal in editierbare Vorschläge übersetzt. Nichts wurde hochgeladen oder veröffentlicht.`
      : 'Kein Projekt mit README oder unterstütztem Projekt-Marker gefunden.');
  };

  const chooseFolder = async () => {
    const picker = directoryPicker();
    if (!picker) {
      fileInput.current?.click();
      return;
    }
    setBusy(true);
    setMessage('Projektnamen und README-Dateien werden lokal gelesen…');
    try {
      loadResult(await proposalsFromDirectoryHandle(await picker()));
    } catch (error) {
      if ((error as DOMException).name !== 'AbortError') setMessage(`Ordnerprüfung fehlgeschlagen: ${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const readFileSelection = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    setMessage('Projektnamen und README-Dateien werden lokal gelesen…');
    try {
      loadResult(await proposalsFromFileSelection(files));
    } catch (error) {
      setMessage(`Ordnerprüfung fehlgeschlagen: ${(error as Error).message}`);
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const updateProposal = (id: string, patch: ProposalPatch) => {
    setProposals((current) => current.map((proposal) => proposal.id === id ? { ...proposal, ...patch } : proposal));
  };

  const counts = useMemo(() => proposals.reduce<Record<PortfolioStatus, number>>((result, proposal) => {
    result[statusFor(proposal)] += 1;
    return result;
  }, { review: 0, ready: 0, incomplete: 0, approved: 0, private: 0 }), [proposals]);

  const filtered = useMemo(() => {
    const matches = proposals.filter((proposal) => {
      if (activeFilter !== 'all' && statusFor(proposal) !== activeFilter) return false;
      if (!deferredQuery) return true;
      return [proposal.title, proposal.folderName, proposal.folderPath, proposal.summary, proposal.source, proposal.responsible]
        .some((value) => value.toLowerCase().includes(deferredQuery));
    });
    return matches.sort((a, b) => {
      if (sort === 'folder') return a.folderName.localeCompare(b.folderName);
      if (sort === 'status') {
        const statusDifference = statusOrder[statusFor(a)] - statusOrder[statusFor(b)];
        if (statusDifference) return statusDifference;
      }
      return (a.title || a.folderName).localeCompare(b.title || b.folderName);
    });
  }, [activeFilter, deferredQuery, proposals, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const activeProposal = proposals.find((proposal) => proposal.id === activeId) ?? null;
  const approved = proposals.filter((proposal) => proposal.selectedForPublication);
  const visibleChecked = visible.length > 0 && visible.every((proposal) => checkedIds.has(proposal.id));

  useEffect(() => {
    if (page >= pageCount) setPage(pageCount - 1);
  }, [page, pageCount]);

  useEffect(() => {
    if (!filtered.length) {
      setActiveId(null);
      return;
    }
    if (!activeId || !filtered.some((proposal) => proposal.id === activeId)) setActiveId(filtered[0].id);
  }, [activeId, filtered]);

  const selectNext = () => {
    if (!activeProposal || !filtered.length) return;
    const index = filtered.findIndex((proposal) => proposal.id === activeProposal.id);
    const next = filtered[Math.min(filtered.length - 1, Math.max(0, index + 1))];
    if (next) {
      setActiveId(next.id);
      setPage(Math.floor(filtered.findIndex((proposal) => proposal.id === next.id) / PAGE_SIZE));
    }
  };

  const markCheckedPrivate = () => {
    if (!checkedIds.size) return;
    setProposals((current) => current.map((proposal) => checkedIds.has(proposal.id)
      ? { ...proposal, visibility: 'private_draft', selectedForPublication: false }
      : proposal));
    setMessage(`${checkedIds.size} Projekt${checkedIds.size === 1 ? '' : 'e'} bleiben privat. Es wurde nichts veröffentlicht.`);
    setCheckedIds(new Set());
  };

  const exportManifest = () => {
    const manifest = {
      format: 'idea-map-corpus-review-v1',
      generatedAt: new Date().toISOString(),
      rootLabel: rootName,
      readOnlyScan: true,
      publicationPerformed: false,
      proposals: approved.map((proposal) => ({
        workspace: { folderName: proposal.folderName, folderPath: proposal.folderPath, private: true },
        publication: {
          title: proposal.title.trim(),
          summary: proposal.summary.trim(),
          source: proposal.source.trim(),
          link: proposal.link.trim(),
          responsible: proposal.responsible.trim(),
          responsibility: proposal.responsibility,
        },
        approvedForPublicationReview: true,
      })),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `idea-map-review-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    setMessage(`${approved.length} freigegebene${approved.length === 1 ? 'r Vorschlag' : ' Vorschläge'} lokal exportiert. Es wurde keine Veröffentlichung angefragt.`);
  };

  const filterItems: Array<{ id: PortfolioFilter; label: string; count: number }> = [
    { id: 'all', label: 'Alle', count: proposals.length },
    { id: 'review', label: 'Zu prüfen', count: counts.review },
    { id: 'ready', label: 'Bereit', count: counts.ready },
    { id: 'incomplete', label: 'Unvollständig', count: counts.incomplete },
    { id: 'approved', label: 'Freigegeben', count: counts.approved },
    { id: 'private', label: 'Privat', count: counts.private },
  ];

  return (
    <section className="portfolio-workspace" aria-labelledby="portfolio-heading">
      <input
        ref={fileInput}
        className="corpus-file-input"
        type="file"
        multiple
        aria-label="Project folder files"
        onChange={(event) => void readFileSelection([...(event.currentTarget.files ?? [])])}
      />

      <div className="portfolio-privacy-bar">
        <span><LockKeyhole aria-hidden="true" />Bleibt auf diesem Gerät <i aria-hidden="true">·</i> Nichts hochgeladen</span>
        <span className="portfolio-root" title={rootName}>{rootName ? `Ordner: ${rootName}` : 'Noch kein Ordner gewählt'}</span>
        <button type="button" disabled={!approved.length} onClick={exportManifest}>
          <Download aria-hidden="true" />Manifest exportieren <b>{approved.length}</b>
        </button>
      </div>

      {message ? <p className="portfolio-message" role="status">{message}</p> : null}

      <div className="portfolio-layout">
        <aside className="portfolio-sidebar" aria-label="Portfolio-Ansichten">
          <div className="portfolio-title">
            <span>Portfolio Command Center</span>
            <h1 id="portfolio-heading">Portfolio</h1>
            <p>{proposals.length} Projekte</p>
          </div>
          <button className="portfolio-scan" type="button" disabled={busy} onClick={() => void chooseFolder()}>
            <FolderOpen aria-hidden="true" />{busy ? 'Ordner wird gelesen…' : 'Ordner scannen'}
          </button>
          <label className="portfolio-search">
            <Search aria-hidden="true" />
            <span className="sr-only">Portfolio durchsuchen</span>
            <input value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} placeholder="Projekte suchen…" />
            {query ? <button type="button" onClick={() => setQuery('')} aria-label="Suche löschen"><X aria-hidden="true" /></button> : null}
          </label>
          <div className="portfolio-saved-views">
            <span><ListFilter aria-hidden="true" />Gespeicherte Ansichten</span>
            {filterItems.map((item) => (
              <button
                type="button"
                className={activeFilter === item.id ? 'active' : ''}
                aria-pressed={activeFilter === item.id}
                key={item.id}
                onClick={() => { setActiveFilter(item.id); setPage(0); }}
              >
                <span><i className={`portfolio-status-dot ${item.id}`} aria-hidden="true" />{item.label}</span><b>{item.count}</b>
              </button>
            ))}
          </div>
          <div className="portfolio-sidebar-note">
            <ShieldCheck aria-hidden="true" />
            <p><b>Private Quelle, öffentlicher Vorschlag.</b> Ordnernamen und Pfade verlassen diesen Browser nicht.</p>
          </div>
        </aside>

        <section className="portfolio-list-pane" aria-label="Projektvorschläge">
          <div className="portfolio-list-toolbar">
            <span>{checkedIds.size} ausgewählt</span>
            {checkedIds.size ? (
              <>
                <button type="button" onClick={markCheckedPrivate}><LockKeyhole aria-hidden="true" />Auswahl privat lassen</button>
                <button type="button" onClick={() => setCheckedIds(new Set())}>Auswahl aufheben</button>
              </>
            ) : null}
            <label>
              <ArrowDownAZ aria-hidden="true" />
              <span className="sr-only">Sortierung</span>
              <select value={sort} onChange={(event) => setSort(event.target.value as PortfolioSort)}>
                <option value="status">Nach Status</option>
                <option value="title">Nach Titel</option>
                <option value="folder">Nach Ordner</option>
              </select>
            </label>
          </div>

          {proposals.length ? (
            <>
              <div className="portfolio-table" role="table" aria-rowcount={filtered.length}>
                <div className="portfolio-table-head" role="row">
                  <span role="columnheader">
                    <input
                      type="checkbox"
                      aria-label="Sichtbare Projekte auswählen"
                      checked={visibleChecked}
                      onChange={(event) => setCheckedIds((current) => {
                        const next = new Set(current);
                        visible.forEach((proposal) => event.target.checked ? next.add(proposal.id) : next.delete(proposal.id));
                        return next;
                      })}
                    />
                  </span>
                  <span role="columnheader">Projektvorschlag</span>
                  <span role="columnheader">Privater Ordner</span>
                  <span role="columnheader">Status</span>
                  <span role="columnheader">Quelle</span>
                </div>
                <div className="portfolio-table-body">
                  {visible.map((proposal) => {
                    const status = statusFor(proposal);
                    return (
                      <div className={`portfolio-row${activeId === proposal.id ? ' active' : ''}`} role="row" key={proposal.id}>
                        <span role="cell">
                          <input
                            type="checkbox"
                            aria-label={`${proposal.title || proposal.folderName} auswählen`}
                            checked={checkedIds.has(proposal.id)}
                            onChange={(event) => setCheckedIds((current) => {
                              const next = new Set(current);
                              event.target.checked ? next.add(proposal.id) : next.delete(proposal.id);
                              return next;
                            })}
                          />
                        </span>
                        <span role="cell" className="portfolio-row-project">
                          <button type="button" onClick={() => setActiveId(proposal.id)}>
                            <span className="portfolio-project-icon"><AppWindow aria-hidden="true" /></span>
                            <span><b>{proposal.title || 'Ohne öffentlichen Titel'}</b><em>{proposal.summary || 'Noch keine Kurzbeschreibung'}</em></span>
                            {proposal.warnings.length ? <AlertTriangle aria-label="Hinweise vorhanden" /> : null}
                          </button>
                        </span>
                        <code role="cell" title={proposal.folderPath}>{proposal.folderName}/</code>
                        <span role="cell"><i className={`portfolio-status ${status}`}>{statusLabel(status)}</i></span>
                        <span role="cell" title={proposal.link || 'Kein öffentlicher Link'}>{proposal.link ? <Link2 aria-hidden="true" /> : <Link2Off aria-hidden="true" />}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="portfolio-pagination">
                <span>{filtered.length ? `${page * PAGE_SIZE + 1}–${Math.min((page + 1) * PAGE_SIZE, filtered.length)} von ${filtered.length}` : '0 Ergebnisse'}</span>
                <nav aria-label="Portfolio-Seiten">
                  <button type="button" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))} aria-label="Vorherige Seite"><ChevronLeft aria-hidden="true" /></button>
                  <b>{page + 1}</b><span>von {pageCount}</span>
                  <button type="button" disabled={page + 1 >= pageCount} onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))} aria-label="Nächste Seite"><ChevronRight aria-hidden="true" /></button>
                </nav>
              </div>
            </>
          ) : (
            <div className="portfolio-empty">
              <FolderOpen aria-hidden="true" />
              <span>Lokaler Portfolio-Scan</span>
              <h2>Bring Ordnung in deine Projekte.</h2>
              <p>Wähle einen Projekte-Ordner. Idea Map liest nur begrenzte Projekt-Metadaten im Browser und erstellt daraus editierbare Vorschläge.</p>
              <button type="button" disabled={busy} onClick={() => void chooseFolder()}>{busy ? 'Ordner wird gelesen…' : 'Projekte-Ordner wählen'}</button>
            </div>
          )}
        </section>

        <aside className="portfolio-inspector" aria-label="Ausgewähltes Projekt">
          {activeProposal ? (
            <>
              <header>
                <span className="portfolio-project-icon large"><AppWindow aria-hidden="true" /></span>
                <div><h2>{activeProposal.title || activeProposal.folderName}</h2><p>Vorschlag für die öffentliche Darstellung</p></div>
                <i className={`portfolio-status ${statusFor(activeProposal)}`}>{statusLabel(statusFor(activeProposal))}</i>
              </header>

              <div className="portfolio-inspector-scroll">
                <section className="portfolio-public-fields" aria-labelledby="public-proposal-heading">
                  <span id="public-proposal-heading">Öffentlicher Vorschlag</span>
                  <label>
                    <b>Öffentlicher Titel <em>{activeProposal.titleSource.replaceAll('_', ' ')}</em></b>
                    <input maxLength={160} value={activeProposal.title} onChange={(event) => updateProposal(activeProposal.id, { title: event.target.value, selectedForPublication: false })} />
                  </label>
                  <label>
                    <b>Kurzbeschreibung (öffentlich) <em>{activeProposal.summarySource.replaceAll('_', ' ')}</em></b>
                    <textarea maxLength={600} value={activeProposal.summary} onChange={(event) => updateProposal(activeProposal.id, { summary: event.target.value, selectedForPublication: false })} />
                    <small>{activeProposal.summary.length} / 600</small>
                  </label>
                  <label>
                    <b>Kanonischer öffentlicher Link</b>
                    <input inputMode="url" placeholder="https://projekt.example/" value={activeProposal.link} onChange={(event) => updateProposal(activeProposal.id, { link: event.target.value, selectedForPublication: false })} />
                  </label>
                  {activeProposal.linkCandidates.length ? (
                    <div className="portfolio-link-candidates">
                      <span>Im README gefunden – bitte prüfen</span>
                      <div>{activeProposal.linkCandidates.map((link) => (
                        <button type="button" key={link} title={link} onClick={() => updateProposal(activeProposal.id, { link, selectedForPublication: false })}>{sourceHostname(link)}</button>
                      ))}</div>
                    </div>
                  ) : null}
                  <div className="portfolio-field-grid">
                    <label>
                      <b>Quelle / Provenienz</b>
                      <input maxLength={300} placeholder="Offizielle Projektwebsite" value={activeProposal.source} onChange={(event) => updateProposal(activeProposal.id, { source: event.target.value, selectedForPublication: false })} />
                    </label>
                    <label>
                      <b>Verantwortlich</b>
                      <input maxLength={160} placeholder="Person oder Organisation" value={activeProposal.responsible} onChange={(event) => updateProposal(activeProposal.id, { responsible: event.target.value, selectedForPublication: false })} />
                    </label>
                  </div>
                  <div className="portfolio-field-grid">
                    <label>
                      <b>Bezug zum Projekt</b>
                      <select value={activeProposal.responsibility} onChange={(event) => updateProposal(activeProposal.id, { responsibility: event.target.value as CorpusProposal['responsibility'], selectedForPublication: false })}>
                        <option value="unknown">Nicht bestätigt</option>
                        <option value="owner_controlled">Ich kontrolliere dieses Projekt</option>
                        <option value="source_attributed">Aus Quelle zugeordnet</option>
                        <option value="third_party">Projekt einer dritten Partei</option>
                      </select>
                    </label>
                    <label>
                      <b>Prüfabsicht</b>
                      <select value={activeProposal.visibility} onChange={(event) => updateProposal(activeProposal.id, { visibility: event.target.value as CorpusProposal['visibility'], selectedForPublication: false })}>
                        <option value="public_source">Für Veröffentlichung prüfen</option>
                        <option value="private_draft">Privat lassen</option>
                      </select>
                    </label>
                  </div>
                </section>

                <section className="portfolio-private-evidence" aria-labelledby="private-evidence-heading">
                  <span id="private-evidence-heading">Private Ordner-Evidenz (lokal)</span>
                  <dl>
                    <div><dt><FolderOpen aria-hidden="true" />Ordner</dt><dd>{activeProposal.folderName}/</dd></div>
                    <div><dt><FileText aria-hidden="true" />README</dt><dd>{activeProposal.readmeFile ?? 'Nicht gefunden'}</dd></div>
                    <div><dt><ListFilter aria-hidden="true" />Erkannt durch</dt><dd>{activeProposal.detectedBy.replaceAll('_', ' ')}</dd></div>
                    <div><dt><UserRound aria-hidden="true" />Pfad</dt><dd title={activeProposal.folderPath}>{activeProposal.folderPath}</dd></div>
                  </dl>
                  {activeProposal.warnings.length ? <p><AlertTriangle aria-hidden="true" />{activeProposal.warnings.join(' ')}</p> : null}
                </section>

                {missingPublicationFields(activeProposal).length ? (
                  <div className="portfolio-readiness warning"><AlertTriangle aria-hidden="true" /><span><b>Noch nicht freigabebereit</b>Fehlt: {missingPublicationFields(activeProposal).map((item) => missingLabels[item] ?? item).join(', ')}.</span></div>
                ) : (
                  <div className="portfolio-readiness ready"><CheckCircle2 aria-hidden="true" /><span><b>Bereit für deine Entscheidung</b>Alle Mindestangaben sind vorhanden. Es wird trotzdem nichts automatisch veröffentlicht.</span></div>
                )}
              </div>

              <footer>
                <p><LockKeyhole aria-hidden="true" />Deine Entscheidung bleibt lokal.</p>
                <div>
                  <button type="button" onClick={() => updateProposal(activeProposal.id, { visibility: 'private_draft', selectedForPublication: false })}><LockKeyhole aria-hidden="true" />Privat lassen</button>
                  <button type="button" onClick={selectNext}><Clock3 aria-hidden="true" />Später</button>
                  {activeProposal.selectedForPublication ? (
                    <button type="button" className="portfolio-undo" onClick={() => updateProposal(activeProposal.id, { selectedForPublication: false })}><Undo2 aria-hidden="true" />Freigabe zurücknehmen</button>
                  ) : (
                    <button
                      type="button"
                      className="portfolio-approve"
                      disabled={missingPublicationFields(activeProposal).length > 0}
                      onClick={() => {
                        updateProposal(activeProposal.id, { selectedForPublication: true });
                        setMessage(`„${activeProposal.title}“ wurde nur für den lokalen Review freigegeben.`);
                      }}
                    ><Check aria-hidden="true" />Vorschlag freigeben</button>
                  )}
                </div>
              </footer>
            </>
          ) : (
            <div className="portfolio-inspector-empty"><AppWindow aria-hidden="true" /><p>Wähle links ein Projekt aus, um den öffentlichen Vorschlag zu bearbeiten.</p></div>
          )}
        </aside>
      </div>
    </section>
  );
}
