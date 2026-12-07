import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, act } from '../../test/test-utils';
import Modal from './Modal';

// Fake window.visualViewport whose height can change and fire "resize".
const installVisualViewport = (height) => {
  const viewport = new EventTarget();
  viewport.height = height;
  vi.stubGlobal('visualViewport', viewport);
  return viewport;
};

describe('Modal — on-screen keyboard', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('mirrors the visual viewport height onto the dialog and follows its resizes', () => {
    const viewport = installVisualViewport(667);
    render(<Modal title="Criar exercício" onClose={vi.fn()}><input aria-label="Nome" /></Modal>);
    const dialog = screen.getByRole('dialog', { name: 'Criar exercício' });
    expect(dialog.style.getPropertyValue('--visual-viewport-height')).toBe('667px');

    viewport.height = 360;
    act(() => { viewport.dispatchEvent(new Event('resize')); });

    expect(dialog.style.getPropertyValue('--visual-viewport-height')).toBe('360px');
  });
});
