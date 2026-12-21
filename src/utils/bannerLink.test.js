import { describe, it, expect } from 'vitest';
import getBannerLinkKind from './bannerLink';

describe('getBannerLinkKind', () => {
  it.each(['/', '/students', '/students/abc?tab=plans#top'])('classifies %s as internal', (url) => {
    expect(getBannerLinkKind(url)).toBe('internal');
  });

  it.each(['https://teufit.com', 'https://teufit.com/planos?x=1'])('classifies %s as external', (url) => {
    expect(getBannerLinkKind(url)).toBe('external');
  });

  it.each([
    ['protocol-relative host', '//evil.com'],
    ['backslash host', '/\\evil.com'],
    ['internal path with a space', '/students list'],
    ['external URL with a space', 'https://teufit.com/a b'],
    ['plain http', 'http://teufit.com'],
    ['https without host', 'https:///path'],
    ['relative path', 'students'],
    ['javascript scheme', 'javascript:alert(1)'],
  ])('rejects %s', (_label, url) => {
    expect(getBannerLinkKind(url)).toBeNull();
  });

  it.each([['empty string', ''], ['null', null], ['undefined', undefined]])('returns null for %s', (_label, url) => {
    expect(getBannerLinkKind(url)).toBeNull();
  });
});
