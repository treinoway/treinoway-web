import api from './axios';
import { BillingType } from '../constants/platformPlan';

const BASE_URL = '/trainer/platform-plan';

// Headers of every read: the browser must ask the service, because Chrome answers a page reached by the back button from its stale HTTP cache.
const FRESH_READ_HEADERS = { 'Cache-Control': 'no-cache' };

// Reads the platform plan of the signed-in trainer (tier, status, limits, usage, billing fields).
export const getPlatformPlan = async () => {
  const { data } = await api.get(BASE_URL, { headers: FRESH_READ_HEADERS });
  return data;
};

// Reads the purchasable plans with the prices this trainer pays (`{ trialDays, plans }`).
export const getPlanCatalog = async () => {
  const { data } = await api.get(`${BASE_URL}/catalog`, { headers: FRESH_READ_HEADERS });
  return data;
};

// Reads the charges of the subscription, newest first.
export const getPlanPayments = async () => {
  const { data } = await api.get(`${BASE_URL}/payments`, { headers: FRESH_READ_HEADERS });
  return data.payments;
};

// Starts the checkout of a plan paid by card, the only method; the answer carries the `checkoutUrl` of the hosted payment page.
export const checkoutPlan = async ({ tier, billingCycle }) => {
  const body = { tier, billingCycle, billingType: BillingType.CREDIT_CARD };
  const { data } = await api.post(`${BASE_URL}/checkout`, body);
  return data;
};

// Opens a session of the payment provider's portal, where the trainer updates the card and sees invoices (`{ url }`).
export const openBillingPortal = async () => {
  const { data } = await api.post(`${BASE_URL}/portal`);
  return data;
};

// Asks to move the subscription to another tier (upgrade charges the difference, downgrade waits for the renewal).
export const changePlan = async (tier) => {
  const { data } = await api.post(`${BASE_URL}/change`, { tier });
  return data;
};

// Reads what a change to another tier would do (`{ tier, kind, amount, effectiveAt }`) without changing anything.
export const getChangePreview = async (tier) => {
  const { data } = await api.get(`${BASE_URL}/change/preview`, { params: { tier }, headers: FRESH_READ_HEADERS });
  return data;
};

// Cancels the subscription: refunded and ended at once inside the 7-day guarantee (`refunded: true`), at the end of the paid period otherwise.
export const cancelPlan = async () => {
  const { data } = await api.post(`${BASE_URL}/cancel`);
  return data;
};

// Undoes a cancellation at the period end: the plan renews again, with nothing charged now (`{ cancelAtPeriodEnd, nextChargeAt, nextChargeAmount, cardStatus, card }`).
export const reactivatePlan = async () => {
  const { data } = await api.post(`${BASE_URL}/reactivate`);
  return data;
};

// Sets which students stay active on the plan; the others are paused.
export const setActiveStudents = async (studentIds) => {
  const { data } = await api.put(`${BASE_URL}/active-students`, { studentIds });
  return data;
};
