import { createHash } from 'node:crypto';
import {
  closeSync,
  lstatSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  realpathSync,
  type Dirent,
} from 'node:fs';
import { basename, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizePublicUrl } from './url-policy.js';

const README_LIMIT_BYTES = 128 * 1024;
const METADATA_LIMIT_BYTES = 32 * 1024;
const README_NAMES = ['readme.md', 'readme.markdown', 'readme.txt', 'readme'];
const PROJECT_MARKERS = [
  'package.json', 'pyproject.toml', 'pubspec.yaml', 'cargo.toml',
  'package.swift', 'go.mod', 'composer.json',
];
const IGNORED_DIRECTORIES = new Set([
  '.git', '.hg', '.svn', '.cache', '.next', '.turbo', '.venv',
  'build', 'coverage', 'deriveddata', 'dist', 'node_modules', 'pods',
  'target', 'vendor', 'venv',
]);

export type CorpusClassification = 'public_source' | 'private_draft' | 'duplicate' | 'needs_source';

type CorpusMetadata = {
  name?: string;
  summary?: string;
  source?: string;
  link?: string;
  responsible?: string;
  responsibility?: 'owner_controlled' | 'source_attributed' | 'third_party' | 'unknown';
  visibility?: 'public_source' | 'private_draft';
};

export type CorpusAuditRecord = {
  projectPath: string;
  workspace: {
    folderName: string;
    private: true;
    detectedBy: 'metadata' | 'git_repository' | 'project_manifest' | 'readme';
  };
  readmeFile: string | null;
  metadataFile: string | null;
  classification: CorpusClassification;
  readyForReview: boolean;
  readyForPublication: false;
  importKey: string;
  duplicateGroup: string | null;
  canonicalUrl: string | null;
  sourceHost: string | null;
  responsibility: NonNullable<CorpusMetadata['responsibility']>;
  missingFields: string[];
  errors: string[];
  warnings: string[];
  proposal: {
    title: string;
    titleSource: 'metadata' | 'readme_heading' | 'package_metadata' | 'folder_humanized';
    summary: string;
    summarySource: 'metadata' | 'readme' | 'package_metadata' | 'none';
    source: string | null;
    responsible: string | null;
    linkCandidates: string[];
  };
  review: {
    decision: 'unreviewed';
    selectedForPublication: false;
    publicationPerformed: false;
    blockers: string[];
  };
};

export type CorpusAuditReport = {
  format: 'idea-map-corpus-audit-v2';
  generatedAt: string;
  root: string;
  readOnly: true;
  networkUsed: false;
  publicationPerformed: false;
  limits: { maxDepth: number; maxProjects: number; readmeBytes: number; metadataBytes: number };
  summary: {
    discovered: number;
    publicSource: number;
    privateDraft: number;
    duplicate: number;
    needsSource: number;
    reviewableSuggestions: number;
    selectedForPublication: 0;
    truncatedByProjectLimit: boolean;
  };
  records: CorpusAuditRecord[];
};

type AuditOptions = { maxDepth?: number; maxProjects?: number; now?: Date };

function boundedText(path: string, limit: number): { text: string; truncated: boolean } {
  const descriptor = openSync(path, 'r');
  try {
    const buffer = Buffer.alloc(limit + 1);
    const count = readSync(descriptor, buffer, 0, buffer.length, 0);
    return {
      text: buffer.subarray(0, Math.min(count, limit)).toString('utf8'),
      truncated: count > limit,
    };
  } finally {
    closeSync(descriptor);
  }
}

function cleanValue(value: unknown, maximum: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const cleaned = value.trim().replace(/\s+/g, ' ');
  return cleaned && cleaned.length <= maximum ? cleaned : undefined;
}

function parseMetadata(path: string): { metadata: CorpusMetadata; errors: string[] } {
  try {
    const stat = lstatSync(path);
    if (stat.isSymbolicLink() || !stat.isFile()) {
      return { metadata: {}, errors: ['idea-map.json must be a regular file, not a symlink.'] };
    }
    const raw = boundedText(path, METADATA_LIMIT_BYTES);
    if (raw.truncated) return { metadata: {}, errors: [`idea-map.json exceeds ${METADATA_LIMIT_BYTES} bytes.`] };
    const value = JSON.parse(raw.text) as unknown;
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return { metadata: {}, errors: ['idea-map.json must contain one JSON object.'] };
    }
    const input = value as Record<string, unknown>;
    const responsibility = ['owner_controlled', 'source_attributed', 'third_party', 'unknown']
      .includes(String(input.responsibility))
      ? input.responsibility as CorpusMetadata['responsibility']
      : undefined;
    const visibility = ['public_source', 'private_draft'].includes(String(input.visibility))
      ? input.visibility as CorpusMetadata['visibility']
      : undefined;
    return {
      metadata: {
        name: cleanValue(input.name, 160),
        summary: cleanValue(input.summary, 600),
        source: cleanValue(input.source, 300),
        link: cleanValue(input.link, 2048),
        responsible: cleanValue(input.responsible, 160),
        responsibility,
        visibility,
      },
      errors: [],
    };
  } catch (error) {
    return { metadata: {}, errors: [`Could not parse idea-map.json: ${(error as Error).message}`] };
  }
}

function humanizeFolderName(value: string): string {
  const spaced = value
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return spaced.replace(/(^|\s)([a-z])/g, (_match, lead: string, letter: string) => `${lead}${letter.toUpperCase()}`);
}

function parsePackageMetadata(directory: string): { name?: string; summary?: string } {
  const path = resolve(directory, 'package.json');
  try {
    const stat = lstatSync(path);
    if (stat.isSymbolicLink() || !stat.isFile()) return {};
    const raw = boundedText(path, METADATA_LIMIT_BYTES);
    if (raw.truncated) return {};
    const value = JSON.parse(raw.text) as Record<string, unknown>;
    const rawName = cleanValue(value.name, 160)?.replace(/^@[^/]+\//, '');
    return {
      ...(rawName ? { name: humanizeFolderName(rawName) } : {}),
      ...(cleanValue(value.description, 600) ? { summary: cleanValue(value.description, 600) } : {}),
    };
  } catch {
    return {};
  }
}

function readmeProposal(text: string, directory: string, packageMetadata: { name?: string; summary?: string }): {
  title: string;
  titleSource: 'readme_heading' | 'package_metadata' | 'folder_humanized';
  summary: string;
  summarySource: 'readme' | 'package_metadata' | 'none';
} {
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
  const summary = prose.join(' ').slice(0, 600).trim();
  const folderTitle = humanizeFolderName(basename(directory));
  return {
    title: heading || packageMetadata.name || folderTitle,
    titleSource: heading ? 'readme_heading' : packageMetadata.name ? 'package_metadata' : 'folder_humanized',
    summary: summary || packageMetadata.summary || '',
    summarySource: summary ? 'readme' : packageMetadata.summary ? 'package_metadata' : 'none',
  };
}

function publicLinkCandidates(text: string): string[] {
  const candidates: string[] = [];
  const seen = new Set<string>();
  for (const match of text.matchAll(/https?:\/\/[^\s<>"')\]]+/gi)) {
    try {
      const candidate = normalizePublicUrl(match[0].replace(/[.,;:!?]+$/, ''));
      const host = candidate.hostname.toLowerCase();
      if (host === 'localhost' || host === '0.0.0.0' || host === '127.0.0.1' || host === '::1' || host.endsWith('.localhost')) continue;
      candidate.username = '';
      candidate.password = '';
      candidate.search = '';
      candidate.hash = '';
      const normalized = candidate.toString();
      if (!seen.has(normalized)) {
        seen.add(normalized);
        candidates.push(normalized);
      }
      if (candidates.length >= 5) break;
    } catch {
      // A README link is only a suggestion; invalid candidates are ignored.
    }
  }
  return candidates;
}

function stableKey(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 24);
}

type WorkspaceCandidate = {
  directory: string;
  readme: string | null;
  detectedBy: CorpusAuditRecord['workspace']['detectedBy'];
};

function inspectWorkspace(directory: string): Omit<WorkspaceCandidate, 'directory'> | null {
  let entries;
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
    return null;
  }
  const byLowerName = new Map(entries.map((entry) => [entry.name.toLowerCase(), entry]));
  const readmeEntry = README_NAMES.map((name) => byLowerName.get(name)).find(Boolean);
  const readme = readmeEntry && readmeEntry.isFile() && !readmeEntry.isSymbolicLink()
    ? resolve(directory, readmeEntry.name)
    : null;
  const metadata = byLowerName.get('idea-map.json');
  if (metadata?.isFile() && !metadata.isSymbolicLink()) return { readme, detectedBy: 'metadata' };
  const git = byLowerName.get('.git');
  if (git && !git.isSymbolicLink()) return { readme, detectedBy: 'git_repository' };
  if (PROJECT_MARKERS.some((name) => {
    const entry = byLowerName.get(name);
    return Boolean(entry?.isFile() && !entry.isSymbolicLink());
  })) return { readme, detectedBy: 'project_manifest' };
  if (readme) return { readme, detectedBy: 'readme' };
  return null;
}

function findProjectDirectories(root: string, maxDepth: number, maxProjects: number): {
  projects: WorkspaceCandidate[];
  truncated: boolean;
} {
  const projects: WorkspaceCandidate[] = [];
  let truncated = false;
  const rootWorkspace = inspectWorkspace(root);
  if (rootWorkspace) return { projects: [{ directory: root, ...rootWorkspace }], truncated: false };

  const visit = (directory: string, depth: number) => {
    if (projects.length >= maxProjects) {
      truncated = true;
      return;
    }
    const workspace = inspectWorkspace(directory);
    if (workspace) {
      projects.push({ directory, ...workspace });
      return;
    }
    if (depth >= maxDepth) return;
    let entries;
    try {
      entries = readdirSync(directory, { withFileTypes: true })
        .sort((left, right) => left.name.localeCompare(right.name));
    } catch {
      return;
    }
    for (const entry of entries) {
      if (projects.length >= maxProjects) {
        truncated = true;
        return;
      }
      const lower = entry.name.toLowerCase();
      if (!entry.isDirectory() || entry.isSymbolicLink() || entry.name.startsWith('.') || IGNORED_DIRECTORIES.has(lower)) continue;
      visit(resolve(directory, entry.name), depth + 1);
    }
  };
  let rootEntries: Dirent[];
  try {
    rootEntries = readdirSync(root, { withFileTypes: true })
      .sort((left, right) => left.name.localeCompare(right.name));
  } catch {
    rootEntries = [];
  }
  for (const entry of rootEntries) {
    if (projects.length >= maxProjects) {
      truncated = true;
      break;
    }
    const lower = entry.name.toLowerCase();
    if (!entry.isDirectory() || entry.isSymbolicLink() || entry.name.startsWith('.') || IGNORED_DIRECTORIES.has(lower)) continue;
    visit(resolve(root, entry.name), 1);
  }
  return { projects, truncated };
}

export function auditCorpus(inputRoot: string, options: AuditOptions = {}): CorpusAuditReport {
  const maxDepth = Math.max(0, Math.min(options.maxDepth ?? 5, 12));
  const maxProjects = Math.max(1, Math.min(options.maxProjects ?? 1000, 5000));
  const root = realpathSync(resolve(inputRoot));
  const rootStat = lstatSync(root);
  if (!rootStat.isDirectory()) throw new Error('Corpus root must be a directory.');
  const discovered = findProjectDirectories(root, maxDepth, maxProjects);
  const records: CorpusAuditRecord[] = discovered.projects.map(({ directory, readme, detectedBy }) => {
    const warnings: string[] = [];
    const readmeResult = readme
      ? boundedText(readme, README_LIMIT_BYTES)
      : { text: '', truncated: false };
    if (!readme) warnings.push('No root README was found for this workspace.');
    if (readmeResult.truncated) warnings.push(`README preview truncated at ${README_LIMIT_BYTES} bytes.`);
    const inferred = readmeProposal(readmeResult.text, directory, parsePackageMetadata(directory));
    const metadataPath = resolve(directory, 'idea-map.json');
    let metadata: CorpusMetadata = {};
    let errors: string[] = [];
    let metadataFile: string | null = null;
    try {
      const stat = lstatSync(metadataPath);
      metadataFile = relative(root, metadataPath) || 'idea-map.json';
      if (stat.isSymbolicLink() || !stat.isFile()) {
        errors = ['idea-map.json must be a regular file, not a symlink.'];
      } else {
        ({ metadata, errors } = parseMetadata(metadataPath));
      }
    } catch {
      // Missing metadata is an expected audit result.
    }

    let canonicalUrl: string | null = null;
    if (metadata.link) {
      try {
        canonicalUrl = normalizePublicUrl(metadata.link).toString();
      } catch (error) {
        errors.push(`Invalid public link: ${(error as Error).message}`);
      }
    }
    const isPrivate = metadata.visibility === 'private_draft';
    const requiredFields = isPrivate
      ? ['name', 'source', 'responsible']
      : ['name', 'source', 'link', 'responsible'];
    const missingFields = requiredFields.filter((field) => !metadata[field as keyof CorpusMetadata]);
    const projectPath = relative(root, directory) || '.';
    const classification: CorpusClassification = isPrivate
      ? 'private_draft'
      : canonicalUrl && missingFields.length === 0 && errors.length === 0
        ? 'public_source'
        : 'needs_source';
    const proposalTitle = metadata.name ?? inferred.title;
    const proposalSummary = metadata.summary ?? inferred.summary;
    const linkCandidates = [
      ...(canonicalUrl ? [canonicalUrl] : []),
      ...publicLinkCandidates(readmeResult.text).filter((link) => link !== canonicalUrl),
    ].slice(0, 5);
    const reviewBlockers = [
      ...missingFields.map((field) => `missing_${field}`),
      ...errors.map(() => 'invalid_metadata'),
      ...(proposalSummary ? [] : ['missing_summary']),
      'user_approval_required',
    ];
    const keyBasis = canonicalUrl ?? `${projectPath}\0${proposalTitle}`;
    return {
      projectPath,
      workspace: { folderName: basename(directory), private: true, detectedBy },
      readmeFile: readme ? relative(root, readme) : null,
      metadataFile,
      classification,
      readyForReview: Boolean(proposalTitle && proposalSummary && errors.length === 0),
      readyForPublication: false,
      importKey: stableKey(keyBasis),
      duplicateGroup: null,
      canonicalUrl,
      sourceHost: canonicalUrl ? new URL(canonicalUrl).hostname : null,
      responsibility: metadata.responsibility ?? 'unknown',
      missingFields,
      errors,
      warnings,
      proposal: {
        title: proposalTitle,
        titleSource: metadata.name ? 'metadata' as const : inferred.titleSource,
        summary: proposalSummary,
        summarySource: metadata.summary ? 'metadata' as const : inferred.summarySource,
        source: metadata.source ?? null,
        responsible: metadata.responsible ?? null,
        linkCandidates,
      },
      review: {
        decision: 'unreviewed',
        selectedForPublication: false,
        publicationPerformed: false,
        blockers: reviewBlockers,
      },
    } satisfies CorpusAuditRecord;
  });

  const byUrl = new Map<string, CorpusAuditRecord[]>();
  for (const record of records) {
    if (!record.canonicalUrl) continue;
    const group = byUrl.get(record.canonicalUrl) ?? [];
    group.push(record);
    byUrl.set(record.canonicalUrl, group);
  }
  for (const [url, group] of byUrl) {
    if (group.length < 2) continue;
    const duplicateGroup = `url-${stableKey(url).slice(0, 12)}`;
    for (const record of group) {
      record.classification = 'duplicate';
      record.duplicateGroup = duplicateGroup;
      record.review.blockers.unshift('duplicate_source_url');
    }
  }

  return {
    format: 'idea-map-corpus-audit-v2',
    generatedAt: (options.now ?? new Date()).toISOString(),
    root,
    readOnly: true,
    networkUsed: false,
    publicationPerformed: false,
    limits: { maxDepth, maxProjects, readmeBytes: README_LIMIT_BYTES, metadataBytes: METADATA_LIMIT_BYTES },
    summary: {
      discovered: records.length,
      publicSource: records.filter((record) => record.classification === 'public_source').length,
      privateDraft: records.filter((record) => record.classification === 'private_draft').length,
      duplicate: records.filter((record) => record.classification === 'duplicate').length,
      needsSource: records.filter((record) => record.classification === 'needs_source').length,
      reviewableSuggestions: records.filter((record) => record.readyForReview).length,
      selectedForPublication: 0,
      truncatedByProjectLimit: discovered.truncated,
    },
    records,
  };
}

function usage(): string {
  return [
    'Usage: npm run corpus:audit -- /absolute/or/relative/folder [--max-depth=N] [--max-projects=N] [--format=json|summary]',
    '',
    'Treats repository/project roots as private workspaces and reads only their root README plus optional idea-map.json metadata.',
    'It does not use the network, call AI, write files, or publish ideas.',
  ].join('\n');
}

function parseNumberOption(arguments_: string[], name: string): number | undefined {
  const prefix = `--${name}=`;
  const value = arguments_.find((argument) => argument.startsWith(prefix));
  if (!value) return undefined;
  const parsed = Number(value.slice(prefix.length));
  if (!Number.isInteger(parsed) || parsed < 0) throw new Error(`--${name} must be a non-negative integer.`);
  return parsed;
}

function parseFormat(arguments_: string[]): 'json' | 'summary' {
  const value = arguments_.find((argument) => argument.startsWith('--format='))?.slice('--format='.length) ?? 'json';
  if (value !== 'json' && value !== 'summary') throw new Error('--format must be json or summary.');
  return value;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const arguments_ = process.argv.slice(2);
    if (arguments_.includes('--help') || arguments_.includes('-h')) {
      process.stdout.write(`${usage()}\n`);
      process.exitCode = 0;
    } else {
      const root = arguments_.find((argument) => !argument.startsWith('--'));
      if (!root) throw new Error(usage());
      const report = auditCorpus(root, {
        maxDepth: parseNumberOption(arguments_, 'max-depth'),
        maxProjects: parseNumberOption(arguments_, 'max-projects'),
      });
      const format = parseFormat(arguments_);
      const output = format === 'summary'
        ? {
            format: report.format,
            root: report.root,
            readOnly: report.readOnly,
            networkUsed: report.networkUsed,
            publicationPerformed: report.publicationPerformed,
            summary: report.summary,
            proposals: report.records.slice(0, 20).map((record) => ({
              folder: record.workspace.folderName,
              title: record.proposal.title,
              titleSource: record.proposal.titleSource,
              summary: record.proposal.summary,
              linkCandidates: record.proposal.linkCandidates,
              classification: record.classification,
              selectedForPublication: record.review.selectedForPublication,
            })),
            proposalPreviewTruncated: report.records.length > 20,
          }
        : report;
      process.stdout.write(`${JSON.stringify(output, null, 2)}\n`);
    }
  } catch (error) {
    process.stderr.write(`Corpus audit failed: ${(error as Error).message}\n`);
    process.exitCode = 1;
  }
}
