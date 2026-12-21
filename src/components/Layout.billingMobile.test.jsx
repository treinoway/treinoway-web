import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
import { renderWithRouter, screen, within, waitFor } from '../test/test-utils';
import Layout from './Layout';
import { useAuth } from '../contexts/AuthContext';
import { useAiChat } from '../contexts/AiChatContext';
import { useToast } from '../contexts/ToastContext';
import api from '../api/axios';
import { makePlan, makeTrialPlan, pinBillingClock } from '../test/platformPlanFixtures';

vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../contexts/AiChatContext', () => ({ useAiChat: vi.fn() }));
vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));

vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

// Shows the current pathname so navigation can be asserted through the router.
const LocationProbe = () => {
  const location = useLocation();
  return <output aria-label="location">{location.pathname}</output>;
};

// Signs in a verified user with the given roles and platform plan (as `/me` returns it).
const signIn = ({ roles = ['TRAINER'], platformPlan } = {}) => {
  vi.mocked(useAuth).mockReturnValue({
    user: {
      id: 'user-1',
      firstName: 'Marina',
      lastName: 'Souza',
      email: 'marina@exemplo.com',
      emailVerified: true,
      roles,
      platformPlan,
    },
    isAuthenticated: true,
    logout: vi.fn(),
    hasRole: (role) => roles.includes(role),
    updateUser: vi.fn(),
    refreshUser: vi.fn().mockResolvedValue(null),
  });
};

// Renders the layout around a page placeholder at the given route.
const renderLayout = (route = '/trainer/students') => renderWithRouter(
  <Layout>
    <span>Conteúdo da página</span>
    <LocationProbe />
  </Layout>,
  { route },
);

// Mobile bottom navigation of the layout.
const bottomNav = () => screen.getByRole('navigation', { name: 'Navegação principal' });

// "Perfil" entry of the bottom navigation, which opens the profile sheet.
const profileButton = () => within(bottomNav()).getByRole('button', { name: 'Perfil' });

// Opens the profile sheet from the bottom navigation and returns its "Menu do perfil" navigation.
const openProfileMenu = async (user) => {
  await user.click(profileButton());
  const sheet = await screen.findByRole('dialog');
  return within(sheet).getByRole('navigation', { name: 'Menu do perfil' });
};

describe('Layout billing on mobile', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    pinBillingClock();
    vi.mocked(useAiChat).mockReturnValue({ loading: false, hasNewResponse: false });
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    vi.mocked(api.get).mockResolvedValue({ data: {} });
    vi.mocked(api.post).mockResolvedValue({ data: {} });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('"Perfil" sheet entry', () => {
    it('keeps the sheet closed until "Perfil" is pressed', () => {
      signIn({ platformPlan: makePlan() });
      renderLayout();

      expect(profileButton()).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(within(bottomNav()).queryByRole('link', { name: 'Assinatura' })).not.toBeInTheDocument();
    });

    it('lists "Assinatura", linking to /assinatura, right after "Meu Perfil" while billing is on', async () => {
      const user = userEvent.setup();
      signIn({ platformPlan: makePlan() });
      renderLayout();

      const menu = await openProfileMenu(user);

      expect(profileButton()).toHaveAttribute('aria-expanded', 'true');
      const links = within(menu).getAllByRole('link');
      expect(links[0]).toHaveAccessibleName('Meu Perfil');
      expect(links[1]).toHaveAccessibleName('Assinatura');
      expect(links[1]).toHaveAttribute('href', '/assinatura');
    });

    it('opens /assinatura and closes the sheet when "Assinatura" is chosen', async () => {
      const user = userEvent.setup();
      signIn({ platformPlan: makePlan() });
      renderLayout();

      const menu = await openProfileMenu(user);
      await user.click(within(menu).getByRole('link', { name: 'Assinatura' }));

      expect(screen.getByLabelText('location')).toHaveTextContent('/assinatura');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(profileButton()).toHaveAttribute('aria-expanded', 'false');
    });

    it('lists it for a trainer on trial and for a dual-role user', async () => {
      const user = userEvent.setup();
      signIn({ roles: ['TRAINER', 'NUTRITIONIST'], platformPlan: makeTrialPlan() });
      renderLayout();

      const menu = await openProfileMenu(user);

      expect(within(menu).getByRole('link', { name: 'Assinatura' })).toHaveAttribute('href', '/assinatura');
    });

    it('leaves it out while billing is off, keeping "Meu Perfil"', async () => {
      const user = userEvent.setup();
      signIn({ platformPlan: makePlan({ billingEnabled: false }) });
      renderLayout();

      const menu = await openProfileMenu(user);

      expect(within(menu).getByRole('link', { name: 'Meu Perfil' })).toHaveAttribute('href', '/profile');
      expect(within(menu).queryByRole('link', { name: 'Assinatura' })).not.toBeInTheDocument();
    });

    it('leaves it out when the plan does not say whether billing is on', async () => {
      const user = userEvent.setup();
      const { billingEnabled: _omitted, ...legacyPlan } = makePlan();
      signIn({ platformPlan: legacyPlan });
      renderLayout();

      const menu = await openProfileMenu(user);

      expect(within(menu).getByRole('link', { name: 'Meu Perfil' })).toBeInTheDocument();
      expect(within(menu).queryByRole('link', { name: 'Assinatura' })).not.toBeInTheDocument();
    });

    it('gives a nutritionist-only user the "Perfil" sheet with "Meu Perfil" and no "Assinatura"', async () => {
      const user = userEvent.setup();
      signIn({ roles: ['NUTRITIONIST'], platformPlan: undefined });
      renderLayout('/nutritionist/patients');

      const menu = await openProfileMenu(user);

      expect(within(menu).getByRole('link', { name: 'Meu Perfil' })).toHaveAttribute('href', '/profile');
      expect(within(menu).queryByRole('link', { name: 'Assinatura' })).not.toBeInTheDocument();
    });
  });

  describe('active state', () => {
    // deviation: the bottom-nav "Perfil" button marks itself active only through a CSS class (no aria-current), so the class is the one observable signal there.
    it('marks "Perfil" active and "Assinatura" as the current page on /assinatura', async () => {
      const user = userEvent.setup();
      signIn({ platformPlan: makePlan() });
      renderLayout('/assinatura');

      expect(profileButton()).toHaveClass('bottom-nav-item--active');
      const menu = await openProfileMenu(user);

      expect(within(menu).getByRole('link', { name: 'Assinatura' })).toHaveAttribute('aria-current', 'page');
      expect(within(menu).getByRole('link', { name: 'Meu Perfil' })).not.toHaveAttribute('aria-current');
    });

    // deviation: same class-only active marker on the "Perfil" button as above.
    it('marks only "Meu Perfil" as the current page on /profile', async () => {
      const user = userEvent.setup();
      signIn({ platformPlan: makePlan() });
      renderLayout('/profile');

      expect(profileButton()).toHaveClass('bottom-nav-item--active');
      const menu = await openProfileMenu(user);

      expect(within(menu).getByRole('link', { name: 'Meu Perfil' })).toHaveAttribute('aria-current', 'page');
      expect(within(menu).getByRole('link', { name: 'Assinatura' })).not.toHaveAttribute('aria-current');
    });

    // deviation: same class-only active marker on the "Perfil" button as above.
    it('marks neither on another page', async () => {
      const user = userEvent.setup();
      signIn({ platformPlan: makePlan() });
      renderLayout('/trainer/students');

      expect(profileButton()).not.toHaveClass('bottom-nav-item--active');
      const menu = await openProfileMenu(user);

      expect(within(menu).getByRole('link', { name: 'Assinatura' })).not.toHaveAttribute('aria-current');
      expect(within(menu).getByRole('link', { name: 'Meu Perfil' })).not.toHaveAttribute('aria-current');
    });

    // deviation: same class-only active marker on the "Perfil" button as above.
    it('does not mark "Perfil" active on /assinatura while billing is off', () => {
      signIn({ platformPlan: makePlan({ billingEnabled: false }) });
      renderLayout('/assinatura');

      expect(profileButton()).not.toHaveClass('bottom-nav-item--active');
    });
  });
});
