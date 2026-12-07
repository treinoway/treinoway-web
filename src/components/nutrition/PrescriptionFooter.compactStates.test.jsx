import { renderWithRouter, screen, within } from '../../test/test-utils';
import userEvent from '@testing-library/user-event';
import PrescriptionFooter from './PrescriptionFooter';

const DEFAULT_SAVE_TEXT = 'As alterações são salvas automaticamente.';
const FAILED_TEXT = 'Não foi possível salvar.';

// Answers matchMedia for a viewport `width` px wide: min-width/max-width honestly, pointer coarse below 768.
const stubViewport = (width) => {
  vi.stubGlobal('matchMedia', vi.fn((query) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1]);
    const max = Number(/max-width:\s*(\d+)px/.exec(query)?.[1]);
    const coarse = /pointer:\s*coarse/.test(query);
    let matches = false;
    if (Number.isFinite(min)) matches = width >= min;
    else if (Number.isFinite(max)) matches = width <= max;
    else if (coarse) matches = width < 768;
    return { matches, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() };
  }));
};

// Renders the footer on the middle (menu) step with overridable props.
const renderFooter = (props = {}) => {
  const onLinkClick = vi.fn(() => () => {});
  const view = renderWithRouter(<PrescriptionFooter step="menu" basePath="/p/1" onLinkClick={onLinkClick} {...props} />);
  return { ...view, onLinkClick };
};

// Icon shown at the start of the status line (the first aria-hidden svg inside it).
const statusIcon = () => {
  // deviation: the status icon is decorative (aria-hidden) and has no role; the lucide icon class is the only observable of the alert variant.
  return screen.getByRole('status').querySelector('svg');
};

describe('PrescriptionFooter compact states on a 375px phone', () => {
  beforeEach(() => stubViewport(375));
  afterEach(() => vi.unstubAllGlobals());

  it('swaps the clock for the alert icon when the save failed with a retry', () => {
    renderFooter({ saveStatusText: FAILED_TEXT, saveFailed: true, onRetrySave: vi.fn() });

    expect(statusIcon()).toHaveClass('lucide-circle-alert');
    expect(statusIcon()).toHaveClass('prescription-footer__status-icon--error');
    expect(statusIcon()).toHaveAttribute('aria-hidden', 'true');
  });

  it('keeps the failed status text for screen readers only while the retry takes its room', () => {
    renderFooter({ saveStatusText: FAILED_TEXT, saveFailed: true, onRetrySave: vi.fn() });

    expect(screen.getByRole('status')).toHaveTextContent(FAILED_TEXT);
    // deviation: "screen-reader only" is expressed by the visually-hidden utility class; jsdom has no layout to observe it otherwise.
    expect(screen.getByText(FAILED_TEXT)).toHaveClass('visually-hidden');
  });

  it('renders retry as an icon button named "Tentar novamente" that calls the handler', async () => {
    const user = userEvent.setup();
    const onRetrySave = vi.fn();
    renderFooter({ saveStatusText: FAILED_TEXT, saveFailed: true, onRetrySave });

    const retry = within(screen.getByRole('status')).getByRole('button', { name: 'Tentar novamente' });
    expect(retry.textContent.trim()).toBe('');
    expect(retry).toHaveAttribute('title', 'Tentar novamente');
    // deviation: the icon-only variant is the DS icon-button markup; no role distinguishes it from the text button.
    expect(retry).toHaveClass('icon-button');
    await user.click(retry);

    expect(onRetrySave).toHaveBeenCalledTimes(1);
  });

  it('keeps the clock icon and no retry when the save failed but there is no retry handler', () => {
    renderFooter({ saveStatusText: FAILED_TEXT, saveFailed: true });

    expect(statusIcon()).toHaveClass('lucide-clock');
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
    // deviation: visible-vs-screen-reader-only text is only observable through the visually-hidden class in jsdom.
    expect(screen.getByText(FAILED_TEXT)).not.toHaveClass('visually-hidden');
  });

  it('shows the status text (not screen-reader only) when nothing failed', () => {
    renderFooter({ saveStatusText: 'Salvo às 10:00' });

    const text = screen.getByText('Salvo às 10:00');
    // deviation: visible-vs-screen-reader-only text is only observable through the visually-hidden class in jsdom.
    expect(text).not.toHaveClass('visually-hidden');
    expect(statusIcon()).toHaveClass('lucide-clock');
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
  });

  it('shows the default autosave text visibly when there is no status text', () => {
    renderFooter();

    // deviation: visible-vs-screen-reader-only text is only observable through the visually-hidden class in jsdom.
    expect(screen.getByText(DEFAULT_SAVE_TEXT)).not.toHaveClass('visually-hidden');
  });

  it('shows only "Próximo" on the first step', () => {
    renderFooter({ step: 'goals' });

    expect(screen.queryByRole('link', { name: /Voltar/ })).not.toBeInTheDocument();
    const next = screen.getByRole('link', { name: /^Próximo/ });
    expect(next.textContent.trim()).toBe('Próximo');
    expect(next).toHaveAttribute('href', '/p/1/menu');
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('shows only "Voltar" plus the extra action on the last step', () => {
    renderFooter({ step: 'guidance', extra: <button type="button">Publicar</button> });

    expect(screen.queryByRole('link', { name: /Próximo/ })).not.toBeInTheDocument();
    const back = screen.getByRole('link', { name: /^Voltar/ });
    expect(back.textContent.trim()).toBe('Voltar');
    expect(back).toHaveAttribute('href', '/p/1/menu');
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Publicar' })).toBeInTheDocument();
  });
});

describe('PrescriptionFooter failure state on desktop', () => {
  beforeEach(() => stubViewport(1280));
  afterEach(() => vi.unstubAllGlobals());

  it('shows the failed status text and a text retry button that calls the handler', async () => {
    const user = userEvent.setup();
    const onRetrySave = vi.fn();
    renderFooter({ saveStatusText: FAILED_TEXT, saveFailed: true, onRetrySave });

    // deviation: visible-vs-screen-reader-only text is only observable through the visually-hidden class in jsdom.
    expect(screen.getByText(FAILED_TEXT)).not.toHaveClass('visually-hidden');
    const retry = screen.getByRole('button', { name: 'Tentar novamente' });
    expect(retry).toHaveTextContent('Tentar novamente');
    expect(retry).not.toHaveAttribute('aria-label');
    await user.click(retry);

    expect(onRetrySave).toHaveBeenCalledTimes(1);
  });

  it('keeps the clock icon and the full step labels while the save failed', () => {
    renderFooter({ saveStatusText: FAILED_TEXT, saveFailed: true, onRetrySave: vi.fn() });

    expect(statusIcon()).toHaveClass('lucide-clock');
    expect(screen.getByRole('link', { name: 'Metas' })).toHaveAttribute('href', '/p/1/goals');
    expect(screen.getByRole('link', { name: 'Próximo: Orientações' })).toHaveAttribute('href', '/p/1/guidance');
  });
});

describe('PrescriptionFooter without matchMedia', () => {
  beforeEach(() => vi.stubGlobal('matchMedia', undefined));
  afterEach(() => vi.unstubAllGlobals());

  it('falls back to the desktop bar with the text retry button', () => {
    renderFooter({ saveStatusText: FAILED_TEXT, saveFailed: true, onRetrySave: vi.fn() });

    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toHaveTextContent('Tentar novamente');
    expect(screen.getByRole('link', { name: 'Metas' })).toBeInTheDocument();
  });
});
