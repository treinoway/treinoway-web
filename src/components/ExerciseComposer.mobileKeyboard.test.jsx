import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { act, render, screen, within } from '../test/test-utils';
import Drawer from './ds/Drawer';
import ExerciseDrawer from './routineBuilder/ExerciseDrawer';
import PrescriptionBand from './exerciseComposer/PrescriptionBand';

vi.mock('./ds/Drawer', async (importOriginal) => {
  const actual = await importOriginal();
  return { default: vi.fn(actual.default) };
});
vi.mock('../contexts/ToastContext', () => ({
  useToast: () => ({ showToast: vi.fn() }),
}));
vi.mock('../api/axios', () => ({
  default: { get: vi.fn().mockResolvedValue({ data: { data: [], total: 0 } }), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const VIEWPORT_VAR = '--visual-viewport-height';
const TEXT_ENTRY_TAGS = ['INPUT', 'TEXTAREA', 'SELECT'];
const NUMERIC_KEYBOARDS = ['numeric', 'decimal'];

const DRAWER_PROPS = {
  exercise: null,
  exerciseTemplates: [],
  saving: false,
  onCreate: vi.fn(),
  onEdit: vi.fn(),
  onImport: vi.fn(),
  onAddFromTemplate: vi.fn(),
  onClose: vi.fn(),
};

const BAND_FORM = {
  prescriptionMode: 'reps',
  sets: '3',
  repetitionsMin: '8',
  repetitionsMax: '12',
  duration: '',
  restInterval: '90',
  hasLoad: true,
  suggestedLoad: '20',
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
  vi.spyOn(viewport, 'addEventListener');
  vi.spyOn(viewport, 'removeEventListener');
  vi.stubGlobal('visualViewport', viewport);
  return viewport;
};

// Lets effects and animation-frame callbacks that run after opening settle.
const settle = () => act(() => new Promise((resolve) => { setTimeout(resolve, 50); }));

// The keyboard-height variable as written on the drawer or on the document root.
const viewportVar = (dialog) =>
  dialog.style.getPropertyValue(VIEWPORT_VAR) || document.documentElement.style.getPropertyValue(VIEWPORT_VAR);

// True when the focused element is a text-entry field (which would raise the phone keyboard).
const focusIsOnTextEntry = () => TEXT_ENTRY_TAGS.includes(document.activeElement?.tagName);

beforeEach(() => {
  vi.clearAllMocks();
  document.documentElement.style.removeProperty(VIEWPORT_VAR);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Exercise drawer (ExerciseComposer) — touch devices', () => {
  it('opens inside the DS Drawer without focusing a field on a coarse pointer', async () => {
    stubDevice({ coarse: true });
    render(<ExerciseDrawer {...DRAWER_PROPS} />);
    await settle();

    const dialog = screen.getByRole('dialog', { name: 'Novo exercício' });
    expect(Drawer).toHaveBeenCalled();
    expect(dialog).toHaveClass('ds-drawer');
    expect(focusIsOnTextEntry()).toBe(false);
    expect(dialog).toContainElement(document.activeElement);
  });

  it('switching to "Criar novo" on a coarse pointer does not focus the name field', async () => {
    stubDevice({ coarse: true });
    const user = userEvent.setup();
    render(<ExerciseDrawer {...DRAWER_PROPS} />);
    await settle();

    await user.click(screen.getByRole('tab', { name: /Criar novo/i }));
    await settle();

    expect(screen.getByLabelText(/Nome/i)).not.toHaveFocus();
    expect(focusIsOnTextEntry()).toBe(false);
  });

  it('keeps focusing the library search on a fine pointer (desktop unchanged)', async () => {
    stubDevice({ coarse: false });
    render(<ExerciseDrawer {...DRAWER_PROPS} />);
    await settle();

    expect(screen.getByRole('combobox', { name: 'Buscar na biblioteca' })).toHaveFocus();
  });

  it('writes the visual viewport height on open and follows its resize (keyboard opening)', async () => {
    stubDevice({ coarse: true });
    const viewport = installVisualViewport(667);
    render(<ExerciseDrawer {...DRAWER_PROPS} />);
    await settle();
    const dialog = screen.getByRole('dialog', { name: 'Novo exercício' });
    expect(viewportVar(dialog)).toBe('667px');

    viewport.height = 360;
    act(() => { viewport.dispatchEvent(new Event('resize')); });

    expect(viewportVar(dialog)).toBe('360px');
  });

  it('stops listening to the visual viewport when the drawer closes', async () => {
    stubDevice({ coarse: true });
    const viewport = installVisualViewport(667);
    const { unmount } = render(<ExerciseDrawer {...DRAWER_PROPS} />);
    await settle();
    const subscription = viewport.addEventListener.mock.calls.find(([type]) => type === 'resize');
    expect(subscription).toBeDefined();

    unmount();

    expect(viewport.removeEventListener).toHaveBeenCalledWith('resize', subscription[1]);
  });

  it('keeps the composer footer actions inside the drawer footer', async () => {
    stubDevice({ coarse: true });
    const user = userEvent.setup();
    render(<ExerciseDrawer {...DRAWER_PROPS} />);
    await user.click(screen.getByRole('tab', { name: /Criar novo/i }));

    const save = within(screen.getByRole('dialog')).getByRole('button', { name: /Salvar exercício/i });
    expect(save.closest('.ds-drawer__footer')).not.toBeNull();
  });
});

describe('Prescription number fields — phone keyboard', () => {
  it('every number field in reps mode asks for a numeric keyboard; the load accepts decimals', () => {
    render(<PrescriptionBand form={BAND_FORM} onFieldChange={vi.fn()} onPrescriptionChange={vi.fn()} onLoadToggle={vi.fn()} onRestChip={vi.fn()} />);

    const fields = screen.getAllByRole('spinbutton');
    expect(fields.length).toBeGreaterThanOrEqual(5);
    fields.forEach((field) => expect(NUMERIC_KEYBOARDS).toContain(field.getAttribute('inputmode')));
    expect(screen.getByLabelText('Carga sugerida')).toHaveAttribute('inputmode', 'decimal');
  });

  it('the duration field asks for a numeric keyboard in time mode', () => {
    render(
      <PrescriptionBand
        form={{ ...BAND_FORM, prescriptionMode: 'duration', duration: '45' }}
        onFieldChange={vi.fn()}
        onPrescriptionChange={vi.fn()}
        onLoadToggle={vi.fn()}
        onRestChip={vi.fn()}
      />,
    );

    expect(NUMERIC_KEYBOARDS).toContain(screen.getByLabelText(/^Duração$/).getAttribute('inputmode'));
    screen.getAllByRole('spinbutton').forEach((field) => expect(NUMERIC_KEYBOARDS).toContain(field.getAttribute('inputmode')));
  });
});
