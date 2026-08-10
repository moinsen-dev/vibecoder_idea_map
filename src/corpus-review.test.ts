import { describe, expect, it } from 'vitest';
import { buildCorpusProposals, missingPublicationFields } from './corpus-review';

describe('local corpus review proposals', () => {
  it('keeps the private folder name separate from the editable public proposal', () => {
    const [proposal] = buildCorpusProposals([{
      folderName: 'rough_internal_folder_2026',
      folderPath: 'rough_internal_folder_2026',
      detectedBy: 'git_repository',
      readmeFile: 'rough_internal_folder_2026/README.md',
      readmeText: [
        '# A Better Public Product Name',
        '',
        'A clear product summary generated from the README content.',
        '',
        'Preview: https://product.example.org/demo?token=private#section',
      ].join('\n'),
    }]);

    expect(proposal).toMatchObject({
      folderName: 'rough_internal_folder_2026',
      folderPath: 'rough_internal_folder_2026',
      title: 'A Better Public Product Name',
      titleSource: 'readme_heading',
      summary: 'A clear product summary generated from the README content.',
      link: '',
      linkCandidates: ['https://product.example.org/demo'],
      selectedForPublication: false,
      publicationPerformed: false,
    });
    expect(missingPublicationFields(proposal)).toEqual(['source', 'public link', 'responsible party']);
  });

  it('uses explicit metadata as the proposal without treating it as user approval', () => {
    const [proposal] = buildCorpusProposals([{
      folderName: 'internal-slug',
      folderPath: 'internal-slug',
      detectedBy: 'metadata',
      readmeFile: 'internal-slug/README.md',
      readmeText: '# Internal heading\n\nInternal draft copy.',
      metadataText: JSON.stringify({
        name: 'Public Name',
        summary: 'Public summary.',
        source: 'Official project website',
        link: 'https://example.org/product?utm_source=folder',
        responsible: 'Example Organization',
        responsibility: 'owner_controlled',
      }),
    }]);

    expect(proposal).toMatchObject({
      folderName: 'internal-slug',
      title: 'Public Name',
      titleSource: 'metadata',
      summary: 'Public summary.',
      summarySource: 'metadata',
      link: 'https://example.org/product',
      selectedForPublication: false,
      publicationPerformed: false,
    });
    expect(missingPublicationFields(proposal)).toEqual([]);
  });

  it('does not make an empty folder-name fallback publication-ready', () => {
    const [proposal] = buildCorpusProposals([{
      folderName: 'empty_project',
      folderPath: 'empty_project',
      detectedBy: 'git_repository',
      readmeFile: null,
      readmeText: '',
    }]);

    expect(proposal.title).toBe('Empty Project');
    expect(proposal.summary).toBe('');
    expect(proposal.warnings).toContain('No root README was found. Review this proposal carefully.');
    expect(missingPublicationFields(proposal)).toContain('summary');
  });
});
