import { describe, expect, it } from 'vitest';
import { headlineFor, linkFrom } from './components/FindView';

describe('Find field', () => {
  it('tells a project link from a description', () => {
    expect(linkFrom('kajuto.com')?.toString()).toBe('https://kajuto.com/');
    expect(linkFrom(' https://bonblick.app/de?x=1 ')?.hostname).toBe('bonblick.app');
    expect(linkFrom('an app like kajuto.com')).toBeNull();
    expect(linkFrom('babysitter')).toBeNull();
    expect(linkFrom('javascript:alert(1)')).toBeNull();
  });

  it('only claims a match when there is one', () => {
    expect(headlineFor('exists', 1, false)).toBe('Yes. One project does this.');
    expect(headlineFor('crowded', 4, false)).toBe('Yes. 4 projects do this.');
    expect(headlineFor('open', 0, false)).toBe('Nothing like it on this map yet.');
    expect(headlineFor(null, 0, false)).toBe('Reading the nearest projects…');
  });
});
