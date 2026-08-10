import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { auditCorpus } from './corpus-audit.js';

const roots: string[] = [];

function tempRoot(): string {
  const root = mkdtempSync(join(tmpdir(), 'idea-map-corpus-audit-'));
  roots.push(root);
  return root;
}

function project(root: string, name: string, metadata?: Record<string, unknown>) {
  const directory = join(root, name);
  mkdirSync(directory, { recursive: true });
  writeFileSync(join(directory, 'README.md'), `# ${name}\n\nA useful local project described by its README.\n`);
  if (metadata) writeFileSync(join(directory, 'idea-map.json'), JSON.stringify(metadata));
  return directory;
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('founder corpus audit', () => {
  it('creates a reviewable public-source draft from README plus explicit metadata', () => {
    const root = tempRoot();
    project(root, 'Orbit', {
      name: 'Orbit',
      source: 'Owner-provided project repository',
      link: 'https://example.org/orbit?utm_source=folder#readme',
      responsible: 'Ulrich Diedrichsen',
      responsibility: 'owner_controlled',
    });

    const report = auditCorpus(root, { now: new Date('2026-08-10T08:00:00Z') });
    expect(report).toMatchObject({
      format: 'idea-map-corpus-audit-v1',
      readOnly: true,
      networkUsed: false,
      publicationPerformed: false,
      summary: { discovered: 1, publicSource: 1 },
    });
    expect(report.records[0]).toMatchObject({
      classification: 'public_source',
      readyForReview: true,
      canonicalUrl: 'https://example.org/orbit',
      sourceHost: 'example.org',
      responsibility: 'owner_controlled',
      draft: {
        name: 'Orbit',
        nameSource: 'metadata',
        summary: 'A useful local project described by its README.',
      },
    });
  });

  it('keeps incomplete and explicitly private README projects out of the public-ready set', () => {
    const root = tempRoot();
    project(root, 'Needs Source');
    project(root, 'Private Notes', {
      name: 'Private Notes', source: 'Local README', responsible: 'Ulrich Diedrichsen',
      visibility: 'private_draft',
    });
    const ignored = join(root, 'node_modules', 'Ignored');
    mkdirSync(ignored, { recursive: true });
    writeFileSync(join(ignored, 'README.md'), '# Ignored');

    const report = auditCorpus(root);
    expect(report.summary).toMatchObject({ discovered: 2, publicSource: 0, privateDraft: 1, needsSource: 1 });
    expect(report.records.find((record) => record.projectPath === 'Needs Source')).toMatchObject({
      classification: 'needs_source',
      missingFields: ['name', 'source', 'link', 'responsible'],
    });
    expect(report.records.find((record) => record.projectPath === 'Private Notes')).toMatchObject({
      classification: 'private_draft', readyForReview: false,
    });
  });

  it('marks canonical duplicate links and never follows README symlinks', () => {
    const root = tempRoot();
    const metadata = {
      name: 'One', source: 'Repository', link: 'https://example.org/shared?utm_campaign=x',
      responsible: 'Example team',
    };
    project(root, 'One', metadata);
    project(root, 'Two', { ...metadata, name: 'Two', link: 'https://example.org/shared' });
    const linked = join(root, 'Linked');
    mkdirSync(linked);
    symlinkSync(join(root, 'One', 'README.md'), join(linked, 'README.md'));

    const report = auditCorpus(root);
    expect(report.summary).toMatchObject({ discovered: 2, duplicate: 2 });
    expect(new Set(report.records.map((record) => record.duplicateGroup)).size).toBe(1);
    expect(report.records.every((record) => record.readyForReview === false)).toBe(true);
  });
});
