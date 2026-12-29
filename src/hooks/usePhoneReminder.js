import { useCallback, useState } from 'react';

const DISMISS_KEY_PREFIX = 'treinoway:phoneReminderDismissedAt';
const DISMISS_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

// Storage key of the user's last dismissal time.
const getDismissKey = (userId) => `${DISMISS_KEY_PREFIX}:${userId}`;

// True when the user dismissed the reminder less than 7 days ago.
const isDismissedRecently = (userId) => {
  if (userId === undefined || userId === null) return false;
  try {
    const dismissedAt = Number(localStorage.getItem(getDismissKey(userId)));
    return dismissedAt > 0 && Date.now() - dismissedAt < DISMISS_DURATION_MS;
  } catch {
    return false;
  }
};

// Stores now as the user's dismissal time.
const writeDismissedAt = (userId) => {
  if (userId === undefined || userId === null) return;
  try {
    localStorage.setItem(getDismissKey(userId), String(Date.now()));
  } catch {
    // why: storage unavailable (private mode) — the reminder comes back on the next visit
  }
};

// True for a trainer `/me` whose profile was completed without a phone.
const lacksPhoneAfterProfile = (me) => Boolean(me?.trainerOnboarding?.profileCompleted) && !me?.phone?.trim();

/**
 * Reminder asking a trainer who completed the profile before the phone was required to add one.
 *
 * @param {object} options
 * @param {object|null} options.me - `/me?include=trainerOnboarding` payload, null until loaded.
 * @param {boolean} options.enabled - evaluate only in trainer mode.
 * @param {string|number} options.userId - owner of the dismissal, hidden for 7 days after it.
 * @returns {{ visible: boolean, dismiss: () => void }}
 */
const usePhoneReminder = ({ me, enabled, userId }) => {
  const [dismissed, setDismissed] = useState(() => isDismissedRecently(userId));

  const dismiss = useCallback(() => {
    writeDismissedAt(userId);
    setDismissed(true);
  }, [userId]);

  return { visible: enabled && !dismissed && lacksPhoneAfterProfile(me), dismiss };
};

export default usePhoneReminder;
