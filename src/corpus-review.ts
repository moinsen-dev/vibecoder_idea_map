export const CORPUS_README_LIMIT_BYTES = 128 * 1024;
export const CORPUS_METADATA_LIMIT_BYTES = 32 * 1024;
export const CORPUS_WORKSPACE_LIMIT = 1000;

const README_NAMES = new Set(['readme.md', 'readme.markdown', 'readme.txt', 'readme']);
const PROJECT_MARKERS = new Set([
  'package.json', 'pyproject.toml', 'pubspec.yaml', 'cargo.toml',
  'package.swift', 'go.mod', 'composer.json',
]);
const IGNORED_DIRECTORIES = new Set([
  '.cache', '.next', '.turbo', '.venv', 'build', 'coverage', 'deriveddata',
  'dist', 'node_modules', 'pods', 'target', 'vendor', 'venv',
]);

type ProposalOrigin = 'metadata' | 'readme_heading' | 'package_metadata' | 'folder_humanized';
type SummaryOrigin = 'metadata' | 'readme' | 'package_metadata' | 'none';
type WorkspaceDetection = 'metadata' | 'git_repository' | 'project_manifest' | 'readme';

export type CorpusWorkspaceSource = {
  folderName: string;
  folderPath: string;
  detectedBy: WorkspaceDetection;
  readmeFile: string | null;
  readmeText: string;
  metadataText?: string;
  packageText?: string;
};

export type CorpusProposal = {
  id: string;
  folderName: string;
  folderPath: string;
  detectedBy: WorkspaceDetection;
  readmeFile: string | null;
  title: string;
  titleSource: ProposalOrigin;
  summary: string;
  summarySource: SummaryOrigin;
  source: string;
  link: string;
  responsible: string;
  responsibility: 'owner_controlled' | 'source_attributed' | 'third_party' | 'unknown';
  visibility: 'public_source' | 'private_draft';
  linkCandidates: string[];
  selectedForPublication: boolean;
  publicationPerformed: false;
  warnings: string[];
};

type CorpusMetadata = {
  name?: string;
  summary?: string;
  source?: string;
  link?: string;
  responsible?: string;
  responsibility?: CorpusProposal['responsibility'];
  visibility?: CorpusProposal['visibility'];
};

type LocalFileHandle = { kind: 'file'; name: string; getFile(): Promise<File> };
type LocalDirectoryHandle = {
  kind: 'directory';
  name: string;
  values(): AsyncIterableIterator<LocalFileHandle | LocalDirectoryHandle>;
};

function cleanValue(value: unknown, maximum: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const cleaned = value.trim().replace(/\s+/g, ' ');
  return cleaned && cleaned.length <= maximum ? cleaned : undefined;
}

function humanizeFolderName(value: string): string {
  const spaced = value.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return spaced.replace(/(^|\s)([a-z])/g, (_match, lead: string, letter: string) => `${lead}${letter.toUpperCase()}`);
}

function parseMetadata(text: string | undefined, warnings: string[]): CorpusMetadata {
  if (!text) return {};
  try {
    const input = JSON.parse(text) as Record<string, unknown>;
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('expected one JSON object');
    const responsibility = ['owner_controlled', 'source_attributed', 'third_party', 'unknown']
      .includes(String(input.responsibility))
      ? input.responsibility as CorpusMetadata['responsibility']
      : undefined;
    const visibility = ['public_source', 'private_draft'].includes(String(input.visibility))
      ? input.visibility as CorpusMetadata['visibility']
      : undefined;
    return {
      name: cleanValue(input.name, 160),
      summary: cleanValue(input.summary, 600),
      source: cleanValue(input.source, 300),
      link: cleanValue(input.link, 2048),
      responsible: cleanValue(input.responsible, 160),
      responsibility,
      visibility,
    };
  } catch (error) {
    warnings.push(`idea-map.json was ignored: ${(error as Error).message}`);
    return {};
  }
}

function parsePackage(text: string | undefined): { name?: string; summary?: string } {
  if (!text) return {};
  try {
    const input = JSON.parse(text) as Record<string, unknown>;
    const packageName = cleanValue(input.name, 160)?.replace(/^@[^/]+\//, '');
    return {
      ...(packageName ? { name: humanizeFolderName(packageName) } : {}),
      ...(cleanValue(input.description, 600) ? { summary: cleanValue(input.description, 600) } : {}),
    };
  } catch {
    return {};
  }
}

function readmeProposal(text: string): { heading: string; summary: string } {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  let inFence = false;
  let heading = '';
  const prose: string[] = [];
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (/^(```|~~~)/.test(trimmed)) {
      inFence = !inFence;
      continue;
    }
    if (inFence || !trimmed || /^<!--/.test(trimmed) || /^!\[/.test(trimmed)) continue;
    if (!heading) {
      const match = trimmed.match(/^#\s+(.+)$/);
      if (match) heading = match[1].replace(/[*_`]/g, '').trim();
    }
    if (/^#{1,6}\s/.test(trimmed) || /^[-*+]\s/.test(trimmed) || /^\|/.test(trimmed)) continue;
    const cleaned = trimmed
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/https?:\/\/[^\s<>"')\]]+/gi, '')
      .replace(/<[^>]+>/g, '')
      .replace(/[*_`>#]/g, '')
      .replace(/\s+/g, ' ')
      .replace(/\b(?:preview|demo|website):\s*$/i, '')
      .trim();
    if (cleaned) prose.push(cleaned);
    if (prose.join(' ').length >= 700) break;
  }
  return { heading, summary: prose.join(' ').slice(0, 600).trim() };
}

function normalizeCandidate(raw: string): string | null {
  try {
    const value = new URL(raw.replace(/[.,;:!?]+$/, ''));
    if (!['http:', 'https:'].includes(value.protocol) || value.username || value.password) return null;
    const host = value.hostname.toLowerCase();
    if (host === 'localhost' || host === '0.0.0.0' || host === '127.0.0.1' || host === '::1' || host.endsWith('.localhost')) return null;
    value.search = '';
    value.hash = '';
    return value.toString();
  } catch {
    return null;
  }
}

function linkCandidates(readme: string, explicitLink?: string): string[] {
  const links: string[] = [];
  const seen = new Set<string>();
  const add = (raw: string) => {
    const normalized = normalizeCandidate(raw);
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);
    links.push(normalized);
  };
  if (explicitLink) add(explicitLink);
  for (const match of readme.matchAll(/https?:\/\/[^\s<>"')\]]+/gi)) {
    add(match[0]);
    if (links.length >= 5) break;
  }
  return links.slice(0, 5);
}

function stableId(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `folder-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export function buildCorpusProposals(sources: CorpusWorkspaceSource[]): CorpusProposal[] {
  return sources.map((workspace) => {
    const warnings: string[] = [];
    const metadata = parseMetadata(workspace.metadataText, warnings);
    const packageMetadata = parsePackage(workspace.packageText);
    const readme = readmeProposal(workspace.readmeText);
    const title = metadata.name || readme.heading || packageMetadata.name || humanizeFolderName(workspace.folderName);
    const titleSource: ProposalOrigin = metadata.name
      ? 'metadata'
      : readme.heading
        ? 'readme_heading'
        : packageMetadata.name
          ? 'package_metadata'
          : 'folder_humanized';
    const summary = metadata.summary || readme.summary || packageMetadata.summary || '';
    const summarySource: SummaryOrigin = metadata.summary
      ? 'metadata'
      : readme.summary
        ? 'readme'
        : packageMetadata.summary
          ? 'package_metadata'
          : 'none';
    if (!workspace.readmeFile) warnings.push('No root README was found. Review this proposal carefully.');
    if (!summary) warnings.push('No usable public summary was found.');
    return {
      id: stableId(workspace.folderPath),
      folderName: workspace.folderName,
      folderPath: workspace.folderPath,
      detectedBy: workspace.detectedBy,
      readmeFile: workspace.readmeFile,
      title,
      titleSource,
      summary,
      summarySource,
      source: metadata.source ?? '',
      link: normalizeCandidate(metadata.link ?? '') ?? '',
      responsible: metadata.responsible ?? '',
      responsibility: metadata.responsibility ?? 'unknown',
      visibility: metadata.visibility ?? 'public_source',
      linkCandidates: linkCandidates(workspace.readmeText, metadata.link),
      selectedForPublication: false,
      publicationPerformed: false as const,
      warnings,
    };
  }).sort((left, right) => left.title.localeCompare(right.title));
}

function relevantName(name: string): boolean {
  const lower = name.toLowerCase();
  return README_NAMES.has(lower) || lower === 'idea-map.json' || lower === 'package.json';
}

async function boundedFileText(file: File, limit: number): Promise<string> {
  return file.slice(0, limit).text();
}

export async function proposalsFromFileSelection(files: File[]): Promise<{ rootName: string; proposals: CorpusProposal[] }> {
  const paths = files.map((file) => (file.webkitRelativePath || file.name).split('/').filter(Boolean));
  const commonRoot = paths.length && paths.every((parts) => parts.length > 1 && parts[0] === paths[0][0])
    ? paths[0][0]
    : 'Selected folder';
  const entries = files.map((file, index) => ({ file, parts: commonRoot === 'Selected folder' ? paths[index] : paths[index].slice(1) }));
  const rootIsWorkspace = entries.some(({ parts }) => parts.length === 1 && relevantName(parts[0]));
  const grouped = new Map<string, { folderPath: string; files: Map<string, File> }>();
  for (const entry of entries) {
    const parts = entry.parts;
    const direct = rootIsWorkspace ? parts.length === 1 : parts.length === 2;
    if (!direct || !relevantName(parts.at(-1) ?? '')) continue;
    const folderName = rootIsWorkspace ? commonRoot : parts[0];
    const group = grouped.get(folderName) ?? { folderPath: folderName, files: new Map<string, File>() };
    group.files.set((parts.at(-1) ?? '').toLowerCase(), entry.file);
    grouped.set(folderName, group);
    if (grouped.size >= CORPUS_WORKSPACE_LIMIT) break;
  }
  const sources = await Promise.all([...grouped].map(async ([folderName, group]) => {
    const readmeEntry = [...group.files].find(([name]) => README_NAMES.has(name));
    const metadataFile = group.files.get('idea-map.json');
    const packageFile = group.files.get('package.json');
    return {
      folderName,
      folderPath: group.folderPath,
      detectedBy: metadataFile ? 'metadata' as const : packageFile ? 'project_manifest' as const : 'readme' as const,
      readmeFile: readmeEntry ? `${group.folderPath}/${readmeEntry[1].name}` : null,
      readmeText: readmeEntry ? await boundedFileText(readmeEntry[1], CORPUS_README_LIMIT_BYTES) : '',
      ...(metadataFile ? { metadataText: await boundedFileText(metadataFile, CORPUS_METADATA_LIMIT_BYTES) } : {}),
      ...(packageFile ? { packageText: await boundedFileText(packageFile, CORPUS_METADATA_LIMIT_BYTES) } : {}),
    } satisfies CorpusWorkspaceSource;
  }));
  return { rootName: commonRoot, proposals: buildCorpusProposals(sources) };
}

async function directHandleSource(handle: LocalDirectoryHandle, folderPath: string): Promise<CorpusWorkspaceSource | null> {
  let detectedBy: WorkspaceDetection | null = null;
  let readme: LocalFileHandle | null = null;
  let metadata: LocalFileHandle | null = null;
  let packageFile: LocalFileHandle | null = null;
  for await (const entry of handle.values()) {
    const lower = entry.name.toLowerCase();
    if (lower === '.git' && entry.kind === 'directory') detectedBy = detectedBy ?? 'git_repository';
    if (entry.kind !== 'file') continue;
    if (README_NAMES.has(lower)) readme = readme ?? entry;
    if (lower === 'idea-map.json') {
      metadata = entry;
      detectedBy = 'metadata';
    }
    if (lower === 'package.json') packageFile = entry;
    if (PROJECT_MARKERS.has(lower)) detectedBy = detectedBy ?? 'project_manifest';
  }
  detectedBy = detectedBy ?? (readme ? 'readme' : null);
  if (!detectedBy) return null;
  const readmeFile = readme ? await readme.getFile() : null;
  const metadataFile = metadata ? await metadata.getFile() : null;
  const packageData = packageFile ? await packageFile.getFile() : null;
  return {
    folderName: handle.name,
    folderPath,
    detectedBy,
    readmeFile: readmeFile ? `${folderPath}/${readmeFile.name}` : null,
    readmeText: readmeFile ? await boundedFileText(readmeFile, CORPUS_README_LIMIT_BYTES) : '',
    ...(metadataFile ? { metadataText: await boundedFileText(metadataFile, CORPUS_METADATA_LIMIT_BYTES) } : {}),
    ...(packageData ? { packageText: await boundedFileText(packageData, CORPUS_METADATA_LIMIT_BYTES) } : {}),
  };
}

export async function proposalsFromDirectoryHandle(root: LocalDirectoryHandle): Promise<{ rootName: string; proposals: CorpusProposal[] }> {
  const direct = await directHandleSource(root, root.name);
  if (direct) return { rootName: root.name, proposals: buildCorpusProposals([direct]) };
  const sources: CorpusWorkspaceSource[] = [];
  const visit = async (directory: LocalDirectoryHandle, path: string, depth: number): Promise<void> => {
    if (sources.length >= CORPUS_WORKSPACE_LIMIT) return;
    const workspace = await directHandleSource(directory, path);
    if (workspace) {
      sources.push(workspace);
      return;
    }
    if (depth >= 5) return;
    for await (const entry of directory.values()) {
      if (entry.kind !== 'directory' || entry.name.startsWith('.') || IGNORED_DIRECTORIES.has(entry.name.toLowerCase())) continue;
      await visit(entry, `${path}/${entry.name}`, depth + 1);
    }
  };
  for await (const entry of root.values()) {
    if (entry.kind !== 'directory' || entry.name.startsWith('.') || IGNORED_DIRECTORIES.has(entry.name.toLowerCase())) continue;
    await visit(entry, entry.name, 1);
  }
  return { rootName: root.name, proposals: buildCorpusProposals(sources) };
}

export function directoryPicker(): (() => Promise<LocalDirectoryHandle>) | null {
  const picker = (window as Window & { showDirectoryPicker?: () => Promise<LocalDirectoryHandle> }).showDirectoryPicker;
  return picker ? picker.bind(window) : null;
}

export function missingPublicationFields(proposal: CorpusProposal): string[] {
  const missing: string[] = [];
  if (!proposal.title.trim()) missing.push('title');
  if (!proposal.summary.trim()) missing.push('summary');
  if (!proposal.source.trim()) missing.push('source');
  if (!normalizeCandidate(proposal.link)) missing.push('public link');
  if (!proposal.responsible.trim()) missing.push('responsible party');
  if (proposal.visibility === 'private_draft') missing.push('private draft');
  return missing;
}
