import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
import { renderWithRouter, screen, waitFor } from '../test/test-utils';
import Profile from './Profile';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import api from '../api/axios';

vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));
vi.mock('../components/TrainerProfileSection', () => ({ default: () => <div /> }));

const PHONE_LABEL = 'Telefone (WhatsApp)';
const SUCCESS_MESSAGE = 'Perfil atualizado com sucesso!';
const OPTIMISTIC_KEY = 'treinoway:onboardingOptimistic';
const TRAINER_ID = 2;
const STATUS_CACHE_KEY = `treinoway:onboardingStatus:${TRAINER_ID}`;
const SAVED_PHONE = '+5511999998888';

const mockShowToast = vi.fn();
const mockUpdateUser = vi.fn();
const mockRefreshUser = vi.fn();
const mockLogout = vi.fn();

const trainerWithoutPhone = {
  id: TRAINER_ID,
  email: 'joao@example.com',
  roles: ['TRAINER'],
  firstName: 'João',
  lastName: 'Lima',
  avatarUrl: 'https://cdn.example.com/joao.png',
  phone: null,
};

// Server onboarding flags with the profile step either already done or still pending.
const buildTrainerOnboarding = (profileCompleted) => ({
  profileCompleted,
  profileCompletedAt: profileCompleted ? '2026-03-10T12:00:00.000Z' : null,
  firstStudentLinked: true,
  firstProtocolCreated: true,
  firstStudentInvited: true,
  firstAnamnesisSent: false,
});

// Makes the server (GET /me with trainerOnboarding) and the cached status agree on the profile step.
const mockServerOnboarding = (profileCompleted) => {
  const trainerOnboarding = buildTrainerOnboarding(profileCompleted);
  vi.mocked(api.get).mockImplementation((url) => {
    if (String(url).includes('trainerOnboarding')) {
      return Promise.resolve({ data: { ...trainerWithoutPhone, trainerOnboarding } });
    }
    return Promise.resolve({ data: trainerWithoutPhone });
  });
  localStorage.setItem(STATUS_CACHE_KEY, JSON.stringify({ onboarding: trainerOnboarding }));
};

// Makes useAuth return the phone-less trainer.
const mockAuthTrainer = () => {
  vi.mocked(useAuth).mockReturnValue({
    user: trainerWithoutPhone,
    updateUser: mockUpdateUser,
    refreshUser: mockRefreshUser,
    hasRole: (role) => role === 'TRAINER',
    logout: mockLogout,
    isAdmin: false,
  });
};

// Exposes the current URL and the navigation hint to assertions.
const LocationProbe = () => {
  const location = useLocation();
  return (
    <>
      <output aria-label="location">{`${location.pathname}${location.search}`}</output>
      <output aria-label="nav hint">{location.state?.justCompleted ?? 'none'}</output>
    </>
  );
};

// Renders the profile page at the given route next to a location probe.
const renderProfileAt = (route) => renderWithRouter(
  <>
    <Profile />
    <LocationProbe />
  </>,
  { route },
);

// Optimistic onboarding steps written to sessionStorage, or an empty object.
const readOptimisticSteps = () => JSON.parse(sessionStorage.getItem(OPTIMISTIC_KEY) || '{}');

// Types a phone in the empty field and saves the form.
const savePhone = async (user) => {
  const input = await screen.findByLabelText(PHONE_LABEL);
  await user.clear(input);
  await user.type(input, '(11) 99999-8888');
  await user.click(screen.getByRole('button', { name: /^salvar$/i }));
};

describe('Profile — phone saved by a trainer whose profile step is already done', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    mockRefreshUser.mockResolvedValue(null);
    vi.mocked(useToast).mockReturnValue({ showToast: mockShowToast });
    vi.mocked(api.patch).mockResolvedValue({ data: { ...trainerWithoutPhone, phone: SAVED_PHONE } });
    mockAuthTrainer();
  });

  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  describe('profile step already completed on the server', () => {
    beforeEach(() => {
      mockServerOnboarding(true);
    });

    it('saves the phone and stays on the profile without re-marking the step (edit link)', async () => {
      const user = userEvent.setup();
      renderProfileAt('/profile?edit=1');

      await savePhone(user);

      await waitFor(() => expect(mockShowToast).toHaveBeenCalledWith(SUCCESS_MESSAGE, 'success'));
      expect(api.patch).toHaveBeenCalledWith('/me/profile', { phone: SAVED_PHONE });
      expect(await screen.findByRole('button', { name: 'Editar' })).toBeInTheDocument();
      expect(screen.getByRole('status', { name: 'location' })).toHaveTextContent(/^\/profile$/);
      expect(screen.getByRole('status', { name: 'nav hint' })).toHaveTextContent('none');
      expect(readOptimisticSteps()).not.toHaveProperty('profileCompleted');
    });

    it('saves the phone and stays on the profile when arriving from the phone reminder', async () => {
      const user = userEvent.setup();
      renderProfileAt('/profile?edit=1&focus=missing');

      await savePhone(user);

      await waitFor(() => expect(mockShowToast).toHaveBeenCalledWith(SUCCESS_MESSAGE, 'success'));
      expect(await screen.findByRole('button', { name: 'Editar' })).toBeInTheDocument();
      expect(screen.getByRole('status', { name: 'location' })).toHaveTextContent(/^\/profile$/);
      expect(screen.getByRole('status', { name: 'nav hint' })).toHaveTextContent('none');
      expect(readOptimisticSteps()).not.toHaveProperty('profileCompleted');
    });
  });

  describe('profile step still pending on the server', () => {
    beforeEach(() => {
      mockServerOnboarding(false);
    });

    it('marks the step optimistically and returns to the dashboard with the profile hint', async () => {
      const user = userEvent.setup();
      renderProfileAt('/profile?edit=1&focus=missing');

      await savePhone(user);

      await waitFor(() => expect(screen.getByRole('status', { name: 'location' })).toHaveTextContent(/^\/$/));
      expect(api.patch).toHaveBeenCalledWith('/me/profile', { phone: SAVED_PHONE });
      expect(screen.getByRole('status', { name: 'nav hint' })).toHaveTextContent('profile');
      expect(readOptimisticSteps()).toHaveProperty('profileCompleted', true);
    });
  });
});
