import userEvent from '@testing-library/user-event';
import { act, renderWithRouter, screen, waitFor, within } from '../test/test-utils';
import Layout from './Layout';
import Assinatura from '../pages/Assinatura';
import { AuthProvider } from '../contexts/AuthContext';
import { useAiChat } from '../contexts/AiChatContext';
import { useToast } from '../contexts/ToastContext';
import api from '../api/axios';
import {
  BILLING_NOW,
  makePlan,
  makeBetaPlan,
  makeCatalog,
  makeFreePlan,
  pinBillingClock,
  STRIPE_INVOICE_URL,
  stubLocationAssign,
} from '../test/platformPlanFixtures';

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
const CHANGE_URL = '/trainer/platform-plan/change';

let server;
let assign;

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

// Asks for the change to Pro from its plan card and confirms it once the preview has loaded.
const confirmUpgradeToPro = async (user) => {
  const card = await screen.findByRole('article', { name: 'Pro' });
  await user.click(within(card).getByRole('button', { name: 'Mudar para Pro' }));
  const dialog = screen.getByRole('alertdialog');
  await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Mudar de plano' })).toBeEnabled());
  await user.click(within(dialog).getByRole('button', { name: 'Mudar de plano' }));
};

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
    assign = stubLocationAssign();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  describe('app load with a cached user', () => {
    it('replaces the cached plan in the sidebar badge and the banner once /me answers', async () => {
      cacheSession(makeMe(makeBetaPlan()));
      server.me = makeMe(makePlan());
      renderShell(<span>Conteúdo da página</span>, '/trainer/students');

      await waitFor(() => expect(within(sidebar()).getByText('Pro')).toHaveClass('badge'));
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
      expect(within(sidebar()).queryByText('Pro')).not.toBeInTheDocument();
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

  describe('plan change with a charge', () => {
    beforeEach(() => {
      const starterPlan = makePlan({ tier: 'STARTER', priceAmount: 19.9 });
      cacheSession(makeMe(starterPlan));
      server.me = makeMe(starterPlan);
      server.plan = starterPlan;
      server.preview = { tier: 'PRO', kind: 'UPGRADE', amount: 29.05, effectiveAt: '2026-12-04' };
    });

    it('shows the new plan in the sidebar badge without a reload when the card on file pays the difference at once', async () => {
      const user = userEvent.setup();
      api.post.mockImplementation(async (url) => {
        const proPlan = makePlan({ tier: 'PRO', priceAmount: 47.9 });
        server.me = makeMe(proPlan);
        server.plan = proPlan;
        return { data: url === CHANGE_URL ? { tier: 'PRO', pendingTier: null, checkoutUrl: null } : {} };
      });
      renderShell(<Assinatura />, '/assinatura');

      await confirmUpgradeToPro(user);

      await waitFor(() => expect(within(sidebar()).getByText('Pro')).toHaveClass('badge'));
      expect(within(sidebar()).queryByText('Starter')).not.toBeInTheDocument();
      expect(api.post).toHaveBeenCalledWith(CHANGE_URL, { tier: 'PRO' });
      expect(assign).not.toHaveBeenCalled();
    });

    it('sends the browser to the hosted invoice when the card needs the trainer, keeping the current plan in the sidebar', async () => {
      const user = userEvent.setup();
      api.post.mockResolvedValue({ data: { tier: 'STARTER', pendingTier: 'PRO', checkoutUrl: STRIPE_INVOICE_URL, qrCode: null, pixCopyPaste: null } });
      renderShell(<Assinatura />, '/assinatura');

      await confirmUpgradeToPro(user);

      await waitFor(() => expect(assign).toHaveBeenCalledWith(STRIPE_INVOICE_URL));
      expect(assign).toHaveBeenCalledTimes(1);
      expect(within(sidebar()).getByText('Starter')).toHaveClass('badge');
      expect(within(sidebar()).queryByText('Pro')).not.toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(getCount(PLAN_URL)).toBe(1);
    });
  });

  describe('back from the hosted checkout', () => {
    it('shows the paid plan in the sidebar badge once the webhook has made it active, without a reload', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
      vi.setSystemTime(BILLING_NOW);
      const pendingPlan = makeFreePlan({ checkoutPending: true });
      cacheSession(makeMe(pendingPlan));
      server.me = makeMe(pendingPlan);
      server.plan = pendingPlan;
      renderShell(<Assinatura />, '/assinatura?checkout=success');
      await act(() => vi.advanceTimersByTimeAsync(0));
      expect(within(sidebar()).queryByText('Pro')).not.toBeInTheDocument();

      const proPlan = makePlan({ checkoutPending: false });
      server.me = makeMe(proPlan);
      server.plan = proPlan;
      await act(() => vi.advanceTimersByTimeAsync(10_000));

      expect(within(sidebar()).getByText('Pro')).toHaveClass('badge');
    });
  });
});
