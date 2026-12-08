import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, waitFor, within } from '../test/test-utils';
import Layout from './Layout';
import Assinatura from '../pages/Assinatura';
import { AuthProvider } from '../contexts/AuthContext';
import { useAiChat } from '../contexts/AiChatContext';
import { useToast } from '../contexts/ToastContext';
import api from '../api/axios';
import { makePlan, makeBetaPlan, makeCatalog, pinBillingClock } from '../test/platformPlanFixtures';

vi.mock('../firebase', () => ({ auth: {}, googleProvider: {} }));
vi.mock('firebase/auth', () => ({
  signInWithPopup: vi.fn(),
  signOut: vi.fn(),
  GoogleAuthProvider: vi.fn(),
}));
vi.mock('../contexts/AiChatContext', () => ({ useAiChat: vi.fn() }));
vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const PLAN_URL = '/trainer/platform-plan';
const CATALOG_URL = '/trainer/platform-plan/catalog';
const PAYMENTS_URL = '/trainer/platform-plan/payments';
const PREVIEW_PATH = '/trainer/platform-plan/change/preview';
const ME_PATH = '/me';
const BETA_BANNER = 'O beta termina em 28/02/2027.';
const PIX_CODE = '00020126580014br.gov.bcb.pix0136teufit-exemplo';

let server;

// Signed-in trainer as `/me` returns it, with the given platform plan.
const makeMe = (platformPlan) => ({
  id: 'user-1',
  firstName: 'Marina',
  lastName: 'Souza',
  email: 'marina@exemplo.com',
  emailVerified: true,
  roles: ['TRAINER'],
  platformPlan,
});

// True when a GET goes to `/me`, with or without a query string.
const isMeRequest = (url) => url === ME_PATH || url.startsWith(`${ME_PATH}?`);

// Turns a slot of the fake server into the axios answer: an Error rejected, anything else as `data`.
const answer = (value) => (value instanceof Error ? Promise.reject(value) : Promise.resolve({ data: value }));

// Answers every GET from the `server` state of the current test; unknown URLs get an empty object.
const routeApi = () => {
  api.get.mockImplementation((url) => {
    if (isMeRequest(url)) return answer(server.me);
    if (url.startsWith(PREVIEW_PATH)) return answer(server.preview);
    const slots = { [PLAN_URL]: server.plan, [CATALOG_URL]: server.catalog, [PAYMENTS_URL]: { payments: [] } };
    return answer(url in slots ? slots[url] : {});
  });
};

// Number of GETs made to one URL so far.
const getCount = (url) => api.get.mock.calls.filter(([called]) => called === url).length;

// Leaves a session in localStorage, as a previous visit does: token plus the cached user.
const cacheSession = (user) => {
  localStorage.setItem('accessToken', 'stored-token');
  localStorage.setItem('user', JSON.stringify(user));
};

// Renders the app shell with the real auth provider around the given page.
const renderShell = (page, route) => renderWithRouter(<AuthProvider><Layout>{page}</Layout></AuthProvider>, { route });

// Desktop sidebar of the layout.
const sidebar = () => screen.getByRole('complementary');

describe('Layout: plan of the signed-in trainer kept current', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    pinBillingClock();
    vi.mocked(useAiChat).mockReturnValue({ loading: false, hasNewResponse: false });
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    server = { me: makeMe(makeBetaPlan()), plan: makeBetaPlan(), catalog: makeCatalog(), preview: {} };
    routeApi();
    api.post.mockResolvedValue({ data: {} });
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  describe('app load with a cached user', () => {
    it('replaces the cached plan in the sidebar badge and the banner once /me answers', async () => {
      cacheSession(makeMe(makeBetaPlan()));
      server.me = makeMe(makePlan());
      renderShell(<span>Conteúdo da página</span>, '/trainer/students');

      await waitFor(() => expect(within(sidebar()).getByText('Platinum')).toHaveClass('badge'));
      expect(within(sidebar()).queryByText('Beta')).not.toBeInTheDocument();
      expect(screen.queryByText(BETA_BANNER)).not.toBeInTheDocument();
      expect(api.get.mock.calls.some(([url]) => isMeRequest(url))).toBe(true);
    });

    it('shows the banner of the /me plan when the cached plan had none', async () => {
      cacheSession(makeMe(makePlan()));
      server.me = makeMe(makeBetaPlan());
      renderShell(<span>Conteúdo da página</span>, '/trainer/students');

      expect(await screen.findByText(BETA_BANNER)).toBeInTheDocument();
      expect(within(sidebar()).getByText('Beta')).toHaveClass('badge');
      expect(within(sidebar()).queryByText('Platinum')).not.toBeInTheDocument();
    });

    it('keeps the cached plan and the session when /me fails (regression guard)', async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      cacheSession(makeMe(makeBetaPlan()));
      server.me = new Error('Network Error');
      renderShell(<span>Conteúdo da página</span>, '/trainer/students');

      await waitFor(() => expect(screen.getByText('Conteúdo da página')).toBeInTheDocument());
      expect(within(sidebar()).getByText('Beta')).toBeInTheDocument();
      expect(screen.getByText(BETA_BANNER)).toBeInTheDocument();
      consoleError.mockRestore();
    });
  });

  describe('"Já paguei" after a plan change with a charge', () => {
    it('shows the new plan in the sidebar badge without a reload', async () => {
      const user = userEvent.setup();
      const proPlan = makePlan({ tier: 'PRO', priceAmount: 29.9 });
      cacheSession(makeMe(proPlan));
      server.me = makeMe(proPlan);
      server.plan = proPlan;
      server.preview = { tier: 'PLATINUM', kind: 'UPGRADE', amount: 29.05, effectiveAt: '2026-12-04' };
      api.post.mockResolvedValue({
        data: { tier: 'PRO', pendingTier: 'PLATINUM', checkoutUrl: null, qrCode: null, pixCopyPaste: PIX_CODE, amount: 29.05 },
      });
      renderShell(<Assinatura />, '/assinatura');

      const card = await screen.findByRole('article', { name: 'Platinum' });
      await user.click(within(card).getByRole('button', { name: 'Mudar para Platinum' }));
      await waitFor(() => expect(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Mudar de plano' })).toBeEnabled());
      await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Mudar de plano' }));
      const modal = await screen.findByRole('dialog', { name: 'Pague com Pix' });
      await waitFor(() => expect(getCount(PLAN_URL)).toBe(2));
      expect(within(sidebar()).getByText('Pro')).toBeInTheDocument();
      const platinum = makePlan({ tier: 'PLATINUM', priceAmount: 59.9 });
      server.me = makeMe(platinum);
      server.plan = platinum;

      await user.click(within(modal).getByRole('button', { name: 'Já paguei' }));

      await waitFor(() => expect(within(sidebar()).getByText('Platinum')).toHaveClass('badge'));
      expect(within(sidebar()).queryByText('Pro')).not.toBeInTheDocument();
    });
  });
});
