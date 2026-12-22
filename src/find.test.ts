import { describe, expect, it } from 'vitest';
import { headlineFor, knownProject, linkFrom } from './components/FindView';

describe('Find field', () => {
  it('tells a project link from a description', () => {
    expect(linkFrom('kajuto.com')?.toString()).toBe('https://kajuto.com/');
    expect(linkFrom(' https://bonblick.app/de?x=1 ')?.hostname).toBe('bonblick.app');
    expect(linkFrom('an app like kajuto.com')).toBeNull();
    expect(linkFrom('babysitter')).toBeNull();
    expect(linkFrom('javascript:alert(1)')).toBeNull();
  });

  it('never takes another project on a shared host for the pasted one', () => {
    const ideas = [{ sourceUrl: 'https://github.com/a/one' }, { sourceUrl: 'https://www.bonblick.app/de/' }];
    const find = (url: string) => knownProject(new URL(url), ideas)?.sourceUrl;
    expect(find('http://www.github.com/a/one/#readme')).toBe('https://github.com/a/one');
    expect(find('https://github.com/b/two')).toBeUndefined();
    expect(find('https://github.com/a/one?item=2')).toBeUndefined();
    expect(find('https://bonblick.app')).toBe('https://www.bonblick.app/de/');
  });

  it('only claims a match when there is one', () => {
    expect(headlineFor('exists', 1, false)).toBe('Yes. One project does this.');
    expect(headlineFor('crowded', 4, false)).toBe('Yes. 4 projects do this.');
    expect(headlineFor('open', 0, false)).toBe('Nothing like it on this map yet.');
    expect(headlineFor(null, 0, false)).toBe('Reading the nearest projects…');
  });
});
