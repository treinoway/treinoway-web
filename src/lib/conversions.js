import api from '../api/axios';
import { isGtmEnabled, pushGtmEvent } from './gtm';

// Event names are the contract with the GTM triggers: renaming one silently stops the Google Ads conversion.
export const TRAINER_ACCOUNT_CREATED_EVENT = 'teufit_conta_criada';
export const FIRST_TRAINING_SENT_EVENT = 'teufit_primeiro_treino_enviado';

// Reports that an account has just become a trainer account.
export function trackTrainerAccountCreated() {
  pushGtmEvent(TRAINER_ACCOUNT_CREATED_EVENT);
}

// Reports a routine just sent to a student when it is the only one the trainer has; never rejects, so callers need not await it.
export async function trackFirstTrainingSent() {
  if (!isGtmEnabled) return;
  try {
    const { data } = await api.get('/trainer/protocols');
    if (data?.length === 1) pushGtmEvent(FIRST_TRAINING_SENT_EVENT);
  } catch {
    // why: measurement must never surface an error for a routine that was already saved
  }
}
