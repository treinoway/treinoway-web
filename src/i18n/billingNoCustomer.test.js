import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { translateError } from './index';
import ptBR from './locales/pt-BR';
import en from './locales/en';

const NO_CUSTOMER = 'PLATFORM_PLAN_NO_BILLING_CUSTOMER';
const PT_NO_CUSTOMER = 'Sua assinatura não tem um cartão cadastrado no Stripe para gerenciar.';
const EN_NO_CUSTOMER = 'Your subscription has no card on Stripe to manage.';
const GENERIC_CONFLICT = 'Este registro já existe.';
const PORTAL_URL = '/trainer/platform-plan/portal';

const mockAdapter = vi.fn();

// Body of the service's 409 when the subscription has no Stripe customer to open the portal for.
const noCustomerBody = () => ({
  error: NO_CUSTOMER,
  messageCode: 'resource.conflict',
  message: 'RAW SERVER MESSAGE',
});

// Axios error carrying the service's 409 body, as the response interceptor receives it.
const makeNoCustomerError = (config = { url: PORTAL_URL }) => {
  const failure = new Error('Request failed with status code 409');
  failure.config = config;
  failure.response = { status: 409, data: noCustomerBody(), headers: {}, config };
  return failure;
};

// Loads a fresh copy of the real Axios instance whose transport is the mock adapter.
const loadApi = async () => {
  vi.resetModules();
  const api = (await import('../api/axios')).default;
  api.defaults.adapter = mockAdapter;
  return api;
};

describe('PLATFORM_PLAN_NO_BILLING_CUSTOMER (portal without a Stripe customer)', () => {
  it('has its own pt-BR text under errors', () => {
    expect(ptBR.errors[NO_CUSTOMER]).toBe(PT_NO_CUSTOMER);
  });

  it('has its own en text under errors', () => {
    expect(en.errors[NO_CUSTOMER]).toBe(EN_NO_CUSTOMER);
  });

  it('translateError resolves the 409 by its error code, not the generic conflict text', () => {
    const message = translateError(makeNoCustomerError());

    expect(message).toBe(PT_NO_CUSTOMER);
    expect(message).not.toBe(GENERIC_CONFLICT);
  });

  describe('Axios response interceptor', () => {
    beforeEach(() => {
      mockAdapter.mockReset();
      localStorage.clear();
      localStorage.setItem('accessToken', 'token-abc');
      mockAdapter.mockImplementation((config) => Promise.reject(makeNoCustomerError(config)));
    });

    afterEach(() => {
      localStorage.clear();
      vi.restoreAllMocks();
    });

    it('sets error.userMessage to the specific text on the 409 of POST /trainer/platform-plan/portal', async () => {
      const api = await loadApi();

      const failure = await api.post(PORTAL_URL).catch((error) => error);

      expect(failure.response.status).toBe(409);
      expect(failure.userMessage).toBe(PT_NO_CUSTOMER);
      expect(failure.userMessage).not.toBe(GENERIC_CONFLICT);
      expect(failure.userMessage).not.toBe('RAW SERVER MESSAGE');
    });
  });
});
