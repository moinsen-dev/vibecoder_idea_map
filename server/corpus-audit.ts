import { createHash } from 'node:crypto';
import {
  closeSync,
  lstatSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  realpathSync,
} from 'node:fs';
import { basename, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizePublicUrl } from './url-policy.js';

const README_LIMIT_BYTES = 128 * 1024;
const METADATA_LIMIT_BYTES = 32 * 1024;
const README_NAMES = ['readme.md', 'readme.markdown', 'readme.txt', 'readme'];
const IGNORED_DIRECTORIES = new Set([
  '.git', '.hg', '.svn', '.cache', '.next', '.turbo', '.venv',
  'build', 'coverage', 'deriveddata', 'dist', 'node_modules', 'pods',
  'target', 'vendor', 'venv',
]);

export type CorpusClassification = 'public_source' | 'private_draft' | 'duplicate' | 'needs_source';

type CorpusMetadata = {
  name?: string;
  source?: string;
  link?: string;
  responsible?: string;
  responsibility?: 'owner_controlled' | 'source_attributed' | 'third_party' | 'unknown';
  visibility?: 'public_source' | 'private_draft';
};

export type CorpusAuditRecord = {
  projectPath: string;
  readmeFile: string;
  metadataFile: string | null;
  classification: CorpusClassification;
  readyForReview: boolean;
  importKey: string;
  duplicateGroup: string | null;
  canonicalUrl: string | null;
  sourceHost: string | null;
  responsibility: NonNullable<CorpusMetadata['responsibility']>;
  missingFields: string[];
  errors: string[];
  warnings: string[];
  draft: {
    name: string;
    nameSource: 'metadata' | 'readme_heading' | 'directory';
    summary: string;
    source: string | null;
    responsible: string | null;
  };
};

export type CorpusAuditReport = {
  format: 'idea-map-corpus-audit-v1';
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

function readmeDraft(text: string, directory: string): {
  name: string;
  nameSource: 'readme_heading' | 'directory';
  summary: string;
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
      .replace(/<[^>]+>/g, '')
      .replace(/[*_`>#]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned) prose.push(cleaned);
    if (prose.join(' ').length >= 700) break;
  }
  const summary = prose.join(' ').slice(0, 600).trim();
  return {
    name: heading || basename(directory),
    nameSource: heading ? 'readme_heading' : 'directory',
    summary,
  };
}

function stableKey(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 24);
}

function findProjectDirectories(root: string, maxDepth: number, maxProjects: number): {
  projects: Array<{ directory: string; readme: string }>;
  truncated: boolean;
} {
  const projects: Array<{ directory: string; readme: string }> = [];
  let truncated = false;
  const visit = (directory: string, depth: number) => {
    if (projects.length >= maxProjects) {
      truncated = true;
      return;
    }
    let entries;
    try {
      entries = readdirSync(directory, { withFileTypes: true })
        .sort((left, right) => left.name.localeCompare(right.name));
    } catch {
      return;
    }
    const byLowerName = new Map(entries.map((entry) => [entry.name.toLowerCase(), entry]));
    const readmeEntry = README_NAMES.map((name) => byLowerName.get(name)).find(Boolean);
    if (readmeEntry) {
      const path = resolve(directory, readmeEntry.name);
      const stat = lstatSync(path);
      if (stat.isFile() && !stat.isSymbolicLink()) projects.push({ directory, readme: path });
    }
    if (depth >= maxDepth) return;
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
  visit(root, 0);
  return { projects, truncated };
}

export function auditCorpus(inputRoot: string, options: AuditOptions = {}): CorpusAuditReport {
  const maxDepth = Math.max(0, Math.min(options.maxDepth ?? 5, 12));
  const maxProjects = Math.max(1, Math.min(options.maxProjects ?? 1000, 5000));
  const root = realpathSync(resolve(inputRoot));
  const rootStat = lstatSync(root);
  if (!rootStat.isDirectory()) throw new Error('Corpus root must be a directory.');
  const discovered = findProjectDirectories(root, maxDepth, maxProjects);
  const records: CorpusAuditRecord[] = discovered.projects.map(({ directory, readme }) => {
    const warnings: string[] = [];
    const readmeResult = boundedText(readme, README_LIMIT_BYTES);
    if (readmeResult.truncated) warnings.push(`README preview truncated at ${README_LIMIT_BYTES} bytes.`);
    const inferred = readmeDraft(readmeResult.text, directory);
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
    const keyBasis = canonicalUrl ?? `${projectPath}\0${metadata.name ?? inferred.name}`;
    return {
      projectPath,
      readmeFile: relative(root, readme),
      metadataFile,
      classification,
      readyForReview: classification === 'public_source',
      importKey: stableKey(keyBasis),
      duplicateGroup: null,
      canonicalUrl,
      sourceHost: canonicalUrl ? new URL(canonicalUrl).hostname : null,
      responsibility: metadata.responsibility ?? 'unknown',
      missingFields,
      errors,
      warnings,
      draft: {
        name: metadata.name ?? inferred.name,
        nameSource: metadata.name ? 'metadata' as const : inferred.nameSource,
        summary: inferred.summary,
        source: metadata.source ?? null,
        responsible: metadata.responsible ?? null,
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
      record.readyForReview = false;
      record.duplicateGroup = duplicateGroup;
    }
  }

  return {
    format: 'idea-map-corpus-audit-v1',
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
      truncatedByProjectLimit: discovered.truncated,
    },
    records,
  };
}

function usage(): string {
  return [
    'Usage: npm run corpus:audit -- /absolute/or/relative/folder [--max-depth=N] [--max-projects=N]',
    '',
    'Reads README files and optional idea-map.json metadata locally.',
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
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    }
  } catch (error) {
    process.stderr.write(`Corpus audit failed: ${(error as Error).message}\n`);
    process.exitCode = 1;
  }
}
