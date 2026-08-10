import {
  Check,
  Download,
  FileSearch,
  FolderOpen,
  LockKeyhole,
  Search,
  Undo2,
} from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  directoryPicker,
  missingPublicationFields,
  proposalsFromDirectoryHandle,
  proposalsFromFileSelection,
  type CorpusProposal,
} from '../corpus-review';

const PAGE_SIZE = 8;

type ProposalPatch = Partial<Pick<
  CorpusProposal,
  'title' | 'summary' | 'source' | 'link' | 'responsible' | 'responsibility' | 'visibility' | 'selectedForPublication'
>>;

interface ProposalRowProps {
  proposal: CorpusProposal;
  onChange: (id: string, patch: ProposalPatch) => void;
}

function ProposalRow({ proposal, onChange }: ProposalRowProps) {
  const missing = missingPublicationFields(proposal);
  const complete = missing.length === 0;
  const fieldId = (name: string) => `${proposal.id}-${name}`;
  return (
    <article className={`corpus-proposal${proposal.selectedForPublication ? ' approved' : ''}`}>
      <header>
        <div>
          <span><LockKeyhole aria-hidden="true" />Private folder</span>
          <code title={proposal.folderPath}>{proposal.folderName}</code>
        </div>
        <em>{proposal.selectedForPublication ? 'Approved locally' : 'Draft only'}</em>
      </header>

      <div className="corpus-fields">
        <label htmlFor={fieldId('title')}>
          <span>Suggested public title <em>{proposal.titleSource.replaceAll('_', ' ')}</em></span>
          <input
            id={fieldId('title')}
            maxLength={160}
            value={proposal.title}
            onChange={(event) => onChange(proposal.id, { title: event.target.value, selectedForPublication: false })}
          />
        </label>
        <label htmlFor={fieldId('summary')}>
          <span>Suggested public summary <em>{proposal.summarySource.replaceAll('_', ' ')}</em></span>
          <textarea
            id={fieldId('summary')}
            maxLength={600}
            value={proposal.summary}
            onChange={(event) => onChange(proposal.id, { summary: event.target.value, selectedForPublication: false })}
          />
        </label>
        <label htmlFor={fieldId('link')}>
          <span>Canonical public link</span>
          <input
            id={fieldId('link')}
            inputMode="url"
            placeholder="https://project.example/"
            value={proposal.link}
            onChange={(event) => onChange(proposal.id, { link: event.target.value, selectedForPublication: false })}
          />
        </label>
        {proposal.linkCandidates.length ? (
          <div className="corpus-link-candidates" aria-label={`Possible public links for ${proposal.title}`}>
            <span>README suggestions — check before using</span>
            <div>{proposal.linkCandidates.map((link) => (
              <button type="button" key={link} title={link} onClick={() => onChange(proposal.id, { link, selectedForPublication: false })}>
                {new URL(link).hostname.replace(/^www\./, '')}
              </button>
            ))}</div>
          </div>
        ) : null}
        <div className="corpus-field-grid">
          <label htmlFor={fieldId('source')}>
            <span>Source / provenance</span>
            <input
              id={fieldId('source')}
              maxLength={300}
              placeholder="Official project website"
              value={proposal.source}
              onChange={(event) => onChange(proposal.id, { source: event.target.value, selectedForPublication: false })}
            />
          </label>
          <label htmlFor={fieldId('responsible')}>
            <span>Responsible person or organisation</span>
            <input
              id={fieldId('responsible')}
              maxLength={160}
              placeholder="Name or organisation"
              value={proposal.responsible}
              onChange={(event) => onChange(proposal.id, { responsible: event.target.value, selectedForPublication: false })}
            />
          </label>
        </div>
        <div className="corpus-field-grid compact">
          <label htmlFor={fieldId('responsibility')}>
            <span>Relationship to project</span>
            <select
              id={fieldId('responsibility')}
              value={proposal.responsibility}
              onChange={(event) => onChange(proposal.id, {
                responsibility: event.target.value as CorpusProposal['responsibility'],
                selectedForPublication: false,
              })}
            >
              <option value="unknown">Not confirmed</option>
              <option value="owner_controlled">I control this project</option>
              <option value="source_attributed">Source-attributed</option>
              <option value="third_party">Third-party project</option>
            </select>
          </label>
          <label htmlFor={fieldId('visibility')}>
            <span>Review intent</span>
            <select
              id={fieldId('visibility')}
              value={proposal.visibility}
              onChange={(event) => onChange(proposal.id, {
                visibility: event.target.value as CorpusProposal['visibility'],
                selectedForPublication: false,
              })}
            >
              <option value="public_source">Consider for publication</option>
              <option value="private_draft">Keep private</option>
            </select>
          </label>
        </div>
      </div>

      {proposal.warnings.length ? <p className="corpus-warning">{proposal.warnings.join(' ')}</p> : null}
      <footer>
        <p>{complete
          ? 'All minimum fields are present. Your approval is still required.'
          : `Still needed: ${missing.join(', ')}.`}</p>
        {proposal.selectedForPublication ? (
          <button type="button" className="corpus-reset" onClick={() => onChange(proposal.id, { selectedForPublication: false })}>
            <Undo2 aria-hidden="true" />Undo approval
          </button>
        ) : (
          <button
            type="button"
            className="corpus-approve"
            disabled={!complete}
            onClick={() => onChange(proposal.id, { selectedForPublication: true })}
          >
            <Check aria-hidden="true" />Approve this proposal
          </button>
        )}
      </footer>
    </article>
  );
}

export function CorpusReview() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [rootName, setRootName] = useState('');
  const [proposals, setProposals] = useState<CorpusProposal[]>([]);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query.trim().toLowerCase());
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    fileInput.current?.setAttribute('webkitdirectory', '');
    fileInput.current?.setAttribute('directory', '');
  }, []);

  const loadResult = (result: { rootName: string; proposals: CorpusProposal[] }) => {
    setRootName(result.rootName);
    setProposals(result.proposals);
    setPage(0);
    setQuery('');
    setMessage(result.proposals.length
      ? `${result.proposals.length} private workspaces turned into editable proposals. Nothing was uploaded or published.`
      : 'No project root with a README or supported project marker was found.');
  };

  const chooseFolder = async () => {
    const picker = directoryPicker();
    if (!picker) {
      fileInput.current?.click();
      return;
    }
    setBusy(true);
    setMessage('Reading project names and root README files locally…');
    try {
      loadResult(await proposalsFromDirectoryHandle(await picker()));
    } catch (error) {
      if ((error as DOMException).name !== 'AbortError') setMessage(`Folder review failed: ${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const readFileSelection = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    setMessage('Reading project names and root README files locally…');
    try {
      loadResult(await proposalsFromFileSelection(files));
    } catch (error) {
      setMessage(`Folder review failed: ${(error as Error).message}`);
    } finally {
      setBusy(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const updateProposal = (id: string, patch: ProposalPatch) => {
    setProposals((current) => current.map((proposal) => proposal.id === id ? { ...proposal, ...patch } : proposal));
  };

  const filtered = useMemo(() => deferredQuery
    ? proposals.filter((proposal) => [proposal.title, proposal.folderName, proposal.summary]
      .some((value) => value.toLowerCase().includes(deferredQuery)))
    : proposals, [deferredQuery, proposals]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const visible = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const selected = proposals.filter((proposal) => proposal.selectedForPublication);

  useEffect(() => {
    if (page >= pageCount) setPage(pageCount - 1);
  }, [page, pageCount]);

  const exportManifest = () => {
    const manifest = {
      format: 'idea-map-corpus-review-v1',
      generatedAt: new Date().toISOString(),
      rootLabel: rootName,
      readOnlyScan: true,
      publicationPerformed: false,
      proposals: selected.map((proposal) => ({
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
    setMessage(`Exported ${selected.length} approved proposal${selected.length === 1 ? '' : 's'}. No publication request was sent.`);
  };

  return (
    <section className="corpus-review" aria-labelledby="corpus-review-heading">
      <header>
        <div>
          <span><FileSearch aria-hidden="true" />Local portfolio review</span>
          <h3 id="corpus-review-heading">Folder → public proposal</h3>
        </div>
        <em>{selected.length} approved</em>
      </header>
      <p className="corpus-intro">
        Folder names and README contents stay in this browser. Idea Map drafts a public title and summary; you edit the proposal and approve projects one by one.
      </p>
      <div className="corpus-privacy-note"><LockKeyhole aria-hidden="true" /><span>No folder content is uploaded. Approval creates only a local review manifest — it does not publish.</span></div>
      <input
        ref={fileInput}
        className="corpus-file-input"
        type="file"
        multiple
        aria-label="Project folder files"
        onChange={(event) => void readFileSelection([...(event.currentTarget.files ?? [])])}
      />
      <div className="corpus-toolbar">
        <button type="button" className="corpus-choose" disabled={busy} onClick={() => void chooseFolder()}>
          <FolderOpen aria-hidden="true" />{busy ? 'Reading folder…' : proposals.length ? 'Choose another folder' : 'Choose projects folder'}
        </button>
        {proposals.length ? (
          <label>
            <Search aria-hidden="true" />
            <span className="sr-only">Search folder proposals</span>
            <input value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} placeholder="Search proposals…" />
          </label>
        ) : null}
      </div>
      {message ? <p className="corpus-message" role="status">{message}</p> : null}

      {proposals.length ? (
        <>
          <div className="corpus-summary" aria-label="Folder review summary">
            <span><b>{proposals.length}</b> workspaces</span>
            <span><b>{proposals.filter((proposal) => proposal.summary.trim()).length}</b> with a draft</span>
            <span><b>{selected.length}</b> approved locally</span>
          </div>
          <div className="corpus-proposals">
            {visible.map((proposal) => <ProposalRow key={proposal.id} proposal={proposal} onChange={updateProposal} />)}
          </div>
          <div className="corpus-pagination">
            <button type="button" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>Previous</button>
            <span>Page {page + 1} of {pageCount} · {filtered.length} results</span>
            <button type="button" disabled={page + 1 >= pageCount} onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))}>Next</button>
          </div>
          <button type="button" className="corpus-export" disabled={!selected.length} onClick={exportManifest}>
            <Download aria-hidden="true" />Export {selected.length || ''} approved proposal{selected.length === 1 ? '' : 's'}
          </button>
        </>
      ) : null}
    </section>
  );
}
