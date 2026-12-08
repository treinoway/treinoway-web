import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { render, screen, waitFor, within } from '../test/test-utils';
import Assinatura from './Assinatura';
import api from '../api/axios';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { isNative } from '../platform';
import {
  makePlan,
  makeBetaPlan,
  makeTrialPlan,
  makeFreePlan,
  makeCatalog,
  makePlanPayment,
  makeApiError,
  pinBillingClock,
  RAW_SERVER_MESSAGE,
} from '../test/platformPlanFixtures';

vi.mock('../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../platform', () => ({ isNative: vi.fn(() => false) }));

vi.mock('../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const PLAN_URL = '/trainer/platform-plan';
const CATALOG_URL = '/trainer/platform-plan/catalog';
const PAYMENTS_URL = '/trainer/platform-plan/payments';
const PREVIEW_URL = '/trainer/platform-plan/change/preview';
const PREVIOUS_PAGE = '/trainer/students';
const BILLING_ONLY_URLS = [CATALOG_URL, PAYMENTS_URL, PREVIEW_URL];
const SUBSCRIPTION_TEXT = /Alunos ativos|Ações do iArnold|Cancelar assinatura|Próxima cobrança|Forma de pagamento|Platinum/;

let server;

// Trainer home stub: shows where the app landed and how it got there (PUSH, REPLACE or POP).
const HomeProbe = () => {
  const location = useLocation();
  const navigationType = useNavigationType();
  const navigate = useNavigate();
  return (
    <main aria-label="Painel">
      <p>{`Painel ${location.pathname} ${navigationType}`}</p>
      <button type="button" onClick={() => navigate(-1)}>Voltar</button>
    </main>
  );
};

// Stub of the page the trainer came from, so a history POP can be told apart from the dashboard.
const PreviousPageProbe = () => <main aria-label="Página anterior">Alunos</main>;

// Answers the GETs of the page from the `server` state of the current test; an Error rejects, a Promise is returned as is.
const routeApi = () => {
  api.get.mockImplementation((url) => {
    const slots = {
      [PLAN_URL]: server.plan,
      [CATALOG_URL]: server.catalog,
      [PAYMENTS_URL]: { payments: server.payments },
    };
    const answer = url in slots ? slots[url] : {};
    if (answer instanceof Promise) return answer.then((data) => ({ data }));
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve({ data: answer });
  });
};

// Renders /assinatura in a router whose history already holds the students page, with "/" as the trainer home.
const renderAtSubscription = () => render(
  <MemoryRouter initialEntries={[PREVIOUS_PAGE, '/assinatura']} initialIndex={1}>
    <Routes>
      <Route path="/assinatura" element={<Assinatura />} />
      <Route path="/" element={<HomeProbe />} />
      <Route path={PREVIOUS_PAGE} element={<PreviousPageProbe />} />
    </Routes>
  </MemoryRouter>,
);

// Number of GETs made to one URL so far (query params ignored).
const getCount = (url) => api.get.mock.calls.filter(([called]) => called === url).length;

// Starts recording every element added to the document, to catch a summary that is rendered and then removed.
const recordAddedNodes = () => {
  const added = [];
  const observer = new MutationObserver((records) => {
    records.forEach((record) => added.push(...record.addedNodes));
  });
  observer.observe(document.body, { childList: true, subtree: true });
  return {
    stop: () => {
      observer.takeRecords().forEach((record) => added.push(...record.addedNodes));
      observer.disconnect();
      return added;
    },
  };
};

// Asserts nothing of the subscription page (summary, plans, charges, purchase or cancel controls) is on screen.
const expectNoSubscriptionUi = () => {
  expect(screen.queryByRole('heading', { level: 1, name: 'Assinatura' })).not.toBeInTheDocument();
  expect(screen.queryByRole('region', { name: 'Seu plano' })).not.toBeInTheDocument();
  expect(screen.queryByRole('region', { name: 'Planos' })).not.toBeInTheDocument();
  expect(screen.queryByRole('region', { name: 'Cobranças' })).not.toBeInTheDocument();
  expect(screen.queryByRole('article')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Cancelar assinatura|Descartar/ })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^(Assinar|Mudar para) / })).not.toBeInTheDocument();
  expect(screen.queryByText('Carregando...')).not.toBeInTheDocument();
};

// Asserts none of the billing-only endpoints was read.
const expectNoBillingOnlyRequests = () => {
  BILLING_ONLY_URLS.forEach((url) => expect(getCount(url)).toBe(0));
};

describe('Assinatura with billing off for this trainer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pinBillingClock();
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    vi.mocked(useAuth).mockReturnValue({
      user: { id: 'u-1', firstName: 'Marina', lastName: 'Souza', email: 'marina@exemplo.com' },
      isAuthenticated: true,
      hasRole: (role) => role === 'TRAINER',
      refreshUser: vi.fn().mockResolvedValue(null),
    });
    vi.mocked(isNative).mockReturnValue(false);
    server = {
      plan: makePlan(),
      catalog: makeCatalog({ founder: true }),
      payments: [makePlanPayment()],
    };
    routeApi();
    api.post.mockResolvedValue({ data: {} });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('plan answers billingEnabled: false', () => {
    it('replaces /assinatura with the trainer home "/" (history entry replaced, not pushed)', async () => {
      server.plan = makePlan({ billingEnabled: false });
      renderAtSubscription();

      expect(await screen.findByRole('main', { name: 'Painel' })).toHaveTextContent('Painel / REPLACE');
    });

    it('going back from the home lands on the page before /assinatura, never on /assinatura again', async () => {
      const user = userEvent.setup();
      server.plan = makePlan({ billingEnabled: false });
      renderAtSubscription();
      const home = await screen.findByRole('main', { name: 'Painel' });

      await user.click(within(home).getByRole('button', { name: 'Voltar' }));

      expect(await screen.findByRole('main', { name: 'Página anterior' })).toBeInTheDocument();
      expect(screen.queryByRole('main', { name: 'Painel' })).not.toBeInTheDocument();
      expect(getCount(PLAN_URL)).toBe(1);
    });

    it('shows no summary, usage, plan cards, charges nor any cancel or checkout button', async () => {
      server.plan = makePlan({ billingEnabled: false });
      renderAtSubscription();
      await screen.findByRole('main', { name: 'Painel' });

      expectNoSubscriptionUi();
      expect(document.body).not.toHaveTextContent(SUBSCRIPTION_TEXT);
    });

    it('reads the plan once and never the catalog, the charges or a change preview', async () => {
      server.plan = makePlan({ billingEnabled: false });
      renderAtSubscription();
      await screen.findByRole('main', { name: 'Painel' });

      expect(getCount(PLAN_URL)).toBe(1);
      expectNoBillingOnlyRequests();
      expect(api.post).not.toHaveBeenCalled();
    });

    it.each([
      ['paying founder', () => makePlan({ billingEnabled: false })],
      ['paying with cancellation scheduled', () => makePlan({ billingEnabled: false, cancelAtPeriodEnd: true })],
      ['past due', () => makePlan({ billingEnabled: false, status: 'PAST_DUE' })],
      ['beta with an end date', () => makeBetaPlan({ billingEnabled: false })],
      ['beta without an end date', () => makeBetaPlan({ billingEnabled: false, betaEndsAt: null })],
      ['trial', () => makeTrialPlan({ billingEnabled: false })],
      ['free over the cap', () => makeFreePlan({ billingEnabled: false })],
    ])('redirects the %s trainer as well', async (_label, buildPlan) => {
      server.plan = buildPlan();
      renderAtSubscription();

      expect(await screen.findByRole('main', { name: 'Painel' })).toHaveTextContent('Painel / REPLACE');
      expectNoSubscriptionUi();
      expectNoBillingOnlyRequests();
    });

    it('redirects in the Teufit Coach build too', async () => {
      vi.mocked(isNative).mockReturnValue(true);
      server.plan = makePlan({ billingEnabled: false });
      renderAtSubscription();

      expect(await screen.findByRole('main', { name: 'Painel' })).toHaveTextContent('Painel / REPLACE');
      expectNoSubscriptionUi();
      expectNoBillingOnlyRequests();
    });
  });

  describe('plan without billingEnabled (legacy answer)', () => {
    it('is treated as billing off: redirects home with replace and reads nothing billing-only', async () => {
      const { billingEnabled: _omitted, ...legacyPlan } = makePlan();
      server.plan = legacyPlan;
      renderAtSubscription();

      expect(await screen.findByRole('main', { name: 'Painel' })).toHaveTextContent('Painel / REPLACE');
      expectNoSubscriptionUi();
      expectNoBillingOnlyRequests();
    });

    it.each([
      ['null', null],
      ['the string "true"', 'true'],
    ])('treats billingEnabled %s as off', async (_label, value) => {
      server.plan = makePlan({ billingEnabled: value });
      renderAtSubscription();

      expect(await screen.findByRole('main', { name: 'Painel' })).toHaveTextContent('Painel / REPLACE');
      expectNoBillingOnlyRequests();
    });
  });

  describe('while the plan is loading', () => {
    it('shows the existing "Carregando..." state and stays on /assinatura until the plan answers', async () => {
      server.plan = new Promise(() => {});
      renderAtSubscription();

      expect(screen.getByText('Carregando...')).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: 'Seu plano' })).not.toBeInTheDocument();
      await waitFor(() => expect(getCount(PLAN_URL)).toBe(1));
      expect(screen.queryByRole('main', { name: 'Painel' })).not.toBeInTheDocument();
      expectNoBillingOnlyRequests();
    });

    it('goes from "Carregando..." straight to the home, never rendering the summary in between', async () => {
      let answerPlan;
      server.plan = new Promise((resolve) => { answerPlan = resolve; });
      const recorder = recordAddedNodes();
      renderAtSubscription();
      expect(screen.getByText('Carregando...')).toBeInTheDocument();

      answerPlan(makePlan({ billingEnabled: false }));

      expect(await screen.findByRole('main', { name: 'Painel' })).toHaveTextContent('Painel / REPLACE');
      const everRendered = recorder.stop()
        .filter((node) => node.nodeType === Node.ELEMENT_NODE)
        .map((node) => node.textContent)
        .join(' ');
      expect(everRendered).not.toMatch(SUBSCRIPTION_TEXT);
      expect(everRendered).not.toMatch(/Seu plano/);
      expectNoBillingOnlyRequests();
    });
  });

  describe('plan request fails', () => {
    it('keeps the error block with error.userMessage and "Tentar novamente", without redirecting', async () => {
      server.plan = makeApiError({ status: 500, userMessage: 'Não foi possível carregar sua assinatura.' });
      renderAtSubscription();

      const alert = await screen.findByRole('alert');
      expect(within(alert).getByText('Não conseguimos abrir sua assinatura')).toBeInTheDocument();
      expect(within(alert).getByText('Não foi possível carregar sua assinatura.')).toBeInTheDocument();
      expect(within(alert).getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
      expect(document.body).not.toHaveTextContent(RAW_SERVER_MESSAGE);
      expect(screen.queryByRole('main', { name: 'Painel' })).not.toBeInTheDocument();
      expectNoBillingOnlyRequests();
    });

    it('redirects home after "Tentar novamente" when the retried plan says billing is off', async () => {
      const user = userEvent.setup();
      server.plan = makeApiError({ status: 500, userMessage: 'Não foi possível carregar sua assinatura.' });
      renderAtSubscription();
      const retry = await screen.findByRole('button', { name: 'Tentar novamente' });

      server.plan = makePlan({ billingEnabled: false });
      await user.click(retry);

      expect(await screen.findByRole('main', { name: 'Painel' })).toHaveTextContent('Painel / REPLACE');
      expectNoSubscriptionUi();
      expectNoBillingOnlyRequests();
    });
  });

  describe('plan answers billingEnabled: true', () => {
    it('keeps the page as today: summary, plans and charges, with no redirect', async () => {
      renderAtSubscription();

      const summary = await screen.findByRole('region', { name: 'Seu plano' });
      expect(within(summary).getByRole('heading', { name: 'Platinum' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: 'Assinatura' })).toBeInTheDocument();
      expect(await screen.findByRole('region', { name: 'Planos' })).toBeInTheDocument();
      expect(await screen.findByRole('region', { name: 'Cobranças' })).toBeInTheDocument();
      expect(getCount(CATALOG_URL)).toBe(1);
      expect(getCount(PAYMENTS_URL)).toBe(1);
      expect(screen.queryByRole('main', { name: 'Painel' })).not.toBeInTheDocument();
    });
  });
});
