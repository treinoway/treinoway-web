import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { cssRules, declsFor } from './test/cssContract';
import { cascadedStyle, mountFixture, unmountFixtures, viewportOf } from './test/responsive/cascade';

const SRC = resolve(process.cwd(), 'src');
const TEST_DIRS = new Set(['test', 'test-utils']);
const LEGACY_CLASSES = [
  'btn-primary', 'btn-primary-full', 'btn-secondary', 'btn-secondary-full', 'btn-danger', 'btn-sm',
  'btn-ghost', 'btn-ghost-danger', 'btn-dark', 'btn-white', 'btn-edit', 'btn-edit-sm', 'btn-schedule-sm',
  'btn-add', 'btn-delete',
];

// Matches the class as a whole token, so live names such as `btn-delete-sm` do not count as `btn-delete`.
const wholeClass = (name) => new RegExp(`(?<![\\w-])${name}(?![\\w-])`);

// Absolute paths of the production .js/.jsx files under `dir`.
const productionFiles = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const path = join(dir, entry.name);
  if (entry.isDirectory()) return TEST_DIRS.has(entry.name) ? [] : productionFiles(path);
  return /\.jsx?$/.test(entry.name) && !entry.name.includes('.test.') ? [path] : [];
});

// Every production file with its text.
const SOURCES = productionFiles(SRC).map((path) => ({ file: relative(SRC, path), text: readFileSync(path, 'utf8') }));

afterEach(unmountFixtures);

describe('legacy button classes', () => {
  it('scans the production sources', () => {
    expect(SOURCES.map(({ file }) => file)).toContain('App.jsx');
  });

  it.each(LEGACY_CLASSES)('%s is used by no production file and styled by no rule', (name) => {
    const users = SOURCES.filter(({ text }) => wholeClass(name).test(text)).map(({ file }) => file);
    const selectors = cssRules().flatMap((rule) => rule.selectors).filter((selector) => wholeClass(name).test(selector));

    expect({ users, selectors }).toEqual({ users: [], selectors: [] });
  });

  it('always pairs a DS button variant with the .btn base its rules need', () => {
    const unpaired = SOURCES.flatMap(({ file, text }) => [...text.matchAll(/className="([^"]*)"/g)]
      .map(([, classes]) => classes.split(/\s+/))
      .filter((classes) => classes.some((name) => /^btn--(primary|secondary|danger)$/.test(name)) && !classes.includes('btn'))
      .map((classes) => `${file}: ${classes.join(' ')}`));

    expect(unpaired).toEqual([]);
  });
});

describe('DS buttons outside the legacy rules', () => {
  it('has no letter-spacing in the .btn base', () => {
    expect(declsFor('.btn')['letter-spacing'] ?? 'normal').toBe('normal');
  });

  it.each(['btn--primary', 'btn--secondary', 'btn--danger'])('.btn-group--equal still shares its width between .%s buttons', (variant) => {
    const group = mountFixture(`<div class="btn-group btn-group--equal"><button class="btn ${variant}">Salvar</button></div>`);
    expect(cascadedStyle(group.firstElementChild, viewportOf(375)).flex).toBe('1');
  });

  it.each(['btn--primary', 'btn--secondary'])('the anamnesis wizard keeps .%s at its natural width from 768px', (variant) => {
    const actions = mountFixture(`<div class="anamnesis-wizard-actions"><div class="btn-group btn-group--equal"><button class="btn ${variant}">Voltar</button></div></div>`);
    const button = actions.querySelector('button');
    expect(cascadedStyle(button, viewportOf(375)).flex).toBe('1');
    expect(cascadedStyle(button, viewportOf(1024)).flex).toBe('0 0 auto');
  });
});
