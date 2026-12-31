import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithRouter, screen, within } from './test/test-utils';
import { cssRules, declsFor, loadCss } from './test/cssContract';
import { breaksLongWords, cascadedStyle, lengthPx, mountFixture, trackCount, unmountFixtures, viewportOf } from './test/responsive/cascade';
import ControlTower from './components/ControlTower';
import Layout from './components/Layout';
import WelcomeHero from './components/WelcomeHero';
import Banner from './components/ds/Banner';
import { useAuth } from './contexts/AuthContext';
import { useAiChat } from './contexts/AiChatContext';

vi.mock('./contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('./contexts/AiChatContext', () => ({ useAiChat: vi.fn() }));
vi.mock('./contexts/ToastContext', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
vi.mock('./api/axios', () => ({
  default: {
    get: vi.fn(() => Promise.resolve({ data: {} })),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  onNetworkError: vi.fn(() => vi.fn()),
}));

// Matching every selector of index.css against rendered pages is slow while the full suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

const PHONE = viewportOf(375);
const TABLET = viewportOf(768);
const DESKTOP = viewportOf(1280);
const LEGACY_VALUE = /#[0-9a-f]{3,8}\b|rgba?\(|\b[1-9]\d*px\b|--(brand|md|color|primitive|effort|shadow)-/i;

// Background of a style, whichever property sets it.
const backgroundOf = (style) => style['background-color'] ?? style.background;

// Value of an inherited property on `element`: the nearest declared one, going up the tree.
const inheritedValue = (element, prop, viewport) => {
  for (let node = element; node; node = node.parentElement) {
    const value = cascadedStyle(node, viewport)[prop];
    if (value !== undefined && value !== 'inherit') return value;
  }
  return undefined;
};

// Declarations every rule for the given state (":hover", ":active"…) adds to `element`.
const stateStyle = (element, state) => cssRules().reduce((style, rule) => {
  const applies = rule.selectors.some((selector) => selector.includes(state) && element.matches(selector.replaceAll(state, '')));
  return applies ? { ...style, ...rule.decls } : style;
}, {});

// Asserts the style has neither a shadow nor a transform.
const expectFlat = (style) => {
  expect(style['box-shadow'] ?? 'none').toBe('none');
  expect(style.transform ?? 'none').toBe('none');
};

// Columns the grid really has for its tiles: one per tile when it flows in columns, else the declared tracks.
const columnsOf = (grid, viewport) => {
  const style = cascadedStyle(grid, viewport);
  const flowsInColumns = /^column/.test(style['grid-auto-flow'] ?? '') && (style['grid-template-columns'] ?? 'none') === 'none';
  return flowsInColumns ? grid.children.length : trackCount(style['grid-template-columns']);
};

// True when the tile takes the whole row of a grid of `columns` columns, without creating extra ones.
const spansFullRow = (tile, viewport, columns) => {
  const span = (cascadedStyle(tile, viewport)['grid-column'] ?? 'auto').replace(/\s+/g, ' ');
  return ['1 / -1', '1/-1', `span ${columns}`, `1 / span ${columns}`, `span ${columns} / auto`].includes(span);
};

// Asserts two columns, with only an odd last tile across both.
const expectTwoColumnsFilled = (grid, viewport) => {
  const tiles = [...grid.children];
  expect(columnsOf(grid, viewport)).toBe(2);
  tiles.forEach((tile, index) => {
    const isOddLast = index === tiles.length - 1 && tiles.length % 2 === 1;
    if (isOddLast) expect(spansFullRow(tile, viewport, 2)).toBe(true);
    else expect(cascadedStyle(tile, viewport)['grid-column'] ?? 'auto').toBe('auto');
  });
};

afterEach(unmountFixtures);

describe('dashboard hero (AC2)', () => {
  const renderHero = () => {
    const { container } = renderWithRouter(
      <WelcomeHero name="João" dateLabel="TERÇA, 14 DE JULHO" subtitle="Pronto para hoje?" cta={{ label: 'Criar rotina', onClick: vi.fn() }} />,
    );
    return container.querySelector('.dashboard-hero');
  };

  it('is one centred row from 768px, with the texts grouped apart from the CTA, and stacks on a phone', () => {
    const hero = renderHero();
    const heading = screen.getByRole('heading', { level: 1 });
    const texts = heading.parentElement;
    expect(texts).not.toBe(hero);
    expect(texts).toContainElement(screen.getByText('TERÇA, 14 DE JULHO'));
    expect(texts).toContainElement(screen.getByText('Pronto para hoje?'));
    expect(texts).not.toContainElement(screen.getByRole('button', { name: 'Criar rotina' }));

    const wide = cascadedStyle(hero, TABLET);
    expect(wide.display).toBe('flex');
    expect(wide['flex-direction'] ?? 'row').toBe('row');
    expect(wide['align-items']).toBe('center');
    expect(wide['padding-top']).toBe('var(--spacing-xl)');
    expect(wide['padding-left']).toBe('var(--spacing-xl)');

    const narrow = cascadedStyle(hero, PHONE);
    expect(narrow.display !== 'flex' || narrow['flex-direction'] === 'column').toBe(true);
  });

  it('is a plain surface card: no shadow and no orange cut', () => {
    const style = cascadedStyle(renderHero(), DESKTOP);
    expect(backgroundOf(style)).toBe('var(--background-surface)');
    expectFlat(style);
    const cuts = cssRules().flatMap((rule) => rule.selectors).filter((selector) => /\.dashboard-hero.*::?(before|after)/.test(selector));
    expect(cuts).toEqual([]);
  });

  it('uses semantic tokens only', () => {
    const legacy = cssRules()
      .filter((rule) => rule.selectors.some((selector) => selector.includes('.dashboard-hero')))
      .flatMap((rule) => Object.entries(rule.decls).filter(([, value]) => LEGACY_VALUE.test(value)).map(([prop, value]) => `${rule.selectors[0]} ${prop}: ${value}`));
    expect(legacy).toEqual([]);
  });
});

describe('DS banner (AC3)', () => {
  it.each([PHONE, DESKTOP])('centres icon, text, action and close button on the line (%o)', (viewport) => {
    renderWithRouter(<Banner onDismiss={vi.fn()} action={<button type="button" className="btn btn--secondary">Adicionar</button>}>Falta seu telefone.</Banner>);
    expect(cascadedStyle(screen.getByRole('note'), viewport)['align-items']).toBe('center');
  });
});

describe('dashboard panel tiles (AC4)', () => {
  const buildData = (overrides = {}) => ({
    plans: { expiredCount: 3, renewingSoonCount: 2 },
    routines: { expiredCount: 0, expiringSoonCount: 0 },
    finance: { monthReceived: '2500.00', totalReceived: '12000.00', overdueCount: 3, overdueAmount: '450.00' },
    engagement: { inactiveStudentsCount: 5, adherenceMonthPct: '12.20', adherenceDeltaPp: '5.90', weekPrCount: 4 },
    generatedAt: new Date().toISOString(),
    ...overrides,
  });
  const renderPanel = (data = buildData()) => renderWithRouter(<ControlTower data={data} loading={false} error={false} onRetry={vi.fn()} />).container;
  const tileOf = (label) => screen.getByText(label).closest('.control-tile');

  it('gives every tile the same neutral, flat surface, aligned to the top', () => {
    const tiles = [...renderPanel().querySelectorAll('.control-tile')];
    expect(tiles).toHaveLength(8);
    tiles.forEach((tile) => {
      const style = cascadedStyle(tile, DESKTOP);
      expect(backgroundOf(style)).toBe('var(--background-surface-elevated)');
      expect(style['border-radius']).toBe('var(--radius-lg)');
      expect(style['justify-content'] ?? 'flex-start').toMatch(/^(flex-start|start|normal)$/);
      expectFlat(style);
    });
  });

  it.each([
    ['Planos expirados', '3', 'var(--feedback-error-text)'],
    ['Renovação em até 7 dias', '2', 'var(--feedback-warning-text)'],
    ['PRs da semana', '4 PRs', 'var(--text-brand)'],
  ])('recolours only the value and the icon of "%s"', (label, value, color) => {
    renderPanel();
    const tile = tileOf(label);
    expect(inheritedValue(within(tile).getByText(value), 'color', DESKTOP)).toBe(color);
    expect(inheritedValue(tile.querySelector('svg'), 'color', DESKTOP)).toBe(color);
    expect(inheritedValue(screen.getByText(label), 'color', DESKTOP)).not.toBe(color);
  });

  it.each([PHONE, DESKTOP])('shows every value in the 24px H2 size (%o)', (viewport) => {
    renderPanel();
    ['3', '2', /^R\$\s?2\.500,00$/, /^R\$\s?12\.000,00$/, '5', '12,2%', '4 PRs'].forEach((value) => {
      screen.getAllByText(value).forEach((element) => {
        expect(lengthPx(inheritedValue(element, 'font-size', viewport))).toBe(24);
      });
    });
  });

  const radarData = (count) => buildData({
    plans: { expiredCount: 1, renewingSoonCount: count > 1 ? 1 : 0 },
    routines: { expiredCount: count > 2 ? 1 : 0, expiringSoonCount: count > 3 ? 1 : 0 },
  });

  it.each([1, 2, 3, 4])('fills one row of equal columns from 1024px with %i tile(s)', (count) => {
    renderPanel(radarData(count));
    const grid = tileOf('Planos expirados').parentElement;
    expect(grid.children).toHaveLength(count);
    [viewportOf(1024), DESKTOP].forEach((viewport) => {
      const style = cascadedStyle(grid, viewport);
      expect(style.display).toBe('grid');
      expect(columnsOf(grid, viewport)).toBe(count);
      expect(`${style['grid-auto-columns'] ?? ''} ${style['grid-template-columns'] ?? ''}`).toMatch(/minmax\(0(px)?, 1fr\)/);
      [...grid.children].forEach((tile) => expect(cascadedStyle(tile, viewport)['grid-column'] ?? 'auto').toBe('auto'));
    });
  });

  it.each([1, 2, 3, 4])('uses two columns below 1024px, an odd last tile across both, with %i tile(s)', (count) => {
    renderPanel(radarData(count));
    const grid = tileOf('Planos expirados').parentElement;
    [PHONE, TABLET, viewportOf(1023)].forEach((viewport) => expectTwoColumnsFilled(grid, viewport));
  });

  it('keeps finance in one column on a phone, then follows the other bands', () => {
    renderPanel();
    const grid = tileOf('Recebido no mês').parentElement;
    expect(grid.children).toHaveLength(3);
    expect(columnsOf(grid, PHONE)).toBe(1);
    [...grid.children].forEach((tile) => {
      expect(cascadedStyle(tile, PHONE)['grid-column'] ?? 'auto').toMatch(/^(auto|1 ?\/ ?-1)$/);
    });
    expectTwoColumnsFilled(grid, TABLET);
    expect(columnsOf(grid, viewportOf(1024))).toBe(3);
  });

  it('fills the finance row with its two tiles when nothing is overdue', () => {
    renderPanel(buildData({ finance: { monthReceived: '2500.00', totalReceived: '12000.00', overdueCount: 0, overdueAmount: '0.00' } }));
    const grid = tileOf('Recebido no mês').parentElement;
    expect(grid.children).toHaveLength(2);
    expect(columnsOf(grid, viewportOf(1024))).toBe(2);
  });

  it('keeps the tile gap: sm on a phone, lg from 768px', () => {
    renderPanel();
    const grid = tileOf('Planos expirados').parentElement;
    expect([PHONE, TABLET, DESKTOP].map((viewport) => cascadedStyle(grid, viewport).gap)).toEqual(['var(--spacing-sm)', 'var(--spacing-lg)', 'var(--spacing-lg)']);
  });

  it('lets tiles shrink and long values break, so four tiles never overflow at 1024px', () => {
    renderPanel(radarData(4));
    const viewport = viewportOf(1024);
    const tile = tileOf('Planos expirados');
    expect(lengthPx(cascadedStyle(tile, viewport)['min-width'])).toBe(0);
    expect(breaksLongWords(within(tile).getByText('1'), viewport)).toBe(true);
  });

  it('answers hover with the brand-subtle background only, and focus with the DS ring', () => {
    renderPanel();
    const tile = screen.getByRole('link', { name: '3 planos expirados, ver detalhes' });
    const hover = stateStyle(tile, ':hover');
    expect(backgroundOf(hover)).toBe('var(--background-brand-subtle)');
    expectFlat(hover);
    expect(stateStyle(tile, ':active').transform ?? 'none').toBe('none');
    expect(stateStyle(tile, ':focus-visible')['box-shadow']).toBe('var(--focus-ring)');
  });

  it('draws the panel without a shadow', () => {
    renderPanel();
    expectFlat(cascadedStyle(screen.getByRole('region', { name: 'Sua semana em foco' }), DESKTOP));
  });
});

describe('cards (AC5)', () => {
  it.each(['card', 'card-link', 'onboarding-card'])('.%s rests flat with the xl radius', (name) => {
    const style = cascadedStyle(mountFixture(`<div class="${name}"></div>`), DESKTOP);
    expectFlat(style);
    expect(style['border-radius']).toBe('var(--radius-xl)');
  });

  it('.card-link answers hover with the elevated surface, without moving, and keeps its focus ring', () => {
    const hover = declsFor('.card-link:hover');
    expect(backgroundOf(hover)).toBe('var(--background-surface-elevated)');
    expectFlat(hover);
    expectFlat(declsFor('.card-link:active'));
    expect(declsFor('.card-link:focus-visible')['box-shadow']).toBe('var(--focus-ring)');
  });
});

describe('sidebar (AC6)', () => {
  beforeEach(() => {
    localStorage.clear();
    useAiChat.mockReturnValue({ loading: false, hasNewResponse: false });
    useAuth.mockReturnValue({
      user: { id: 1, firstName: 'Ana', lastName: 'Lima', email: 'ana@example.com' },
      logout: vi.fn(),
      hasRole: (role) => ['TRAINER', 'NUTRITIONIST'].includes(role),
    });
  });

  const renderSidebar = (route) => {
    const { container } = renderWithRouter(<Layout><span>Conteúdo</span></Layout>, { route });
    return container.querySelector('aside');
  };

  const expectActive = (item, inactive) => {
    const style = cascadedStyle(item, DESKTOP);
    expect(backgroundOf(style)).toBe('var(--background-brand-subtle)');
    expect(style.color).toBe('var(--text-brand)');
    expect(style['font-weight']).toBe('600');
    expect(style['border-radius']).toBe('var(--radius-md)');
    expect(style['border-left'] ?? style.border ?? 'none').toMatch(/^(none|0)$/);
    expect(style['padding-left']).toBe(cascadedStyle(inactive, DESKTOP)['padding-left']);
  };

  it('marks the active item with the brand-subtle pill and no left bar', () => {
    const sidebar = within(renderSidebar('/trainer/students'));
    expectActive(sidebar.getByRole('link', { name: 'Meus alunos' }), sidebar.getByRole('link', { name: 'Meu perfil' }));
  });

  it('gives an active Biblioteca child the same treatment', () => {
    const sidebar = within(renderSidebar('/trainer/routines'));
    expectActive(sidebar.getByRole('link', { name: 'Rotinas' }), sidebar.getByRole('link', { name: 'Exercícios' }));
  });

  it('sizes the Biblioteca toggle like the other items', () => {
    const sidebar = within(renderSidebar('/profile'));
    const [toggle, link] = [sidebar.getByRole('button', { name: 'Biblioteca' }), sidebar.getByRole('link', { name: 'Meus alunos' })];
    const [toggleLabel, linkLabel] = [within(toggle).getByText('Biblioteca'), within(link).getByText('Meus alunos')];

    const sizes = [toggleLabel, linkLabel].map((label) => lengthPx(inheritedValue(label, 'font-size', DESKTOP)));
    expect(sizes).toEqual([14, 14]);
    expect(inheritedValue(toggleLabel, 'line-height', DESKTOP)).toBe(inheritedValue(linkLabel, 'line-height', DESKTOP));
    ['min-height', 'height', 'padding-top', 'padding-bottom', 'padding-left'].forEach((prop) => {
      expect(cascadedStyle(toggle, DESKTOP)[prop]).toBe(cascadedStyle(link, DESKTOP)[prop]);
    });
  });

  it('labels sections in 12px and draws their divider across the whole nav', () => {
    const sidebar = renderSidebar('/profile');
    ['Treinador', 'Nutricionista'].forEach((name) => {
      expect(lengthPx(inheritedValue(within(sidebar).getByText(name), 'font-size', DESKTOP))).toBe(12);
    });

    const dividers = [...sidebar.querySelectorAll('nav *')]
      .map((element) => cascadedStyle(element, DESKTOP))
      .filter((style) => !/^(none|0)$/.test(style['border-top'] ?? 'none'));
    expect(dividers.length).toBeGreaterThan(0);
    dividers.forEach((style) => expect(style['max-width'] ?? 'none').toMatch(/^(none|100%)$/));
  });

  it('draws every icon with strokeWidth 2', () => {
    const icons = [...renderSidebar('/trainer/routines').querySelectorAll('svg')];
    expect(icons.length).toBeGreaterThan(10);
    expect([...new Set(icons.map((icon) => icon.getAttribute('stroke-width')))]).toEqual(['2']);
  });

  it('uses a semantic background token on hover for links, toggle and children', () => {
    const sidebar = within(renderSidebar('/trainer/routines'));
    [
      sidebar.getByRole('link', { name: 'Meu perfil' }),
      sidebar.getByRole('button', { name: 'Biblioteca' }),
      sidebar.getByRole('link', { name: 'Exercícios' }),
    ].forEach((item) => expect(backgroundOf(stateStyle(item, ':hover'))).toMatch(/^var\(--background-[\w-]+\)$/));
  });
});

describe('photos with an HDR gain map', () => {
  it('limits every image to the standard dynamic range', () => {
    expect(cascadedStyle(mountFixture('<img alt="">'), PHONE)['dynamic-range-limit']).toBe('standard');
    const limits = cssRules().map((rule) => rule.decls['dynamic-range-limit']).filter(Boolean);
    expect([...new Set(limits)]).toEqual(['standard']);
  });

  it('says why in a one-line comment next to the rule', () => {
    const lines = loadCss().split('\n');
    const index = lines.findIndex((line) => /dynamic-range-limit\s*:/.test(line));
    expect(index).toBeGreaterThan(-1);
    expect(lines.slice(Math.max(0, index - 2), index + 1).join('\n')).toMatch(/\/\*[^\n]*HDR[^\n]*\*\//i);
  });
});
