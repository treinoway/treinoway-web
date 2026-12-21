import api from './axios';

const BASE_URL = '/trainer/platform-plan';

// Reads the platform plan of the signed-in trainer (tier, status, limits, usage, billing fields).
export const getPlatformPlan = async () => {
  const { data } = await api.get(BASE_URL);
  return data;
};

// Reads the purchasable plans with the prices this trainer pays (`{ trialDays, plans }`).
export const getPlanCatalog = async () => {
  const { data } = await api.get(`${BASE_URL}/catalog`);
  return data;
};

// Reads the charges of the subscription, newest first.
export const getPlanPayments = async () => {
  const { data } = await api.get(`${BASE_URL}/payments`);
  return data.payments;
};

// Starts the checkout of a plan; `cpfCnpj` is sent only when given (the service may have one stored).
export const checkoutPlan = async ({ tier, billingType, billingCycle, cpfCnpj }) => {
  const body = { tier, billingType, billingCycle };
  if (cpfCnpj) body.cpfCnpj = cpfCnpj;
  const { data } = await api.post(`${BASE_URL}/checkout`, body);
  return data;
};

// Asks to move the subscription to another tier (upgrade charges the difference, downgrade waits for the renewal).
export const changePlan = async (tier) => {
  const { data } = await api.post(`${BASE_URL}/change`, { tier });
  return data;
};

// Reads what a change to another tier would do (`{ tier, kind, amount, effectiveAt }`) without changing anything.
export const getChangePreview = async (tier) => {
  const { data } = await api.get(`${BASE_URL}/change/preview`, { params: { tier } });
  return data;
};

// Cancels the subscription: refunded and ended at once inside the 7-day guarantee (`refunded: true`), at the end of the paid period otherwise.
export const cancelPlan = async () => {
  const { data } = await api.post(`${BASE_URL}/cancel`);
  return data;
};

// Sets which students stay active on the plan; the others are paused.
export const setActiveStudents = async (studentIds) => {
  const { data } = await api.put(`${BASE_URL}/active-students`, { studentIds });
  return data;
};
