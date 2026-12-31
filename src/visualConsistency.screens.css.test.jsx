import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { renderWithRoute, renderWithRouter, screen, within } from './test/test-utils';
import { cssRules, loadIndexHtml } from './test/cssContract';
import { cascadedStyle, lengthPx, mountFixture, trackCount, unmountFixtures, viewportOf } from './test/responsive/cascade';
import AnamnesisMessage from './components/anamnesis/AnamnesisMessage';
import AnamnesisWizardView from './components/anamnesis/AnamnesisWizardView';
import PresenceGate from './components/anamnesis/PresenceGate';
import Layout from './components/Layout';
import PlanHero from './components/nutrition/PlanHero';
import { ToastProvider, useToast } from './contexts/ToastContext';
import { useAuth } from './contexts/AuthContext';
import AccountDeletion from './pages/AccountDeletion';
import PrivacyPolicy from './pages/PrivacyPolicy';
import Terms from './pages/Terms';
import MyProtocolDetail from './pages/my/MyProtocolDetail';
import WorkoutSession from './pages/my/WorkoutSession';
import { buildPatientRow } from './test/nutritionFixtures';
import api from './api/axios';

vi.mock('./contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('./contexts/AiChatContext', () => ({ useAiChat: () => ({ loading: false, hasNewResponse: false }) }));
vi.mock('./api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

// Matching every selector of index.css against rendered pages is slow while the full suite runs in parallel.
vi.setConfig({ testTimeout: 20_000 });

const PHONE = viewportOf(390);
const TABLET = viewportOf(768);
const DESKTOP = viewportOf(1280);
const LEGACY = /#[0-9a-f]{3,8}\b|rgba?\(|--(?:brand|md|color|primitive|stadium|shadow-brand)-|--radius-(?:brand|stat)\b/i;
const CONTROL = /(^|[.\s-]|__)(btn|button|link|cta|chip|pill|seg|segmented|tab|tabs|toast|stepper|action|undo|badge|banner|input|caps)(?=[-_.:[\s]|$)/;
const SENTENCE_CASE_TEXTS = [
  '.legal-back-link', '.toast-action', '.stepper-label', '.anamnesis-stepper-count', '.segmented-toggle-btn', '.form-label', '.field-label',
  '.food-source', '.menu-action', '.menu-add-meal', '.nutri-add-meal', '.nutri-published', '.nutri-meal__counts', '.nutri-phone__item-meta',
  '.nutri-phone__chip', '.nutri-phone__done', '.nutri-phone__badge', '.nutri-pill', '.nutri-seg__item', '.nutri-link-btn',
  '.macro-table__remainder-tag', '.prescription-text-button', '.prescription-chip-button', '.prescription-badge',
];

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

// Pixels of a length, 0 when it is not declared.
const px = (value) => (value === undefined ? 0 : lengthPx(value));

// Vertical space between an element and its next sibling: margins plus the gap of a flex or grid parent.
const spaceBelow = (element, viewport) => {
  const [own, next, parent] = [element, element.nextElementSibling, element.parentElement].map((node) => cascadedStyle(node, viewport));
  return px(own['margin-bottom']) + px(next['margin-top']) + px(parent['row-gap'] ?? parent.gap);
};

// Every declaration that draws a border on a style, as one text.
const bordersOf = (style) => Object.entries(style).filter(([prop]) => /^border(?!-radius)/.test(prop)).map(([, value]) => value).join(' ');

// Child of `list` that contains `element`.
const rowOf = (element, list) => [...list.children].find((child) => child.contains(element));

// Nearest ancestor of `first` that also contains `second`.
const commonAncestor = (first, second) => {
  let node = first.parentElement;
  while (!node.contains(second)) node = node.parentElement;
  return node;
};

// Surface of a panel: what must match for two cards to look the same.
const surfaceOf = (element) => {
  const style = cascadedStyle(element, DESKTOP);
  return { background: backgroundOf(style), border: bordersOf(style), shadow: style['box-shadow'] ?? 'none', radius: style['border-radius'] };
};

// The compound a selector styles: its last one, without the allowed `.badge--status`.
const subjectOf = (selector) => selector.split(/[\s>+~]+/).at(-1).replaceAll('.badge--status', '');

// Selectors that draw a ::before or ::after on `element`.
const decorationsOf = (element) => cssRules()
  .filter((rule) => rule.decls.content !== undefined && rule.decls.content !== 'none')
  .flatMap((rule) => rule.selectors)
  .filter((selector) => /::?(before|after)$/.test(selector) && element.matches(selector.replace(/::?(before|after)$/, '')));

// Selectors of every rule whose declarations pass `test`.
const selectorsWhere = (test) => cssRules().filter((rule) => test(rule.decls)).flatMap((rule) => rule.selectors);

const TOAST_TYPES = ['error', 'success', 'info'];

// One button per toast type; each shows a toast with an action.
const ToastTriggers = () => {
  const { showToast } = useToast();
  return TOAST_TYPES.map((type) => (
    <button key={type} type="button" onClick={() => showToast('Mensagem do aviso', type, { actionLabel: 'Desfazer', onAction: vi.fn() })}>
      {`Mostrar ${type}`}
    </button>
  ));
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  useAuth.mockReturnValue({
    user: { id: 1, firstName: 'Ana', lastName: 'Lima', email: 'ana@example.com' },
    logout: vi.fn(),
    hasRole: (role) => role === 'TRAINER',
  });
});

afterEach(unmountFixtures);

describe('student points (AC1)', () => {
  it('leaves no style of the removed page behind', () => {
    expect(cssRules().flatMap((rule) => rule.selectors).filter((selector) => selector.includes('.point-history'))).toEqual([]);
  });
});

describe('anamnesis wizard (AC3)', () => {
  const steps = [{ id: 's1', title: 'Saúde' }, { id: 's2', title: 'Rotina' }, { id: 'review', title: 'Revisão' }];
  const wizard = {
    steps, stepIndex: 0, isReview: false, isFirstStep: true, currentSection: null, visibleQuestions: [], answers: {}, errors: {}, summaries: [],
    hasPending: false, focusQuestionId: null, clearFocusRequest: vi.fn(), goNext: vi.fn(), goBack: vi.fn(), goToStep: vi.fn(), setAnswer: vi.fn(),
  };
  const renderWizard = () => renderWithRouter(
    <AnamnesisWizardView wizard={wizard} title="Anamnese de Saúde" submitLabel="Enviar" submitting={false} onSubmit={vi.fn()} onExit={vi.fn()} />,
  );

  it.each([PHONE, DESKTOP])('separates title, progress bar and step count (%o)', (viewport) => {
    renderWizard();
    const header = screen.getByRole('heading', { level: 1 }).closest('.ds-page-header');
    expect(header).not.toBeNull();
    expect(header.nextElementSibling).toBe(screen.getByRole('navigation', { name: 'Etapas da anamnese' }));
    expect(spaceBelow(header, viewport)).toBeGreaterThanOrEqual(16);
    expect(spaceBelow(screen.getByRole('progressbar'), viewport)).toBeGreaterThanOrEqual(8);
  });

  it('writes "Etapa 1 de 3" as a sentence case caption', () => {
    renderWizard();
    const count = screen.getByText('Etapa 1 de 3');
    expect(inheritedValue(count, 'text-transform', PHONE) ?? 'none').toBe('none');
    expect(lengthPx(inheritedValue(count, 'font-size', PHONE))).toBe(12);
  });

  it('draws no ring or outline on the step heading, which only code focuses', () => {
    renderWizard();
    const heading = screen.getByRole('heading', { level: 2, name: 'Saúde' });
    act(() => heading.focus());
    expect(heading).toHaveFocus();
    const style = cascadedStyle(heading, DESKTOP);
    expect(style.outline ?? style['outline-style'] ?? 'auto').toMatch(/^(none|0)/);
    expect(style['box-shadow'] ?? 'none').toBe('none');
  });

  it.each([PHONE, DESKTOP])('separates the gate title from its card (%o)', (viewport) => {
    renderWithRouter(<PresenceGate student={{ firstName: 'Maria', lastName: 'Silva' }} onStart={vi.fn()} onCancel={vi.fn()} />);
    const header = screen.getByRole('heading', { level: 1 }).closest('.ds-page-header');
    expect(header).not.toBeNull();
    expect(spaceBelow(header, viewport)).toBeGreaterThanOrEqual(16);
  });

  it('shows the message icon in brand blue on a brand-subtle circle', () => {
    const { container } = renderWithRouter(<AnamnesisMessage title="Título" text="Texto" actionLabel="Voltar" onAction={vi.fn()} />);
    const icon = container.querySelector('svg');
    const circle = cascadedStyle(icon.parentElement, DESKTOP);
    expect(backgroundOf(circle)).toBe('var(--background-brand-subtle)');
    expect(circle['border-radius']).toBe('var(--radius-full)');
    expect(inheritedValue(icon, 'color', DESKTOP)).toBe('var(--icon-brand)');
  });
});

describe('student routine (AC4)', () => {
  const exercises = [
    { id: 100, name: 'Supino reto', type: 'strength', sets: 4, repetitions: { min: 8, max: 12 }, order: 1 },
    { id: 101, name: 'Rosca direta', type: 'strength', sets: 3, repetitions: { min: 10, max: 10 }, order: 2 },
  ];
  const responses = {
    '/my/protocols/1': { id: 1, status: 'ACTIVE', startDate: '2024-01-01', expirationDate: '2024-03-31', trainer: { firstName: 'Bia' } },
    '/my/protocols/1/trainings': [{ id: 10, name: 'Treino A', description: 'Força', order: 0 }],
    '/my/trainings/10/exercises': exercises,
  };
  const renderRoutine = async () => {
    api.get.mockImplementation((url) => Promise.resolve({ data: responses[url] }));
    renderWithRoute(<ToastProvider><MyProtocolDetail /></ToastProvider>, { route: '/my/protocols/1', path: '/my/protocols/:id' });
    await screen.findByText('Supino reto');
  };

  it('lays the routine data on 1, 2 and 3 columns', async () => {
    await renderRoutine();
    const grid = screen.getAllByRole('term')[0].closest('dl');
    expect([PHONE, TABLET, DESKTOP].map((viewport) => trackCount(cascadedStyle(grid, viewport)['grid-template-columns']))).toEqual([1, 2, 3]);
  });

  it('draws the training as a flat section card', async () => {
    await renderRoutine();
    const card = screen.getByRole('heading', { level: 3, name: 'Treino A' }).closest('.training-card, .card, .section-card');
    [[PHONE, 16], [DESKTOP, 24]].forEach(([viewport, padding]) => {
      const style = cascadedStyle(card, viewport);
      expect(backgroundOf(style)).toBe('var(--background-surface)');
      expect(style['border-radius']).toBe('var(--radius-xl)');
      expect(style['box-shadow'] ?? 'none').toBe('none');
      expect([lengthPx(style['padding-top']), lengthPx(style['padding-left'])]).toEqual([padding, padding]);
    });
  });

  it('stacks "Iniciar" under the training text on a phone', async () => {
    await renderRoutine();
    const button = screen.getByRole('button', { name: /^Iniciar treino Treino A/ });
    const title = screen.getByRole('heading', { level: 3, name: 'Treino A' });
    const block = commonAncestor(button, title);
    const style = cascadedStyle(block, PHONE);
    const isStack = style.display === 'flex' ? style['flex-direction'] === 'column' : style.display !== 'grid' || trackCount(style['grid-template-columns']) <= 1;
    expect(isStack).toBe(true);
    expect(title.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('separates the exercise rows with border-subtle', async () => {
    await renderRoutine();
    const [first, second] = exercises.map(({ name }) => screen.getByText(name));
    const list = commonAncestor(first, second);
    const borders = [first, second].map((name) => bordersOf(cascadedStyle(rowOf(name, list), PHONE))).join(' ');
    expect(borders).toContain('var(--border-subtle)');
    expect(borders).not.toMatch(/--(color|md|brand)-/);
  });
});

describe('workout session (AC4)', () => {
  const log = (id, name, status, setLogs) => ({ id, status, order: 0, exercise: { id: `ex-${id}`, name, type: 'strength', sets: 3 }, setLogs });

  it('keeps a completed exercise on the surface card of the others, with its sets on the elevated surface', async () => {
    api.get.mockResolvedValue({
      data: {
        id: 's1', status: 'in_progress', startedAt: '2026-03-08T10:00:00Z', training: { id: 't1', name: 'Peito' },
        exerciseLogs: [
          log('1', 'Supino reto', 'pending', []),
          log('2', 'Crucifixo', 'completed', [{ id: 'set-1', setNumber: 1, repetitions: 12, load: 15 }]),
        ],
      },
    });
    renderWithRoute(<ToastProvider><WorkoutSession /></ToastProvider>, { route: '/my/workout-sessions/s1', path: '/my/workout-sessions/:sessionId' });

    const done = await screen.findByText('Crucifixo');
    const pending = screen.getByText('Supino reto');
    const list = commonAncestor(done, pending);
    const [doneCard, pendingCard] = [done, pending].map((name) => rowOf(name, list).querySelector('[class*="exercise-log-card"], .card') ?? rowOf(name, list));
    expect(surfaceOf(doneCard)).toEqual(surfaceOf(pendingCard));
    expect(surfaceOf(doneCard)).toMatchObject({ background: 'var(--background-surface)', shadow: 'none' });
    expect(surfaceOf(doneCard).border).not.toMatch(/success/);

    const setRow = screen.getByText('Série 1').parentElement;
    expect(backgroundOf(cascadedStyle(setRow, PHONE))).toBe('var(--background-surface-elevated)');
  });
});

describe('legal pages (AC5)', () => {
  const legalRules = () => cssRules().filter((rule) => rule.selectors.some((selector) => selector.includes('.legal-')));
  const PAGES = [['Terms', Terms], ['PrivacyPolicy', PrivacyPolicy], ['AccountDeletion', AccountDeletion]];

  it.each(PAGES)('%s has flat cards and no cut on the icon', (_name, Page) => {
    const { container } = renderWithRouter(<Page />);
    const cards = [screen.getByRole('heading', { level: 1 }), ...screen.getAllByRole('heading', { level: 2 })].map((heading) => {
      let node = heading;
      while (node && backgroundOf(cascadedStyle(node, DESKTOP)) !== 'var(--background-surface)') node = node.parentElement;
      return node;
    });
    expect(cards).not.toContain(null);
    [...new Set(cards)].forEach((card) => expect(cascadedStyle(card, DESKTOP)['box-shadow'] ?? 'none').toBe('none'));

    expect(decorationsOf(container.querySelector('main svg').parentElement)).toEqual([]);
  });

  it.each(PAGES)('%s writes "Entrar na plataforma" in sentence case', (_name, Page) => {
    renderWithRouter(<Page />);
    const link = screen.getByRole('link', { name: 'Entrar na plataforma' });
    expect(inheritedValue(link, 'text-transform', DESKTOP) ?? 'none').toBe('none');
    expect(px(inheritedValue(link, 'letter-spacing', DESKTOP)?.replace('normal', '0'))).toBe(0);
  });

  it('gives the two ways to delete the account the same surface', () => {
    renderWithRouter(<AccountDeletion />);
    const [inApp, byEmail] = ['Pelo aplicativo', 'Por e-mail'].map((name) => screen.getByRole('heading', { level: 3, name }));
    const list = commonAncestor(inApp, byEmail);
    const surface = surfaceOf(rowOf(inApp, list));
    expect(surface.background).toMatch(/^var\(--background-/);
    expect(surface.shadow).toBe('none');
    expect(surfaceOf(rowOf(byEmail, list))).toEqual(surface);
  });

  it('uses semantic tokens, sizes of the type scale and no shadow besides the focus ring', () => {
    const offences = legalRules().flatMap(({ selectors, decls }) => Object.entries(decls)
      .filter(([prop, value]) => LEGACY.test(value)
        || (prop === 'font-size' && !/^(var\(--font-size-\d+\)|inherit)$/.test(value))
        || (prop === 'font-weight' && !/^(400|600|700)$/.test(value))
        || (prop === 'box-shadow' && !/^(none|var\(--focus-ring\))$/.test(value))
        || prop === 'clip-path')
      .map(([prop, value]) => `${selectors[0]} { ${prop}: ${value} }`));
    expect(legalRules().length).toBeGreaterThan(5);
    expect(offences).toEqual([]);
  });
});

describe('mobile top bar (AC6)', () => {
  const renderBar = () => renderWithRouter(<ToastProvider><Layout><span>Conteúdo</span></Layout></ToastProvider>).container.querySelector('.top-app-bar');

  it('looks like the sidebar: surface, a default bottom line, the blue logo and the name in secondary text', () => {
    const bar = renderBar();
    const style = cascadedStyle(bar, PHONE);
    expect(backgroundOf(style)).toBe('var(--background-surface)');
    expect(style['border-bottom']).toBe('1px solid var(--border-default)');
    expect(style['box-shadow'] ?? 'none').toBe('none');
    expect(cascadedStyle(within(bar).getByRole('img', { name: 'TeuFit' }), PHONE).filter ?? 'none').toBe('none');
    expect(inheritedValue(within(bar).getByText('Ana'), 'color', PHONE)).toBe('var(--text-secondary)');
  });

  it('gives the status bar the colour of the top bar when index.html sets one', () => {
    const metas = [...new DOMParser().parseFromString(loadIndexHtml(), 'text/html').querySelectorAll('meta[name="theme-color"]')];
    metas.forEach((meta) => expect(meta.getAttribute('content')).toMatch(/^#fff(fff)?$/i));
  });
});

describe('uppercase only on overlines and status badges (AC7)', () => {
  it('leaves every button, link, tab, chip, stepper, toast, input and tag badge in sentence case', () => {
    const offenders = selectorsWhere((decls) => /uppercase/.test(decls['text-transform'] ?? ''))
      .filter((selector) => !selector.includes('.invite-code'))
      .filter((selector) => CONTROL.test(subjectOf(selector)) || SENTENCE_CASE_TEXTS.some((name) => new RegExp(`${name.replace('.', '\\.')}(?![\\w-])`).test(subjectOf(selector))));
    expect(offenders).toEqual([]);
  });

  it.each(['badge', 'badge badge-blue', 'badge badge--tag badge--success'])('class="%s" is sentence case', (classes) => {
    expect(cascadedStyle(mountFixture(`<span class="${classes}">Geral</span>`), PHONE)['text-transform'] ?? 'none').toBe('none');
  });

  it.each(['badge badge--status badge--success', 'type-overline'])('class="%s" stays uppercase', (classes) => {
    expect(cascadedStyle(mountFixture(`<span class="${classes}">Ativo</span>`), PHONE)['text-transform']).toBe('uppercase');
  });

  it('keeps the invite code input uppercase', () => {
    expect(cascadedStyle(mountFixture('<input class="input invite-code">'), PHONE)['text-transform']).toBe('uppercase');
  });

  it('drops the caps helper of the nutritionist area', () => {
    expect(cssRules().flatMap((rule) => rule.selectors).filter((selector) => /\.(menu|nutri)-caps(?![\w-])/.test(selector))).toEqual([]);
  });

  it('gives the nutritionist controls no wide tracking and no 800 weight', () => {
    const offenders = cssRules().flatMap(({ selectors, decls }) => selectors
      .filter((selector) => /\.(nutri|menu|prescription|guidance|food)-/.test(selector) && CONTROL.test(subjectOf(selector)))
      .filter(() => decls['font-weight'] === '800' || !/^(normal|0)$/.test(decls['letter-spacing'] ?? 'normal')));
    expect(offenders).toEqual([]);
  });

  it('draws the plan hero as a plain surface, without the diagonal cut', () => {
    renderWithRouter(<PlanHero patient={buildPatientRow()} plan={{ status: 'draft' }} publishing={false} onSaveDraft={vi.fn()} onPublish={vi.fn()} />);
    const hero = screen.getByRole('region', { name: 'Paciente' });
    expect(backgroundOf(cascadedStyle(hero, DESKTOP))).toBe('var(--background-surface)');
    expect(decorationsOf(hero)).toEqual([]);
  });
});

describe('toasts (AC7)', () => {
  const showToastOf = async (type) => {
    const { container } = renderWithRouter(<ToastProvider><ToastTriggers /></ToastProvider>);
    await userEvent.setup().click(screen.getByRole('button', { name: `Mostrar ${type}` }));
    return container.querySelector('.toast');
  };

  it.each(TOAST_TYPES)('%s uses its feedback pair and the overlay shadow, with no coloured stripe', async (type) => {
    const toast = await showToastOf(type);
    const style = cascadedStyle(toast, PHONE);
    expect(backgroundOf(style)).toBe(`var(--feedback-${type}-bg)`);
    expect(style['box-shadow']).toBe('var(--shadow-overlay)');
    expect(style['border-left'] ?? 'none').toMatch(/^(none|0)$/);
    expect(style['border-left-width'] ?? '0').toBe('0');
    expect(inheritedValue(screen.getByText('Mensagem do aviso'), 'color', PHONE)).toBe(`var(--feedback-${type}-text)`);
    expect(inheritedValue(toast.querySelector('svg'), 'color', PHONE)).toMatch(type === 'info' ? /^var\(--(feedback-info(-text)?|icon-brand)\)$/ : new RegExp(`^var\\(--feedback-${type}(-text)?\\)$`));
  });

  it('writes the action in sentence case', async () => {
    await showToastOf('success');
    const style = cascadedStyle(screen.getByRole('button', { name: 'Desfazer' }), PHONE);
    expect(style['text-transform'] ?? 'none').toBe('none');
    expect(style['letter-spacing'] ?? 'normal').toMatch(/^(normal|0)$/);
  });
});
