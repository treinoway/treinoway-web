import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useRef } from 'react';
import { render, screen, act } from '../test/test-utils';
import useVisualViewportHeight, { VISUAL_VIEWPORT_HEIGHT_VAR } from './useVisualViewportHeight';

// Fake window.visualViewport whose height can change and fire "resize"; listener calls are spied.
const installVisualViewport = (height) => {
  const viewport = new EventTarget();
  viewport.height = height;
  vi.spyOn(viewport, 'addEventListener');
  vi.spyOn(viewport, 'removeEventListener');
  vi.stubGlobal('visualViewport', viewport);
  return viewport;
};

// Shrinks the fake viewport (keyboard opening) and fires its resize event.
const resizeViewport = (viewport, height) => {
  viewport.height = height;
  act(() => { viewport.dispatchEvent(new Event('resize')); });
};

// Sheet-like region that mirrors the visual viewport height, with a field inside it.
const Sheet = () => {
  const ref = useRef(null);
  useVisualViewportHeight(ref);
  return (
    <div ref={ref} role="region" aria-label="Folha" tabIndex={-1}>
      <input aria-label="Peso" />
    </div>
  );
};

// Renders the sheet next to a field that lives outside it.
const renderSheet = () =>
  render(
    <>
      <input aria-label="Busca externa" />
      <Sheet />
    </>,
  );

// Value of the custom property on the sheet element.
const viewportVar = (element) => element.style.getPropertyValue('--visual-viewport-height');

let scrollIntoView;

beforeEach(() => {
  scrollIntoView = vi.fn();
  Element.prototype.scrollIntoView = scrollIntoView;
});

afterEach(() => {
  delete Element.prototype.scrollIntoView;
  vi.unstubAllGlobals();
});

describe('useVisualViewportHeight', () => {
  it('exposes the custom property name', () => {
    expect(VISUAL_VIEWPORT_HEIGHT_VAR).toBe('--visual-viewport-height');
  });

  it('writes the visual viewport height on open', () => {
    installVisualViewport(667);
    renderSheet();

    expect(viewportVar(screen.getByRole('region', { name: 'Folha' }))).toBe('667px');
  });

  it('updates the height when the visual viewport resizes (keyboard opens)', () => {
    const viewport = installVisualViewport(667);
    renderSheet();

    resizeViewport(viewport, 380);

    expect(viewportVar(screen.getByRole('region', { name: 'Folha' }))).toBe('380px');
  });

  it('removes the same resize listener on unmount and stops updating', () => {
    const viewport = installVisualViewport(667);
    const { unmount } = renderSheet();
    const sheet = screen.getByRole('region', { name: 'Folha' });
    const [[event, listener]] = viewport.addEventListener.mock.calls;
    expect(event).toBe('resize');

    unmount();
    viewport.height = 300;
    viewport.dispatchEvent(new Event('resize'));

    expect(viewport.removeEventListener).toHaveBeenCalledWith('resize', listener);
    expect(viewportVar(sheet)).toBe('667px');
  });

  it('scrolls the focused field inside the sheet into view after a resize', () => {
    const viewport = installVisualViewport(667);
    renderSheet();
    const field = screen.getByRole('textbox', { name: 'Peso' });
    field.focus();

    resizeViewport(viewport, 380);

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.instances[0]).toBe(field);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
  });

  it('does not scroll when the focused field is outside the sheet', () => {
    const viewport = installVisualViewport(667);
    renderSheet();
    screen.getByRole('textbox', { name: 'Busca externa' }).focus();

    resizeViewport(viewport, 380);

    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('does not scroll when the sheet itself holds focus', () => {
    const viewport = installVisualViewport(667);
    renderSheet();
    screen.getByRole('region', { name: 'Folha' }).focus();

    resizeViewport(viewport, 380);

    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('does nothing where the browser has no visualViewport', () => {
    vi.stubGlobal('visualViewport', undefined);
    renderSheet();

    expect(viewportVar(screen.getByRole('region', { name: 'Folha' }))).toBe('');
  });
});
