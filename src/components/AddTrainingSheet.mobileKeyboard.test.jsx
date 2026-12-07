import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen } from '../test/test-utils';
import Drawer from './ds/Drawer';
import AddTrainingSheet from './AddTrainingSheet';

vi.mock('./ds/Drawer', async (importOriginal) => {
  const actual = await importOriginal();
  return { default: vi.fn(actual.default) };
});

const VIEWPORT_VAR = '--visual-viewport-height';
const TEXT_ENTRY_TAGS = ['INPUT', 'TEXTAREA', 'SELECT'];

const PROPS = {
  open: true,
  onClose: vi.fn(),
  onCreate: vi.fn(),
  onImport: vi.fn(),
  onUpdate: vi.fn(),
  trainingTemplates: [],
  existingTrainingIds: new Set(),
  saving: false,
  eyebrow: 'Rotina Hipertrofia · Novo treino',
  editingTraining: null,
};

// Stubs matchMedia for a 375px phone; `coarse` decides whether the primary pointer is touch.
const stubDevice = ({ coarse }) => {
  vi.stubGlobal('matchMedia', vi.fn((query) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1]);
    let matches = false;
    if (Number.isFinite(min)) matches = 375 >= min;
    else if (/pointer:\s*coarse/.test(query)) matches = coarse;
    else if (/pointer:\s*fine/.test(query)) matches = !coarse;
    return { matches, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() };
  }));
};

// Fake window.visualViewport whose height can change and fire "resize".
const installVisualViewport = (height) => {
  const viewport = new EventTarget();
  viewport.height = height;
  viewport.width = 375;
  viewport.offsetTop = 0;
  vi.stubGlobal('visualViewport', viewport);
  return viewport;
};

// Lets effects and the animation-frame focus that run after opening settle.
const settle = () => act(() => new Promise((resolve) => { setTimeout(resolve, 50); }));

// The keyboard-height variable as written on the drawer or on the document root.
const viewportVar = (dialog) =>
  dialog.style.getPropertyValue(VIEWPORT_VAR) || document.documentElement.style.getPropertyValue(VIEWPORT_VAR);

beforeEach(() => {
  vi.clearAllMocks();
  document.documentElement.style.removeProperty(VIEWPORT_VAR);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AddTrainingSheet — touch devices', () => {
  it('opens inside the DS Drawer without focusing "Nome do treino" on a coarse pointer', async () => {
    stubDevice({ coarse: true });
    render(<AddTrainingSheet {...PROPS} />);
    await settle();

    const dialog = screen.getByRole('dialog', { name: 'Novo treino' });
    expect(Drawer).toHaveBeenCalled();
    expect(dialog).toHaveClass('ds-drawer');
    expect(screen.getByLabelText(/Nome do treino/)).not.toHaveFocus();
    expect(TEXT_ENTRY_TAGS).not.toContain(document.activeElement?.tagName);
  });

  it('does not focus the name field when editing a training on a coarse pointer', async () => {
    stubDevice({ coarse: true });
    render(<AddTrainingSheet {...PROPS} editingTraining={{ id: 't1', name: 'Costas', category: 'strength' }} />);
    await settle();

    expect(screen.getByLabelText(/Nome do treino/)).not.toHaveFocus();
  });

  it('keeps focusing "Nome do treino" on a fine pointer (desktop unchanged)', async () => {
    stubDevice({ coarse: false });
    render(<AddTrainingSheet {...PROPS} />);
    await settle();

    expect(screen.getByLabelText(/Nome do treino/)).toHaveFocus();
  });

  it('follows the visual viewport height so the footer stays above the keyboard', async () => {
    stubDevice({ coarse: true });
    const viewport = installVisualViewport(667);
    render(<AddTrainingSheet {...PROPS} />);
    await settle();
    const dialog = screen.getByRole('dialog', { name: 'Novo treino' });
    expect(viewportVar(dialog)).toBe('667px');

    viewport.height = 380;
    act(() => { viewport.dispatchEvent(new Event('resize')); });

    expect(viewportVar(dialog)).toBe('380px');
  });
});
