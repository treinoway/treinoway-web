import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Values data-ui had each time React started.
const attributeAtCreateRoot = vi.hoisted(() => []);

vi.mock('react-dom/client', () => ({
  createRoot: () => {
    attributeAtCreateRoot.push(document.documentElement.getAttribute('data-ui'));
    return { render: () => {} };
  },
}));
vi.mock('./App.jsx', () => ({ default: () => null }));
vi.mock('./lib/sentry', () => ({ initSentry: () => {} }));

// Runs the entry point from scratch and returns the data-ui the page had when React started.
const bootWith = async (stored) => {
  if (stored !== null) localStorage.setItem('treinoway:uiVersion', stored);
  vi.resetModules();
  await import('./main.jsx');
  return attributeAtCreateRoot.at(-1);
};

describe('main: UI version before the first paint', () => {
  beforeEach(() => {
    attributeAtCreateRoot.length = 0;
    localStorage.clear();
    document.documentElement.removeAttribute('data-ui');
  });

  afterEach(() => {
    document.documentElement.removeAttribute('data-ui');
  });

  it('applies a stored next before createRoot', async () => {
    expect(await bootWith('next')).toBe('next');
  });

  it.each([null, 'v3'])('starts classic, without the attribute, when %s is stored', async (stored) => {
    expect(await bootWith(stored)).toBeNull();
    expect(attributeAtCreateRoot).toHaveLength(1);
  });
});
