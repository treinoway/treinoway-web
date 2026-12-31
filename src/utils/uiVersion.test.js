import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UI_VERSIONS, UI_VERSION_STORAGE_KEY, applyUiVersion, readUiVersion, writeUiVersion } from './uiVersion';

const root = document.documentElement;

describe('uiVersion', () => {
  beforeEach(() => {
    localStorage.clear();
    root.removeAttribute('data-ui');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    root.removeAttribute('data-ui');
  });

  it('exposes the two versions and the storage key', () => {
    expect(UI_VERSIONS).toEqual({ CLASSIC: 'classic', NEXT: 'next' });
    expect(UI_VERSION_STORAGE_KEY).toBe('treinoway:uiVersion');
  });

  it('reads classic on the first visit', () => {
    expect(readUiVersion()).toBe('classic');
  });

  it.each(['classic', 'next'])('reads back a written "%s"', (version) => {
    writeUiVersion(version);

    expect(localStorage.getItem('treinoway:uiVersion')).toBe(version);
    expect(readUiVersion()).toBe(version);
  });

  it.each(['', 'NEXT', 'v3', 'null', '{"ui":"next"}'])('reads classic for the unknown stored value "%s"', (stored) => {
    localStorage.setItem('treinoway:uiVersion', stored);

    expect(readUiVersion()).toBe('classic');
  });

  it('reads classic and does not throw when the storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });

    expect(readUiVersion()).toBe('classic');
    expect(() => writeUiVersion('next')).not.toThrow();
  });

  it('sets data-ui="next" on the document for next', () => {
    applyUiVersion('next');

    expect(root).toHaveAttribute('data-ui', 'next');
  });

  it.each(['classic', 'v3', undefined])('removes the attribute for %s', (version) => {
    root.setAttribute('data-ui', 'next');

    applyUiVersion(version);

    expect(root).not.toHaveAttribute('data-ui');
  });
});
