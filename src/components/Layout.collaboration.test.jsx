import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
import { renderWithRouter, screen, within } from '../test/test-utils';
import Layout from './Layout';
import { useAuth } from '../contexts/AuthContext';
import { useAiChat } from '../contexts/AiChatContext';
import { useToast } from '../contexts/ToastContext';
import api from '../api/axios';
import { makePlan } from '../test/platformPlanFixtures';
import {
  actingAs,
  makeCollaboration,
  makeOwnerPlan,
  makePermissions,
  notActing,
} from '../test/collaborationFixtures';

// Mock of useCollaboration; each test sets what it returns.
const mockUseCollaboration = vi.hoisted(() => vi.fn());

vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../contexts/AiChatContext', () => ({ useAiChat: vi.fn() }));
vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../contexts/CollaborationContext', () => ({ useCollaboration: mockUseCollaboration }));
vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const ANA = makeCollaboration({
  id: 'collab-1',
  owner: { name: 'Ana Costa', avatarUrl: null },
  permissions: makePermissions({ students: 'view', anamneses: 'view', finance: 'edit' }),
  ownerPlan: makeOwnerPlan(),
});
const DIEGO = makeCollaboration({ id: 'collab-2', owner: { name: 'Diego Reis', avatarUrl: null } });

// Shows the current pathname so navigation can be asserted through the router.
const LocationProbe = () => <output aria-label="location">{useLocation().pathname}</output>;

// Signs in a verified user with the given roles and own platform plan.
const signIn = ({ roles = ['TRAINER'], platformPlan = makePlan({ tier: 'DIAMOND', limits: { ...makePlan().limits, collaboratorCap: 5 } }) } = {}) => {
  vi.mocked(useAuth).mockReturnValue({
    user: { id: 'user-1', firstName: 'Bruno', lastName: 'Lima', email: 'bruno@exemplo.com', emailVerified: true, roles, platformPlan },
    isAuthenticated: true,
    logout: vi.fn(),
    hasRole: (role) => roles.includes(role.toUpperCase()),
    updateUser: vi.fn(),
    refreshUser: vi.fn().mockResolvedValue(null),
  });
};

// Renders the layout around a page placeholder at `route`.
const renderLayout = (route = '/') => renderWithRouter(
  <Layout>
    <span>Conteúdo da página</span>
    <LocationProbe />
  </Layout>,
  { route },
);

// Desktop sidebar of the layout.
const sidebar = () => screen.getByRole('complementary');

// Opens the profile switcher of the sidebar user block and returns its popover.
const openSidebarSwitcher = async (user) => {
  await user.click(within(sidebar()).getByRole('button', { name: /trocar perfil/i }));
  const popover = await screen.findByRole('dialog');
  expect(popover).toHaveClass('ds-popover');
  return popover;
};

// Opens the mobile "Perfil" sheet (and its switcher, when it sits behind a "Trocar perfil" button).
const openMobileSwitcher = async (user) => {
  const bottomNav = screen.getByRole('navigation', { name: 'Navegação principal' });
  await user.click(within(bottomNav).getByRole('button', { name: 'Perfil' }));
  const sheet = await screen.findByRole('dialog');
  const trigger = within(sheet).queryByRole('button', { name: /trocar perfil/i });
  if (trigger) await user.click(trigger);
};

describe('Layout — collaborations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    vi.mocked(useAiChat).mockReturnValue({ loading: false, hasNewResponse: false });
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    vi.mocked(api.get).mockResolvedValue({ data: {} });
    vi.mocked(api.post).mockResolvedValue({ data: {} });
    signIn();
  });

  describe('profile switcher in the sidebar user block (criterion 22)', () => {
    it('lists "Meu perfil" and one entry per active collaboration with the owner name, in a DS Popover', async () => {
      const user = userEvent.setup();
      mockUseCollaboration.mockReturnValue(notActing({ collaborations: [ANA, DIEGO] }));
      renderLayout();

      const popover = await openSidebarSwitcher(user);

      expect(within(popover).getByRole('button', { name: /meu perfil/i })).toBeInTheDocument();
      expect(within(popover).getByRole('button', { name: /Ana Costa/ })).toBeInTheDocument();
      expect(within(popover).getByRole('button', { name: /Diego Reis/ })).toBeInTheDocument();
    });

    it("switches into a collaboration when its owner's entry is chosen", async () => {
      const user = userEvent.setup();
      const collaboration = notActing({ collaborations: [ANA, DIEGO] });
      mockUseCollaboration.mockReturnValue(collaboration);
      renderLayout();

      const popover = await openSidebarSwitcher(user);
      await user.click(within(popover).getByRole('button', { name: /Diego Reis/ }));

      expect(collaboration.switchTo).toHaveBeenCalledWith('collab-2');
      expect(collaboration.exit).not.toHaveBeenCalled();
    });

    it('goes back to the own profile when "Meu perfil" is chosen while acting', async () => {
      const user = userEvent.setup();
      const collaboration = actingAs(ANA, { collaborations: [ANA, DIEGO] });
      mockUseCollaboration.mockReturnValue(collaboration);
      renderLayout('/trainer/students');

      const popover = await openSidebarSwitcher(user);
      await user.click(within(popover).getByRole('button', { name: /meu perfil/i }));

      expect(collaboration.exit).toHaveBeenCalledTimes(1);
      expect(collaboration.switchTo).not.toHaveBeenCalled();
    });

    it('offers no switcher to a user without active collaborations', () => {
      mockUseCollaboration.mockReturnValue(notActing({ collaborations: [] }));
      renderLayout();

      expect(within(sidebar()).queryByRole('button', { name: /trocar perfil/i })).not.toBeInTheDocument();
    });
  });

  describe('profile switcher on mobile (criterion 22)', () => {
    it("switches into a collaboration from the Perfil sheet by the owner's name", async () => {
      const user = userEvent.setup();
      const collaboration = notActing({ collaborations: [ANA, DIEGO] });
      mockUseCollaboration.mockReturnValue(collaboration);
      renderLayout();

      await openMobileSwitcher(user);
      await user.click(await screen.findByRole('button', { name: /Ana Costa/ }));

      expect(collaboration.switchTo).toHaveBeenCalledWith('collab-1');
    });
  });

  describe('acting banner (criterion 24)', () => {
    it('shows a DS Banner "Você está na conta de {owner}" whose "Voltar ao meu perfil" exits', async () => {
      const user = userEvent.setup();
      const collaboration = actingAs(ANA);
      mockUseCollaboration.mockReturnValue(collaboration);
      renderLayout('/trainer/students');

      const banner = screen.getByText(/Você está na conta de Ana Costa/).closest('.ds-banner');
      expect(banner).not.toBeNull();
      await user.click(within(banner).getByRole('button', { name: 'Voltar ao meu perfil' }));

      expect(collaboration.exit).toHaveBeenCalledTimes(1);
    });

    it('shows no acting banner on the own profile', () => {
      mockUseCollaboration.mockReturnValue(notActing({ collaborations: [ANA] }));
      renderLayout('/trainer/students');

      expect(screen.queryByText(/Você está na conta de/)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Voltar ao meu perfil' })).not.toBeInTheDocument();
    });
  });

  describe('nav while acting (criterion 24)', () => {
    it('lists only the areas with view or edit and hides the owner-only entries', () => {
      signIn({ roles: ['TRAINER', 'NUTRITIONIST'] });
      mockUseCollaboration.mockReturnValue(actingAs(ANA));
      renderLayout('/trainer/anamneses');

      const nav = within(sidebar());
      expect(nav.getByRole('link', { name: 'Meus Alunos' })).toBeInTheDocument();
      expect(nav.getByRole('link', { name: 'Anamneses' })).toBeInTheDocument();
      expect(nav.getByRole('link', { name: /Financeiro/ })).toBeInTheDocument();
      ['Campeonatos', 'iArnold', 'Rotinas', 'Treinos únicos', 'Exercícios', 'Técnicas avançadas', 'Colaboradores', 'Assinatura', 'Meus Pacientes']
        .forEach((name) => expect(nav.queryByRole('link', { name })).not.toBeInTheDocument());
    });

    it('drops "Meus Alunos" from the mobile bottom navigation when students is none', () => {
      mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions({ finance: 'view' }) })));
      renderLayout('/financeiro');

      const bottomNav = screen.getByRole('navigation', { name: 'Navegação principal' });
      expect(within(bottomNav).queryByRole('link', { name: 'Meus Alunos' })).not.toBeInTheDocument();
      expect(within(bottomNav).queryByRole('button', { name: 'Biblioteca' })).not.toBeInTheDocument();
    });

    it('keeps the full trainer nav and offers "Colaboradores" to a DIAMOND owner on the own profile', () => {
      mockUseCollaboration.mockReturnValue(notActing());
      renderLayout('/');

      const nav = within(sidebar());
      expect(nav.getByRole('link', { name: 'Campeonatos' })).toBeInTheDocument();
      expect(nav.getByRole('link', { name: 'Colaboradores' })).toHaveAttribute('href', '/colaboradores');
    });

    it('hides "Ranking de Constância" while acting without challenges access', () => {
      mockUseCollaboration.mockReturnValue(actingAs(ANA));
      renderLayout('/trainer/students');

      expect(within(sidebar()).queryByRole('link', { name: 'Ranking de Constância' })).not.toBeInTheDocument();
    });

    it('shows "Ranking de Constância" while acting with challenges: view', () => {
      mockUseCollaboration.mockReturnValue(actingAs(makeCollaboration({ permissions: makePermissions({ challenges: 'view' }) })));
      renderLayout('/trainer/challenges');

      const nav = within(sidebar());
      expect(nav.getByRole('link', { name: 'Ranking de Constância' })).toHaveAttribute('href', '/trainer/consistency-ranking');
      expect(nav.getByRole('link', { name: 'Campeonatos' })).toBeInTheDocument();
    });

    it('shows "Ranking de Constância" to a non-admin trainer on the own profile', () => {
      mockUseCollaboration.mockReturnValue(notActing());
      renderLayout('/');

      expect(within(sidebar()).getByRole('link', { name: 'Ranking de Constância' })).toHaveAttribute('href', '/trainer/consistency-ranking');
    });
  });
});
