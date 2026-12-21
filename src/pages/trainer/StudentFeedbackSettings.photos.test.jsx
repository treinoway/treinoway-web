import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { render, screen, waitFor, within } from '../../test/test-utils';

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const showToast = vi.fn();
vi.mock('../../contexts/ToastContext', () => ({
  ToastProvider: ({ children }) => children,
  useToast: () => ({ showToast }),
}));

import api from '../../api/axios';
import StudentFeedbackSettings from './StudentFeedbackSettings';

const CONFIG_URL = '/trainer/student-feedbacks/config';
const CONFIG = { autoSendEnabled: true, d7: true, d15: true, d21: true, d30: false, recurring: false, responseWindowDays: 3, photosEnabled: false };
const CONFIG_PHOTOS_ON = { ...CONFIG, photosEnabled: true };
const CONFIG_BEFORE_PHOTOS = { autoSendEnabled: true, d7: true, d15: true, d21: true, d30: false, recurring: false, responseWindowDays: 3 };

const DS = { Toggle: 'toggle' };

const SECTION = { name: 'Fotos de evolução' };
const PHOTOS_SWITCH = { name: 'Pedir fotos de evolução' };
const DAY_30_SWITCH = { name: '30 dias' };
const SAVE = { name: 'Salvar' };

// Promise settled from outside, standing for a request still in flight
const deferred = () => {
  let resolve;
  const promise = new Promise((onResolve) => {
    resolve = onResolve;
  });
  return { promise, resolve };
};

// Routes the requests of the page by URL; saving answers the full config with the changes applied
const mockApi = (config = CONFIG) => {
  api.get.mockImplementation((url) => {
    if (url === CONFIG_URL) return Promise.resolve({ data: config });
    return Promise.reject(new Error(`unexpected GET ${url}`));
  });
  api.put.mockImplementation((url, body) => Promise.resolve({ data: { ...config, ...body } }));
};

// Renders the settings page and waits for it to load
const renderPage = async () => {
  render(
    <MemoryRouter initialEntries={['/trainer/student-feedbacks/settings']}>
      <Routes>
        <Route path="/trainer/student-feedbacks/settings" element={<StudentFeedbackSettings />} />
      </Routes>
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { level: 1, name: 'Feedback automático' });
};

// Section of the evolution photos
const photosSection = () => screen.getByRole('region', SECTION);

// Switch that asks the students for evolution photos
const photosSwitch = () => within(photosSection()).getByRole('switch', PHOTOS_SWITCH);

describe('StudentFeedbackSettings: evolution photos', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApi();
  });

  it('shows the "Fotos de evolução" section with its title and the "Pedir fotos de evolução" DS Toggle', async () => {
    await renderPage();

    const section = photosSection();
    expect(within(section).getByRole('heading', { level: 2, name: 'Fotos de evolução' })).toBeInTheDocument();
    expect(within(section).getAllByRole('switch')).toHaveLength(1);
    expect(photosSwitch()).toHaveClass(DS.Toggle);
  });

  it('says in the help text that the photos are optional for the student and private', async () => {
    await renderPage();

    const section = photosSection();
    expect(section).toHaveTextContent('As fotos são opcionais');
    expect(section).toHaveTextContent('Só você e o aluno veem as fotos.');
  });

  it('shows the switch off when the saved photosEnabled is false', async () => {
    await renderPage();

    expect(photosSwitch()).toHaveAttribute('aria-checked', 'false');
    expect(photosSwitch()).not.toHaveClass('toggle--on');
  });

  it('shows the switch on when the saved photosEnabled is true', async () => {
    mockApi(CONFIG_PHOTOS_ON);
    await renderPage();

    expect(photosSwitch()).toHaveAttribute('aria-checked', 'true');
    expect(photosSwitch()).toHaveClass(DS.Toggle, 'toggle--on');
  });

  it('shows the switch off when the service answers a config without photosEnabled', async () => {
    mockApi(CONFIG_BEFORE_PHOTOS);
    await renderPage();

    expect(photosSwitch()).toHaveAttribute('aria-checked', 'false');
  });

  it('turns the switch on and enables "Salvar" without sending anything yet', async () => {
    const user = userEvent.setup();
    await renderPage();
    expect(screen.getByRole('button', SAVE)).toBeDisabled();

    await user.click(photosSwitch());

    expect(photosSwitch()).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('button', SAVE)).toBeEnabled();
    expect(api.put).not.toHaveBeenCalled();
  });

  it('sends only { photosEnabled: true } when the switch is turned on and saved', async () => {
    const user = userEvent.setup();
    await renderPage();

    await user.click(photosSwitch());
    await user.click(screen.getByRole('button', SAVE));

    await waitFor(() => expect(api.put).toHaveBeenCalledWith(CONFIG_URL, { photosEnabled: true }));
    expect(api.put).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(showToast).toHaveBeenCalledWith('Configuração salva.', 'success'));
    expect(photosSwitch()).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('button', SAVE)).toBeDisabled();
  });

  it('sends only { photosEnabled: false } when the switch is turned off and saved', async () => {
    mockApi(CONFIG_PHOTOS_ON);
    const user = userEvent.setup();
    await renderPage();

    await user.click(photosSwitch());
    await user.click(screen.getByRole('button', SAVE));

    await waitFor(() => expect(api.put).toHaveBeenCalledWith(CONFIG_URL, { photosEnabled: false }));
    expect(api.put).toHaveBeenCalledTimes(1);
  });

  it('sends only { photosEnabled: true } when the saved config had no photosEnabled', async () => {
    mockApi(CONFIG_BEFORE_PHOTOS);
    const user = userEvent.setup();
    await renderPage();

    await user.click(photosSwitch());
    await user.click(screen.getByRole('button', SAVE));

    await waitFor(() => expect(api.put).toHaveBeenCalledWith(CONFIG_URL, { photosEnabled: true }));
    expect(api.put).toHaveBeenCalledTimes(1);
  });

  it('sends photosEnabled together with another changed field, and nothing else', async () => {
    const user = userEvent.setup();
    await renderPage();

    await user.click(photosSwitch());
    await user.click(screen.getByRole('switch', DAY_30_SWITCH));
    await user.click(screen.getByRole('button', SAVE));

    await waitFor(() => expect(api.put).toHaveBeenCalledWith(CONFIG_URL, { photosEnabled: true, d30: true }));
    expect(api.put).toHaveBeenCalledTimes(1);
  });

  it('has nothing to save once the switch is turned on and back off', async () => {
    const user = userEvent.setup();
    await renderPage();

    await user.click(photosSwitch());
    await user.click(photosSwitch());

    expect(photosSwitch()).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('button', SAVE)).toBeDisabled();
  });

  it('locks the switch while the save is in flight and unlocks it afterwards', async () => {
    const save = deferred();
    api.put.mockImplementation(() => save.promise);
    const user = userEvent.setup();
    await renderPage();

    await user.click(photosSwitch());
    await user.click(screen.getByRole('button', SAVE));
    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1));
    expect(photosSwitch()).toBeDisabled();

    save.resolve({ data: CONFIG_PHOTOS_ON });
    await waitFor(() => expect(photosSwitch()).toBeEnabled());
    expect(photosSwitch()).toHaveAttribute('aria-checked', 'true');
  });

  it('keeps the switch on and shows the error when the save fails', async () => {
    api.put.mockRejectedValue({ userMessage: 'Não foi possível salvar a configuração.' });
    const user = userEvent.setup();
    await renderPage();

    await user.click(photosSwitch());
    await user.click(screen.getByRole('button', SAVE));

    await waitFor(() => expect(showToast).toHaveBeenCalledWith('Não foi possível salvar a configuração.', 'error'));
    expect(photosSwitch()).toHaveAttribute('aria-checked', 'true');
    await waitFor(() => expect(screen.getByRole('button', SAVE)).toBeEnabled());
  });
});
