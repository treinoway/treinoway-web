import { renderHook, act } from '../test/test-utils';
import usePhoneReminder from './usePhoneReminder';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-01T12:00:00.000Z').getTime();

// Builds a trainer `/me` payload with the profile step and phone given.
const trainerMe = ({ profileCompleted = true, phone = null } = {}) => ({
  id: 1,
  roles: ['TRAINER'],
  phone,
  trainerOnboarding: { profileCompleted },
});

// Storage key of the user's dismissal time.
const dismissKey = (userId) => `treinoway:phoneReminderDismissedAt:${userId}`;

// Renders the hook with the given options.
const renderReminder = (options) => renderHook(() => usePhoneReminder(options));

describe('usePhoneReminder', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.spyOn(Date, 'now').mockReturnValue(NOW);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is visible for a trainer whose completed profile has no phone', () => {
    const { result } = renderReminder({ me: trainerMe(), enabled: true, userId: 1 });

    expect(result.current.visible).toBe(true);
  });

  it('is visible when the phone is only blank spaces', () => {
    const { result } = renderReminder({ me: trainerMe({ phone: '   ' }), enabled: true, userId: 1 });

    expect(result.current.visible).toBe(true);
  });

  it('is hidden outside trainer mode', () => {
    const { result } = renderReminder({ me: trainerMe(), enabled: false, userId: 1 });

    expect(result.current.visible).toBe(false);
  });

  it('is hidden for a /me without trainer onboarding', () => {
    const { result } = renderReminder({ me: { id: 1, roles: ['STUDENT'], phone: null }, enabled: true, userId: 1 });

    expect(result.current.visible).toBe(false);
  });

  it('is hidden while /me is not loaded', () => {
    const { result } = renderReminder({ me: null, enabled: true, userId: 1 });

    expect(result.current.visible).toBe(false);
  });

  it('is hidden while the profile step is not completed', () => {
    const { result } = renderReminder({ me: trainerMe({ profileCompleted: false }), enabled: true, userId: 1 });

    expect(result.current.visible).toBe(false);
  });

  it('is hidden when the trainer already has a phone', () => {
    const { result } = renderReminder({ me: trainerMe({ phone: '+5511999998888' }), enabled: true, userId: 1 });

    expect(result.current.visible).toBe(false);
  });

  it('dismissing hides it and stores the current time under the user key', () => {
    const { result } = renderReminder({ me: trainerMe(), enabled: true, userId: 1 });

    act(() => result.current.dismiss());

    expect(result.current.visible).toBe(false);
    expect(localStorage.getItem(dismissKey(1))).toBe(String(NOW));
  });

  it('stays hidden 6 days after the dismissal', () => {
    localStorage.setItem(dismissKey(1), String(NOW));
    vi.mocked(Date.now).mockReturnValue(NOW + 6 * DAY_MS);

    const { result } = renderReminder({ me: trainerMe(), enabled: true, userId: 1 });

    expect(result.current.visible).toBe(false);
  });

  it('comes back 8 days after the dismissal', () => {
    localStorage.setItem(dismissKey(1), String(NOW));
    vi.mocked(Date.now).mockReturnValue(NOW + 8 * DAY_MS);

    const { result } = renderReminder({ me: trainerMe(), enabled: true, userId: 1 });

    expect(result.current.visible).toBe(true);
  });

  it('keeps each user dismissal separate', () => {
    const first = renderReminder({ me: trainerMe(), enabled: true, userId: 1 });
    act(() => first.result.current.dismiss());

    const second = renderReminder({ me: { ...trainerMe(), id: 2 }, enabled: true, userId: 2 });

    expect(second.result.current.visible).toBe(true);
    expect(localStorage.getItem(dismissKey(1))).toBe(String(NOW));
    expect(localStorage.getItem(dismissKey(2))).toBeNull();
  });

  it('a dismissal stored for the user hides it on the next mount', () => {
    const first = renderReminder({ me: trainerMe(), enabled: true, userId: 1 });
    act(() => first.result.current.dismiss());
    first.unmount();

    const second = renderReminder({ me: trainerMe(), enabled: true, userId: 1 });

    expect(second.result.current.visible).toBe(false);
  });
});
