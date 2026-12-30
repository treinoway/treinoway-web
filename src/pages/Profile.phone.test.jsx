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

const mockShowToast = vi.fn();
const mockUpdateUser = vi.fn();
const mockRefreshUser = vi.fn();
const mockLogout = vi.fn();

const student = {
  id: 1,
  email: 'ana@example.com',
  roles: ['STUDENT'],
  firstName: 'Ana',
  lastName: 'Souza',
  phone: null,
};

const trainer = {
  id: 2,
  email: 'joao@example.com',
  roles: ['TRAINER'],
  firstName: 'João',
  lastName: 'Lima',
  avatarUrl: 'https://cdn.example.com/joao.png',
  phone: null,
};

// Makes useAuth return the given user, as a trainer or not.
const mockAuthUser = (user, { isTrainer = false } = {}) => {
  vi.mocked(useAuth).mockReturnValue({
    user,
    updateUser: mockUpdateUser,
    refreshUser: mockRefreshUser,
    hasRole: (role) => isTrainer && role === 'TRAINER',
    logout: mockLogout,
    isAdmin: false,
  });
};

// Exposes the current URL to assertions.
const LocationProbe = () => {
  const location = useLocation();
  return <output aria-label="location">{`${location.pathname}${location.search}`}</output>;
};

// Renders the profile page already in edit mode, next to a location probe.
const renderEditingProfile = () => renderWithRouter(
  <>
    <Profile />
    <LocationProbe />
  </>,
  { route: '/profile?edit=1' },
);

// Replaces the phone field content with the given text (or just clears it).
const typePhone = async (user, text) => {
  const input = screen.getByLabelText(PHONE_LABEL);
  await user.clear(input);
  if (text) await user.type(input, text);
  return input;
};

// Clicks the form's save button.
const clickSave = (user) => user.click(screen.getByRole('button', { name: /^salvar$/i }));

describe('Profile — phone field (criterion 9)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockRefreshUser.mockResolvedValue(null);
    vi.mocked(useToast).mockReturnValue({ showToast: mockShowToast });
    mockAuthUser(student);
  });

  describe('markup', () => {
    it('renders a tel input labelled "Telefone (WhatsApp)" with the DS input and label classes', () => {
      renderEditingProfile();

      const input = screen.getByLabelText(PHONE_LABEL);
      expect(input).toHaveAttribute('type', 'tel');
      expect(input).toHaveClass('input');
      expect(screen.getByText(PHONE_LABEL, { selector: 'label' })).toHaveClass('field-label');
    });

    it('shows the field to a trainer too', () => {
      mockAuthUser(trainer, { isTrainer: true });
      renderEditingProfile();

      const input = screen.getByLabelText(PHONE_LABEL);
      expect(input).toHaveAttribute('type', 'tel');
      expect(input).toHaveClass('input');
    });

    it('starts empty when the user has no phone', () => {
      renderEditingProfile();

      expect(screen.getByLabelText(PHONE_LABEL)).toHaveValue('');
    });

    it('prefills a Brazilian phone formatted', () => {
      mockAuthUser({ ...student, phone: '+5511999998888' });
      renderEditingProfile();

      expect(screen.getByLabelText(PHONE_LABEL)).toHaveValue('(11) 99999-8888');
    });

    it('prefills a foreign phone with its country code', () => {
      mockAuthUser({ ...student, phone: '+351912345678' });
      renderEditingProfile();

      expect(screen.getByLabelText(PHONE_LABEL)).toHaveValue('+351 912345678');
    });
  });

  describe('saving', () => {
    it('masks the digits while typing and still sends E.164', async () => {
      const user = userEvent.setup();
      api.patch.mockResolvedValue({ data: { ...student, phone: '+5511999998888' } });
      renderEditingProfile();

      const input = await typePhone(user, '11999998888');
      expect(input).toHaveValue('(11) 99999-8888');
      await clickSave(user);

      await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/me/profile', { phone: '+5511999998888' }));
    });

    it('sends a Brazilian number typed with mask as E.164 in PATCH /me/profile', async () => {
      const user = userEvent.setup();
      api.patch.mockResolvedValue({ data: { ...student, phone: '+5511999998888' } });
      renderEditingProfile();

      await typePhone(user, '(11) 99999-8888');
      await clickSave(user);

      await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/me/profile', { phone: '+5511999998888' }));
      await waitFor(() => expect(mockShowToast).toHaveBeenCalledWith(SUCCESS_MESSAGE, 'success'));
      expect(mockUpdateUser).toHaveBeenCalledWith(expect.objectContaining({ phone: '+5511999998888' }));
    });

    it('sends a foreign number typed with "+" and spaces as E.164', async () => {
      const user = userEvent.setup();
      api.patch.mockResolvedValue({ data: { ...student, phone: '+351912345678' } });
      renderEditingProfile();

      await typePhone(user, '+351 912 345 678');
      await clickSave(user);

      await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/me/profile', { phone: '+351912345678' }));
    });

    it('sends the phone for a trainer through PATCH /me/profile', async () => {
      const user = userEvent.setup();
      mockAuthUser(trainer, { isTrainer: true });
      api.patch.mockResolvedValue({ data: { ...trainer, phone: '+5511999998888' } });
      renderEditingProfile();

      await typePhone(user, '11999998888');
      await clickSave(user);

      await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/me/profile', { phone: '+5511999998888' }));
    });

    it('sends phone null when an existing phone is cleared', async () => {
      const user = userEvent.setup();
      mockAuthUser({ ...student, phone: '+5511999998888' });
      api.patch.mockResolvedValue({ data: { ...student, phone: null } });
      renderEditingProfile();

      await typePhone(user, '');
      await clickSave(user);

      await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/me/profile', { phone: null }));
    });

    it('does not send the phone when it is unchanged', async () => {
      const user = userEvent.setup();
      mockAuthUser({ ...student, phone: '+5511999998888' });
      api.patch.mockResolvedValue({ data: { ...student, phone: '+5511999998888', lastName: 'Costa' } });
      renderEditingProfile();

      const lastName = screen.getByLabelText('Sobrenome');
      await user.clear(lastName);
      await user.type(lastName, 'Costa');
      await clickSave(user);

      await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/me/profile', { lastName: 'Costa' }));
    });

    it('treats the same number typed in another format as unchanged', async () => {
      const user = userEvent.setup();
      mockAuthUser({ ...student, phone: '+5511999998888' });
      renderEditingProfile();

      await typePhone(user, '11999998888');
      await clickSave(user);

      expect(await screen.findByRole('button', { name: 'Editar' })).toBeInTheDocument();
      expect(api.patch).not.toHaveBeenCalled();
    });

    it('does not send a phone when the field was empty and stays empty', async () => {
      const user = userEvent.setup();
      api.patch.mockResolvedValue({ data: { ...student, lastName: 'Costa' } });
      renderEditingProfile();

      const lastName = screen.getByLabelText('Sobrenome');
      await user.clear(lastName);
      await user.type(lastName, 'Costa');
      await clickSave(user);

      await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/me/profile', { lastName: 'Costa' }));
    });
  });

  describe('validation', () => {
    it('flags an invalid phone on the field and sends no request', async () => {
      const user = userEvent.setup();
      renderEditingProfile();

      const input = await typePhone(user, '123');
      await clickSave(user);

      await waitFor(() => expect(input).toHaveAttribute('aria-invalid', 'true'));
      expect(input).toHaveAccessibleDescription();
      expect(api.patch).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: /^salvar$/i })).toBeInTheDocument();
      expect(mockShowToast).not.toHaveBeenCalledWith(SUCCESS_MESSAGE, 'success');
    });

    it('sends no request when an invalid phone comes with other valid changes', async () => {
      const user = userEvent.setup();
      renderEditingProfile();

      const lastName = screen.getByLabelText('Sobrenome');
      await user.clear(lastName);
      await user.type(lastName, 'Costa');
      const input = await typePhone(user, '+55119');
      await clickSave(user);

      await waitFor(() => expect(input).toHaveAttribute('aria-invalid', 'true'));
      expect(api.patch).not.toHaveBeenCalled();
    });

    it('saves after the invalid phone is corrected', async () => {
      const user = userEvent.setup();
      api.patch.mockResolvedValue({ data: { ...student, phone: '+5511999998888' } });
      renderEditingProfile();

      await typePhone(user, '123');
      await clickSave(user);
      await waitFor(() => expect(screen.getByLabelText(PHONE_LABEL)).toHaveAttribute('aria-invalid', 'true'));

      await typePhone(user, '(11) 99999-8888');
      await clickSave(user);

      await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/me/profile', { phone: '+5511999998888' }));
    });

    it('keeps the form open with an error toast when the PATCH fails', async () => {
      const user = userEvent.setup();
      api.patch.mockRejectedValue({ userMessage: 'Telefone inválido.' });
      renderEditingProfile();

      await typePhone(user, '(11) 99999-8888');
      await clickSave(user);

      await waitFor(() => expect(mockShowToast).toHaveBeenCalledWith('Telefone inválido.', 'error'));
      expect(api.patch).toHaveBeenCalledWith('/me/profile', { phone: '+5511999998888' });
      expect(screen.getByLabelText(PHONE_LABEL)).toBeInTheDocument();
    });
  });

  describe('trainer onboarding', () => {
    it('sends the trainer back to the dashboard when the phone completes the profile', async () => {
      const user = userEvent.setup();
      mockAuthUser(trainer, { isTrainer: true });
      api.patch.mockResolvedValue({ data: { ...trainer, phone: '+5511999998888' } });
      renderEditingProfile();

      await typePhone(user, '(11) 99999-8888');
      await clickSave(user);

      await waitFor(() => expect(screen.getByRole('status', { name: 'location' })).toHaveTextContent(/^\/$/));
    });
  });
});
