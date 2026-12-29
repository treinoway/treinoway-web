import api from '../api/axios';

vi.mock('../api/axios', () => ({ default: { get: vi.fn() } }));

// Loads the module fresh with GTM on or off.
const loadConversions = async (containerId = 'GTM-TEST123') => {
  vi.resetModules();
  vi.stubEnv('VITE_GTM_ID', containerId);
  return import('./conversions');
};

describe('conversions', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockReset();
    window.dataLayer = [];
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    delete window.dataLayer;
  });

  it('pushes teufit_conta_criada when a trainer account is created', async () => {
    const { trackTrainerAccountCreated } = await loadConversions();

    trackTrainerAccountCreated();

    expect(window.dataLayer).toEqual([{ event: 'teufit_conta_criada' }]);
  });

  it('pushes teufit_primeiro_treino_enviado when the routine sent is the only one', async () => {
    const { trackFirstTrainingSent } = await loadConversions();
    vi.mocked(api.get).mockResolvedValue({ data: [{ id: 'p1' }] });

    await trackFirstTrainingSent();

    expect(api.get).toHaveBeenCalledWith('/trainer/protocols');
    expect(window.dataLayer).toEqual([{ event: 'teufit_primeiro_treino_enviado' }]);
  });

  it('pushes nothing when the trainer already had routines', async () => {
    const { trackFirstTrainingSent } = await loadConversions();
    vi.mocked(api.get).mockResolvedValue({ data: [{ id: 'p2' }, { id: 'p1' }] });

    await trackFirstTrainingSent();

    expect(window.dataLayer).toEqual([]);
  });

  it('swallows a failed lookup', async () => {
    const { trackFirstTrainingSent } = await loadConversions();
    vi.mocked(api.get).mockRejectedValue(new Error('offline'));

    await expect(trackFirstTrainingSent()).resolves.toBeUndefined();
    expect(window.dataLayer).toEqual([]);
  });

  it('makes no request when GTM is off', async () => {
    const { trackFirstTrainingSent } = await loadConversions('');

    await trackFirstTrainingSent();

    expect(api.get).not.toHaveBeenCalled();
    expect(window.dataLayer).toEqual([]);
  });
});
