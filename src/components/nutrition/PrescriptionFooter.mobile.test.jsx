import { renderWithRouter, screen } from '../../test/test-utils';
import userEvent from '@testing-library/user-event';
import PrescriptionFooter from './PrescriptionFooter';
import { computedValue, mountFixture, unmountFixtures, viewportOf } from '../../test/responsive/cascade';

// deviation: AC25 has no role-level observable for "compact", so the modifier class prescription-footer--compact is the pinned contract.

const DEFAULT_SAVE_TEXT = 'As alterações são salvas automaticamente.';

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

describe('PrescriptionFooter on a 375px phone', () => {
  beforeEach(() => stubViewport(375));
  afterEach(() => {
    vi.unstubAllGlobals();
    unmountFixtures();
  });

  it('renders the compact variant', () => {
    const { container } = renderFooter();

    expect(container.querySelector('.prescription-footer')).toHaveClass('prescription-footer--compact');
  });

  it('labels the back link "Voltar" and keeps its target', () => {
    renderFooter();

    const back = screen.getByRole('link', { name: /^Voltar/ });
    expect(back.textContent.trim()).toBe('Voltar');
    expect(back).toHaveAttribute('href', '/p/1/goals');
  });

  it('labels the next link "Próximo" without the step name and keeps its target', () => {
    renderFooter();

    const next = screen.getByRole('link', { name: /^Próximo/ });
    expect(next.textContent.trim()).toBe('Próximo');
    expect(next).toHaveAttribute('href', '/p/1/guidance');
  });

  it('still announces the save status to screen readers', () => {
    renderFooter({ saveStatusText: 'Salvo às 10:00' });

    expect(screen.getByRole('status')).toHaveTextContent('Salvo às 10:00');
  });

  it('keeps the retry action reachable when the save failed', async () => {
    const user = userEvent.setup();
    const onRetrySave = vi.fn();
    renderFooter({ saveFailed: true, onRetrySave });

    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(onRetrySave).toHaveBeenCalledTimes(1);
  });

  it('keeps the extra action (e.g. Publicar) in the compact bar', () => {
    renderFooter({ extra: <button type="button">Publicar</button> });

    expect(screen.getByRole('button', { name: 'Publicar' })).toBeInTheDocument();
  });

  it('lays the compact bar out on one row (no flex wrapping) below 768px', () => {
    const footer = mountFixture(
      `<div class="prescription-footer prescription-footer--compact">
        <p class="prescription-footer__status"><span>${DEFAULT_SAVE_TEXT}</span></p>
        <div class="prescription-footer__actions"><a class="btn btn--secondary prescription-footer__button">Voltar</a><a class="btn btn--primary prescription-footer__button">Próximo</a></div>
      </div>`
    );
    const actions = footer.querySelector('.prescription-footer__actions');
    const mobile = viewportOf(375);

    expect(computedValue(footer, 'flex-wrap', mobile)).not.toBe('wrap');
    expect(computedValue(actions, 'flex-wrap', mobile)).not.toBe('wrap');
  });
});

describe('PrescriptionFooter on desktop', () => {
  beforeEach(() => stubViewport(1280));
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the full labels and no compact variant', () => {
    const { container } = renderFooter();

    expect(container.querySelector('.prescription-footer')).not.toHaveClass('prescription-footer--compact');
    expect(screen.getByRole('link', { name: 'Metas' })).toHaveAttribute('href', '/p/1/goals');
    expect(screen.getByRole('link', { name: /Próximo: Orientações/ })).toHaveAttribute('href', '/p/1/guidance');
    expect(screen.getByRole('status')).toHaveTextContent(DEFAULT_SAVE_TEXT);
  });
});
