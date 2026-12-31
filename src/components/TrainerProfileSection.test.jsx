import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithRouter } from '../test/test-utils';
import TrainerProfileSection from './TrainerProfileSection';
import { useToast } from '../contexts/ToastContext';
import api from '../api/axios';
import { t } from '../i18n';

vi.mock('../contexts/ToastContext', () => ({
  useToast: vi.fn(),
}));

vi.mock('../api/axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const mockShowToast = vi.fn();

const mockTrainerData = {
  serviceMode: 'hybrid',
  socialNetworks: {
    instagram: '@trainer',
    facebook: 'trainer.fb',
    whatsapp: '+5511999999999',
  },
};

// Trainer payload with the given saved WhatsApp.
const trainerWithWhatsapp = (whatsapp) => ({
  ...mockTrainerData,
  socialNetworks: { ...mockTrainerData.socialNetworks, whatsapp },
});

// Opens the edit form once the profile has loaded.
const openEditForm = async (user) => user.click(await screen.findByRole('button', { name: /^editar$/i }));

// Saves the form and returns the WhatsApp sent in PATCH /trainer.
const saveAndGetSentWhatsapp = async (user) => {
  await user.click(screen.getByRole('button', { name: /^salvar$/i }));
  await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/trainer', expect.anything()));
  return api.patch.mock.lastCall[1].socials.whatsapp;
};

describe('TrainerProfileSection', () => {
  beforeEach(() => {
    mockShowToast.mockReset();
    vi.mocked(useToast).mockReturnValue({ showToast: mockShowToast });
    api.get.mockResolvedValue({ data: mockTrainerData });
    api.patch.mockReset();
  });

  it('shows loading while profile is being fetched', async () => {
    let resolveProfile;
    const profilePromise = new Promise((resolve) => {
      resolveProfile = resolve;
    });
    api.get.mockReturnValue(profilePromise);

    renderWithRouter(<TrainerProfileSection />);

    expect(screen.getByText('Carregando...')).toBeInTheDocument();

    resolveProfile({ data: mockTrainerData });

    await waitFor(() => {
      expect(screen.getByText('Informações do treinador')).toBeInTheDocument();
    });
  });

  it('displays service mode as a badge in the header', async () => {
    renderWithRouter(<TrainerProfileSection />);

    await waitFor(() => {
      expect(screen.getByText('Híbrido')).toBeInTheDocument();
    });
  });

  it.each([
    ['online', 'Online'],
    ['in_person', 'Presencial'],
    ['hybrid', 'Híbrido'],
  ])('renders the %s mode as a DS brand tag', async (serviceMode, label) => {
    api.get.mockResolvedValue({ data: { ...mockTrainerData, serviceMode } });

    renderWithRouter(<TrainerProfileSection />);

    expect(await screen.findByText(label)).toHaveClass('badge', 'badge--tag', 'badge--brand');
  });

  it('titles the card with type-h3 and the section with type-h4', async () => {
    renderWithRouter(<TrainerProfileSection />);

    expect(await screen.findByRole('heading', { level: 2, name: 'Informações do treinador' })).toHaveClass('type-h3');
    expect(screen.getByRole('heading', { level: 3, name: 'Redes sociais e contato' })).toHaveClass('type-h4');
  });

  it('shows the saved WhatsApp formatted in view mode', async () => {
    renderWithRouter(<TrainerProfileSection />);

    expect(await screen.findByText('(11) 99999-9999')).toBeInTheDocument();
    expect(screen.queryByText('+5511999999999')).not.toBeInTheDocument();
  });

  it('labels every form field with the DS field markup', async () => {
    const user = userEvent.setup();
    renderWithRouter(<TrainerProfileSection />);
    await openEditForm(user);

    expect(screen.getByLabelText(/^modo de atendimento$/i)).toHaveAttribute('role', 'combobox');
    [['Instagram', '@trainer'], ['Facebook', 'trainer.fb'], ['WhatsApp', '(11) 99999-9999']].forEach(([label, value]) => {
      const input = screen.getByLabelText(label);
      expect(input).toHaveValue(value);
      expect(input).toHaveClass('input');
      expect(input.closest('.field')).toBeInTheDocument();
      expect(screen.getByText(label)).toHaveClass('field-label');
    });
  });

  it('does not render its own h1 page title', async () => {
    renderWithRouter(<TrainerProfileSection />);

    await waitFor(() => {
      expect(screen.getByText('Informações do treinador')).toBeInTheDocument();
    });

    expect(screen.queryByText('Perfil do Treinador')).not.toBeInTheDocument();
  });

  it('hides empty social fields and shows empty count', async () => {
    api.get.mockResolvedValue({
      data: { serviceMode: 'online', socialNetworks: { instagram: '', facebook: '', whatsapp: '' } },
    });

    renderWithRouter(<TrainerProfileSection />);

    await waitFor(() => {
      expect(screen.queryAllByText('Não informado').length).toBe(0);
      expect(screen.getByText(/campos não preenchidos/)).toBeInTheDocument();
    });
  });

  it('shows Edit button in view mode', async () => {
    renderWithRouter(<TrainerProfileSection />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^editar$/i })).toHaveClass('btn', 'btn--secondary');
    });
  });

  it('switches to edit mode and shows form inputs', async () => {
    const user = userEvent.setup();
    renderWithRouter(<TrainerProfileSection />);

    await waitFor(() => screen.getByRole('button', { name: /^editar$/i }));
    await user.click(screen.getByRole('button', { name: /^editar$/i }));

    expect(screen.getByRole('button', { name: /^salvar$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /cancelar/i })).toBeInTheDocument();
  });

  it('pre-fills edit form with existing trainer data from socialNetworks', async () => {
    const user = userEvent.setup();
    renderWithRouter(<TrainerProfileSection />);

    await waitFor(() => screen.getByRole('button', { name: /^editar$/i }));
    await user.click(screen.getByRole('button', { name: /^editar$/i }));

    expect(screen.getByDisplayValue('@trainer')).toBeInTheDocument();
    expect(screen.getByDisplayValue('trainer.fb')).toBeInTheDocument();
  });

  it('returns to view mode and restores data when Cancel is clicked', async () => {
    const user = userEvent.setup();
    renderWithRouter(<TrainerProfileSection />);

    await waitFor(() => screen.getByRole('button', { name: /^editar$/i }));
    await user.click(screen.getByRole('button', { name: /^editar$/i }));

    const instagramInput = screen.getByDisplayValue('@trainer');
    await user.clear(instagramInput);
    await user.type(instagramInput, '@changed');

    await user.click(screen.getByRole('button', { name: /cancelar/i }));

    expect(screen.queryByRole('button', { name: /^salvar$/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^editar$/i })).toBeInTheDocument();
    expect(screen.getByText('@trainer')).toBeInTheDocument();
  });

  it('disables inputs during loading', async () => {
    const user = userEvent.setup();
    let resolveUpdate;
    api.patch.mockReturnValue(new Promise((resolve) => { resolveUpdate = resolve; }));

    renderWithRouter(<TrainerProfileSection />);

    await waitFor(() => screen.getByRole('button', { name: /^editar$/i }));
    await user.click(screen.getByRole('button', { name: /^editar$/i }));
    await user.click(screen.getByRole('button', { name: /^salvar$/i }));

    expect(screen.getByRole('button', { name: /salvando/i })).toBeDisabled();

    resolveUpdate({ data: mockTrainerData });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^editar$/i })).toBeInTheDocument();
    });
  });

  it('calls PATCH /trainer with nested body and shows success toast on submit', async () => {
    const user = userEvent.setup();
    api.patch.mockResolvedValue({ data: mockTrainerData });

    renderWithRouter(<TrainerProfileSection />);

    await waitFor(() => screen.getByRole('button', { name: /^editar$/i }));
    await user.click(screen.getByRole('button', { name: /^editar$/i }));
    await user.click(screen.getByRole('button', { name: /^salvar$/i }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/trainer', {
        trainer: { serviceMode: 'hybrid' },
        socials: {
          instagram: '@trainer',
          facebook: 'trainer.fb',
          whatsapp: '+5511999999999',
        },
      });
      expect(mockShowToast).toHaveBeenCalledWith(
        'Perfil do treinador atualizado com sucesso!',
        'success'
      );
    });
  });

  it('shows error toast when update fails', async () => {
    const user = userEvent.setup();
    api.patch.mockRejectedValue({
      userMessage: 'Erro ao atualizar.',
      response: { status: 500 },
    });

    renderWithRouter(<TrainerProfileSection />);

    await waitFor(() => screen.getByRole('button', { name: /^editar$/i }));
    await user.click(screen.getByRole('button', { name: /^editar$/i }));
    await user.click(screen.getByRole('button', { name: /^salvar$/i }));

    await waitFor(() => {
      expect(mockShowToast).toHaveBeenCalledWith('Erro ao atualizar.', 'error');
    });
  });

  it('renders social media under "Redes sociais e contato" sub-section', async () => {
    renderWithRouter(<TrainerProfileSection />);

    await waitFor(() => {
      expect(screen.getByText('Redes sociais e contato')).toBeInTheDocument();
    });

    expect(screen.getByText('@trainer')).toBeInTheDocument();
    expect(screen.getByText('trainer.fb')).toBeInTheDocument();
  });

  it('shows the "Completo" DS tag when all social fields are filled', async () => {
    renderWithRouter(<TrainerProfileSection />);

    expect(await screen.findByText('Completo')).toHaveClass('badge', 'badge--tag', 'badge--success');
    expect(screen.queryByLabelText('Seção completa')).not.toBeInTheDocument();
  });

  it('shows "Incompleto" when social fields are partially empty', async () => {
    api.get.mockResolvedValue({
      data: {
        serviceMode: 'hybrid',
        socialNetworks: { instagram: '@trainer', facebook: '', whatsapp: '' },
      },
    });

    renderWithRouter(<TrainerProfileSection />);

    await waitFor(() => {
      expect(screen.getByText('Incompleto')).toHaveClass('badge', 'badge--tag', 'badge--warning');
    });
  });

  it('renders social info in stacked layout', async () => {
    renderWithRouter(<TrainerProfileSection />);

    await waitFor(() => {
      expect(screen.getByText('Instagram')).toBeInTheDocument();
      expect(screen.getByText('@trainer')).toBeInTheDocument();
    });
  });

  it('shows only filled social fields and empty count for others', async () => {
    api.get.mockResolvedValue({
      data: {
        serviceMode: 'hybrid',
        socialNetworks: { instagram: '@trainer', facebook: '', whatsapp: '' },
      },
    });

    renderWithRouter(<TrainerProfileSection />);

    await waitFor(() => {
      expect(screen.getByText('@trainer')).toBeInTheDocument();
      expect(screen.queryByText('trainer.fb')).not.toBeInTheDocument();
      expect(screen.getByText(/campo.*não preenchido/)).toBeInTheDocument();
    });
  });

  it('handles missing socialNetworks gracefully', async () => {
    api.get.mockResolvedValue({
      data: { serviceMode: 'online' },
    });

    renderWithRouter(<TrainerProfileSection />);

    await waitFor(() => {
      expect(screen.getByText(/campos não preenchidos/)).toBeInTheDocument();
    });
  });

  describe('WhatsApp field', () => {
    beforeEach(() => {
      api.patch.mockResolvedValue({ data: mockTrainerData });
    });

    it('is a labelled tel input prefilled with the formatted saved number', async () => {
      const user = userEvent.setup();
      renderWithRouter(<TrainerProfileSection />);
      await openEditForm(user);

      const input = screen.getByLabelText('WhatsApp');
      expect(input).toHaveAttribute('type', 'tel');
      expect(input).toHaveAttribute('placeholder', t('profile.phone.placeholder'));
      expect(input).toHaveValue('(11) 99999-9999');
    });

    it('masks a changed number and sends it as E.164', async () => {
      const user = userEvent.setup();
      renderWithRouter(<TrainerProfileSection />);
      await openEditForm(user);

      const input = screen.getByLabelText('WhatsApp');
      await user.clear(input);
      await user.type(input, '11988887777');

      expect(input).toHaveValue('(11) 98888-7777');
      expect(await saveAndGetSentWhatsapp(user)).toBe('+5511988887777');
    });

    it('sends an incomplete number as shown in the field', async () => {
      const user = userEvent.setup();
      renderWithRouter(<TrainerProfileSection />);
      await openEditForm(user);

      const input = screen.getByLabelText('WhatsApp');
      await user.clear(input);
      await user.type(input, '119');

      expect(await saveAndGetSentWhatsapp(user)).toBe('(11) 9');
    });

    it('sends an empty string when the number is cleared', async () => {
      const user = userEvent.setup();
      renderWithRouter(<TrainerProfileSection />);
      await openEditForm(user);

      await user.clear(screen.getByLabelText('WhatsApp'));

      expect(await saveAndGetSentWhatsapp(user)).toBe('');
    });

    it('re-sends an untouched legacy number exactly as saved', async () => {
      const user = userEvent.setup();
      api.get.mockResolvedValue({ data: trainerWithWhatsapp('11 99999-9999') });
      renderWithRouter(<TrainerProfileSection />);
      await openEditForm(user);

      expect(await saveAndGetSentWhatsapp(user)).toBe('11 99999-9999');
    });

    it('restores the formatted saved number after Cancel', async () => {
      const user = userEvent.setup();
      renderWithRouter(<TrainerProfileSection />);
      await openEditForm(user);

      await user.clear(screen.getByLabelText('WhatsApp'));
      await user.click(screen.getByRole('button', { name: /cancelar/i }));
      await openEditForm(user);

      expect(screen.getByLabelText('WhatsApp')).toHaveValue('(11) 99999-9999');
    });

    it('shows the newly saved number formatted when edited again', async () => {
      const user = userEvent.setup();
      api.patch.mockResolvedValue({ data: trainerWithWhatsapp('+5511988887777') });
      renderWithRouter(<TrainerProfileSection />);
      await openEditForm(user);
      await user.click(screen.getByRole('button', { name: /^salvar$/i }));
      await openEditForm(user);

      expect(screen.getByLabelText('WhatsApp')).toHaveValue('(11) 98888-7777');
    });
  });
});
