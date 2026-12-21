import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, within, fireEvent, waitFor } from '../../test/test-utils';
import BannerFormDrawer from './BannerFormDrawer';

const ERRORS = {
  title: 'Informe o título.',
  profiles: 'Selecione ao menos um perfil.',
  link: 'Use um link que comece com / ou https://.',
  cta: 'Informe o texto do botão.',
  dates: 'A data de término deve ser igual ou posterior à de início.',
};

const existing = {
  id: 'a',
  title: 'Plano Pro com desconto',
  description: 'Só até o fim do mês.',
  type: 'promo',
  imageUrl: 'https://cdn.example/banners/pro.png',
  imageKey: 'banners/pro.png',
  linkUrl: '/plans',
  ctaLabel: 'Ver planos',
  dismissPolicy: 'always',
  profiles: ['trainer'],
  planTiers: ['FREE'],
  startDate: '2026-12-01',
  endDate: '2026-12-31',
  isActive: true,
  order: 0,
  status: 'scheduled',
};

// Renders the drawer inside a router (the preview may render an in-app link).
const renderDrawer = (props = {}) => {
  const handlers = { onClose: vi.fn(), onSubmit: vi.fn().mockResolvedValue(undefined) };
  renderWithRouter(<BannerFormDrawer banner={null} {...handlers} {...props} />);
  return { ...handlers, ...props };
};

// Checks or unchecks a checkbox regardless of its default.
const setChecked = async (user, name, checked) => {
  const box = screen.getByRole('checkbox', { name });
  if (box.checked !== checked) await user.click(box);
};

// Fills the minimum valid form: title and the trainer profile only.
const fillValid = async (user, title = 'Novidade no app') => {
  await user.type(screen.getByLabelText('Título'), title);
  await setChecked(user, 'Treinador', true);
  await setChecked(user, 'Nutricionista', false);
};

// The live preview region and the AppBanner rendered inside it.
const previewBanner = () => {
  const preview = screen.getByRole('region', { name: 'Pré-visualização' });
  return { preview, appBanner: preview.querySelector('.ds-app-banner') };
};

// Clicks Salvar.
const save = (user) => user.click(screen.getByRole('button', { name: 'Salvar' }));

describe('BannerFormDrawer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    URL.createObjectURL = vi.fn(() => 'blob:local-preview');
    URL.revokeObjectURL = vi.fn();
  });

  describe('layout', () => {
    it('opens as a Drawer titled "Novo banner" for a new banner', () => {
      renderDrawer();

      const drawer = screen.getByRole('dialog', { name: 'Novo banner' });
      expect(drawer).toHaveClass('ds-drawer');
    });

    it('wraps the text, link and date controls in .field with .input', () => {
      renderDrawer();

      ['Título', 'Descrição', 'Link', 'Texto do botão', 'Data de início', 'Data de término'].forEach((label) => {
        const input = screen.getByLabelText(label);
        expect(input).toHaveClass('input');
        expect(input.closest('.field')).not.toBeNull();
      });
      expect(screen.getByLabelText('Data de início')).toHaveAttribute('type', 'date');
      expect(screen.getByLabelText('Data de término')).toHaveAttribute('type', 'date');
    });

    it('uses Segmented controls for the type and the dismiss policy', async () => {
      const user = userEvent.setup();
      renderDrawer();

      const typeSegmented = screen.getByRole('tablist', { name: 'Tipo do banner' });
      expect(typeSegmented).toHaveClass('segmented');
      ['Informação', 'Alerta', 'Perigo', 'Promoção', 'Novidade'].forEach((name) => {
        expect(within(typeSegmented).getByRole('tab', { name })).toBeInTheDocument();
      });
      const dismissSegmented = screen.getByRole('tablist', { name: 'Pode ser fechado' });
      expect(dismissSegmented).toHaveClass('segmented');
      ['Nunca', 'Na sessão', 'Sempre'].forEach((name) => {
        expect(within(dismissSegmented).getByRole('tab', { name })).toBeInTheDocument();
      });

      await user.click(within(typeSegmented).getByRole('tab', { name: 'Alerta' }));
      expect(within(typeSegmented).getByRole('tab', { name: 'Alerta' })).toHaveAttribute('aria-selected', 'true');
      await user.click(within(dismissSegmented).getByRole('tab', { name: 'Sempre' }));
      expect(within(dismissSegmented).getByRole('tab', { name: 'Sempre' })).toHaveAttribute('aria-selected', 'true');
    });

    it('uses a Toggle for Ativo that flips on click', async () => {
      const user = userEvent.setup();
      renderDrawer();

      const toggle = screen.getByRole('switch', { name: 'Ativo' });
      expect(toggle).toHaveClass('toggle');
      const before = toggle.getAttribute('aria-checked');

      await user.click(toggle);

      expect(toggle).toHaveAttribute('aria-checked', before === 'true' ? 'false' : 'true');
    });

    it('offers profile and plan checkboxes', () => {
      renderDrawer();

      ['Treinador', 'Nutricionista', 'Grátis', 'Starter', 'Pro', 'Diamond', 'Beta'].forEach((name) => {
        expect(screen.getByRole('checkbox', { name })).toBeInTheDocument();
      });
    });

    it('offers no Platinum plan checkbox: the tier left the sale', () => {
      renderDrawer();

      expect(screen.queryByRole('checkbox', { name: 'Platinum' })).not.toBeInTheDocument();
    });

    it('renders the ImageFileUpload picker', () => {
      renderDrawer();

      expect(screen.getByLabelText('Selecionar imagem')).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp');
    });

    it('calls onClose on Cancelar without submitting', async () => {
      const user = userEvent.setup();
      const { onClose, onSubmit } = renderDrawer();

      await user.click(screen.getByRole('button', { name: 'Cancelar' }));

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onSubmit).not.toHaveBeenCalled();
    });
  });

  describe('live preview', () => {
    it('renders an AppBanner that follows the title, description and type', async () => {
      const user = userEvent.setup();
      renderDrawer();

      await user.type(screen.getByLabelText('Título'), 'Novo relatório');
      await user.type(screen.getByLabelText('Descrição'), 'Veja a evolução da turma');
      await user.click(screen.getByRole('tab', { name: 'Novidade' }));

      const { preview, appBanner } = previewBanner();
      expect(appBanner).not.toBeNull();
      expect(appBanner).toHaveClass('ds-app-banner--feature');
      expect(within(preview).getByText('Novo relatório')).toBeInTheDocument();
      expect(within(preview).getByText('Veja a evolução da turma')).toBeInTheDocument();
      expect(within(preview).getByText('Novo')).toHaveClass('badge');

      await user.click(screen.getByRole('tab', { name: 'Promoção' }));
      expect(previewBanner().appBanner).toHaveClass('ds-app-banner--promo');
    });

    it('shows the CTA in the preview once link and CTA are filled', async () => {
      const user = userEvent.setup();
      renderDrawer();

      await user.type(screen.getByLabelText('Link'), 'https://teufit.com.br');
      await user.type(screen.getByLabelText('Texto do botão'), 'Saiba mais');

      const { preview } = previewBanner();
      expect(within(preview).getByRole('link', { name: 'Saiba mais' })).toHaveAttribute('href', 'https://teufit.com.br');
    });

    it('previews the close button unless the policy is "Nunca"', async () => {
      const user = userEvent.setup();
      renderDrawer();

      await user.click(screen.getByRole('tab', { name: 'Nunca' }));
      expect(within(previewBanner().preview).queryByRole('button', { name: 'Fechar aviso' })).not.toBeInTheDocument();

      await user.click(screen.getByRole('tab', { name: 'Sempre' }));
      expect(within(previewBanner().preview).getByRole('button', { name: 'Fechar aviso' })).toHaveClass('icon-button');
    });
  });

  describe('validation', () => {
    it('requires the title', async () => {
      const user = userEvent.setup();
      const { onSubmit } = renderDrawer();
      await setChecked(user, 'Treinador', true);

      await save(user);

      expect(await screen.findByText(ERRORS.title)).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('requires at least one profile', async () => {
      const user = userEvent.setup();
      const { onSubmit } = renderDrawer();
      await user.type(screen.getByLabelText('Título'), 'Aviso');
      await setChecked(user, 'Treinador', false);
      await setChecked(user, 'Nutricionista', false);

      await save(user);

      expect(await screen.findByText(ERRORS.profiles)).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it.each(['www.teufit.com.br', 'http://teufit.com.br', 'trainer/students'])('rejects the link "%s"', async (link) => {
      const user = userEvent.setup();
      const { onSubmit } = renderDrawer();
      await fillValid(user);
      await user.type(screen.getByLabelText('Link'), link);
      await user.type(screen.getByLabelText('Texto do botão'), 'Abrir');

      await save(user);

      expect(await screen.findByText(ERRORS.link)).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('requires the CTA text when a link is set', async () => {
      const user = userEvent.setup();
      const { onSubmit } = renderDrawer();
      await fillValid(user);
      await user.type(screen.getByLabelText('Link'), '/trainer/students');

      await save(user);

      expect(await screen.findByText(ERRORS.cta)).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('rejects an end date before the start date', async () => {
      const user = userEvent.setup();
      const { onSubmit } = renderDrawer();
      await fillValid(user);
      fireEvent.change(screen.getByLabelText('Data de início'), { target: { value: '2026-12-10' } });
      fireEvent.change(screen.getByLabelText('Data de término'), { target: { value: '2026-12-01' } });

      await save(user);

      expect(await screen.findByText(ERRORS.dates)).toBeInTheDocument();
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('accepts an end date equal to the start date', async () => {
      const user = userEvent.setup();
      const { onSubmit } = renderDrawer();
      await fillValid(user);
      fireEvent.change(screen.getByLabelText('Data de início'), { target: { value: '2026-12-10' } });
      fireEvent.change(screen.getByLabelText('Data de término'), { target: { value: '2026-12-10' } });

      await save(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(screen.queryByText(ERRORS.dates)).not.toBeInTheDocument();
    });
  });

  describe('submit', () => {
    it('submits the filled values of a new banner', async () => {
      const user = userEvent.setup();
      const { onSubmit } = renderDrawer();
      await fillValid(user, 'Conheça o Pro');
      await user.type(screen.getByLabelText('Descrição'), 'Mais alunos');
      await user.click(screen.getByRole('tab', { name: 'Promoção' }));
      await user.click(screen.getByRole('tab', { name: 'Na sessão' }));
      await user.type(screen.getByLabelText('Link'), '/plans');
      await user.type(screen.getByLabelText('Texto do botão'), 'Ver planos');
      await setChecked(user, 'Grátis', true);
      fireEvent.change(screen.getByLabelText('Data de início'), { target: { value: '2026-12-01' } });
      fireEvent.change(screen.getByLabelText('Data de término'), { target: { value: '2026-12-31' } });

      await save(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(onSubmit.mock.calls[0][0]).toEqual(
        expect.objectContaining({
          title: 'Conheça o Pro',
          description: 'Mais alunos',
          type: 'promo',
          dismissPolicy: 'session',
          linkUrl: '/plans',
          ctaLabel: 'Ver planos',
          profiles: ['trainer'],
          planTiers: ['FREE'],
          startDate: '2026-12-01',
          endDate: '2026-12-31',
        })
      );
    });

    it('submits isActive false after switching Ativo off', async () => {
      const user = userEvent.setup();
      const { onSubmit } = renderDrawer();
      await fillValid(user);
      const toggle = screen.getByRole('switch', { name: 'Ativo' });
      if (toggle.getAttribute('aria-checked') === 'true') await user.click(toggle);

      await save(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(onSubmit.mock.calls[0][0]).toEqual(expect.objectContaining({ isActive: false }));
    });

    it('submits the picked image file as imageFile', async () => {
      const user = userEvent.setup();
      const { onSubmit } = renderDrawer();
      await fillValid(user);
      const file = new File(['x'], 'banner.png', { type: 'image/png' });

      await user.upload(screen.getByLabelText('Selecionar imagem'), file);
      await save(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(onSubmit.mock.calls[0][0]).toEqual(expect.objectContaining({ imageFile: file }));
    });

    it('shows "Carregando..." and disables saving while onSubmit runs', async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn(() => new Promise(() => {}));
      renderDrawer({ onSubmit });
      await fillValid(user);

      await save(user);

      const busy = await screen.findByRole('button', { name: 'Carregando...' });
      expect(busy).toBeDisabled();
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    it('shows the error.userMessage and stays open when onSubmit fails', async () => {
      const user = userEvent.setup();
      const onSubmit = vi.fn().mockRejectedValue({ userMessage: 'Link inválido para o banner.' });
      const { onClose } = renderDrawer({ onSubmit });
      await fillValid(user);

      await save(user);

      expect(await screen.findByText('Link inválido para o banner.')).toBeInTheDocument();
      expect(screen.getByRole('dialog', { name: 'Novo banner' })).toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled();
    });
  });

  describe('edit', () => {
    it('opens "Editar banner" prefilled with the banner', () => {
      renderDrawer({ banner: existing });

      expect(screen.getByRole('dialog', { name: 'Editar banner' })).toBeInTheDocument();
      expect(screen.getByLabelText('Título')).toHaveValue(existing.title);
      expect(screen.getByLabelText('Descrição')).toHaveValue(existing.description);
      expect(screen.getByLabelText('Link')).toHaveValue('/plans');
      expect(screen.getByLabelText('Texto do botão')).toHaveValue('Ver planos');
      expect(screen.getByLabelText('Data de início')).toHaveValue('2026-12-01');
      expect(screen.getByLabelText('Data de término')).toHaveValue('2026-12-31');
      expect(screen.getByRole('tab', { name: 'Promoção' })).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('tab', { name: 'Sempre' })).toHaveAttribute('aria-selected', 'true');
      expect(screen.getByRole('checkbox', { name: 'Treinador' })).toBeChecked();
      expect(screen.getByRole('checkbox', { name: 'Nutricionista' })).not.toBeChecked();
      expect(screen.getByRole('checkbox', { name: 'Grátis' })).toBeChecked();
      expect(screen.getByRole('checkbox', { name: 'Pro' })).not.toBeChecked();
      expect(screen.getByRole('switch', { name: 'Ativo' })).toHaveAttribute('aria-checked', 'true');
      expect(screen.getByRole('img', { name: 'Pré-visualização da imagem' })).toHaveAttribute('src', existing.imageUrl);
      expect(previewBanner().appBanner).toHaveClass('ds-app-banner--promo');
    });

    it('submits the edited values', async () => {
      const user = userEvent.setup();
      const { onSubmit } = renderDrawer({ banner: existing });
      const title = screen.getByLabelText('Título');
      await user.clear(title);
      await user.type(title, 'Pro pela metade do preço');

      await save(user);

      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
      expect(onSubmit.mock.calls[0][0]).toEqual(
        expect.objectContaining({
          title: 'Pro pela metade do preço',
          type: 'promo',
          dismissPolicy: 'always',
          linkUrl: '/plans',
          ctaLabel: 'Ver planos',
          profiles: ['trainer'],
          planTiers: ['FREE'],
          startDate: '2026-12-01',
          endDate: '2026-12-31',
          isActive: true,
        })
      );
    });
  });
});
