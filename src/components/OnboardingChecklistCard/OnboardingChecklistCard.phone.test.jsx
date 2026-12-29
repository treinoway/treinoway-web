import { renderWithRouter, screen } from '../../test/test-utils';
import OnboardingChecklistCard from './OnboardingChecklistCard';
import api from '../../api/axios';
import { useAuth } from '../../contexts/AuthContext';

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

vi.mock('../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));

const ME_URL = '/me?include=trainerOnboarding,address';

const pendingOnboarding = {
  profileCompleted: false,
  firstStudentLinked: false,
  firstProtocolCreated: false,
  firstAnamnesisSent: false,
};

// A trainer /me payload with name, surname and avatar, overridable per test.
const buildTrainerMe = (overrides = {}) => ({
  id: 1,
  email: 'trainer@example.com',
  roles: ['TRAINER'],
  firstName: 'Ana',
  lastName: 'Silva',
  avatarUrl: 'https://cdn.example.com/ana.png',
  phone: null,
  trainerOnboarding: pendingOnboarding,
  ...overrides,
});

// Answers GET /me with the given payload and rejects any other URL.
const mockMeResponse = (data) => {
  api.get.mockImplementation((url) => (
    url === ME_URL ? Promise.resolve({ data }) : Promise.reject(new Error(`unexpected url ${url}`))
  ));
};

describe('OnboardingChecklistCard — phone in "Complete seu perfil" (criterion 10)', () => {
  beforeEach(() => {
    api.get.mockReset();
    sessionStorage.clear();
    localStorage.clear();
    vi.mocked(useAuth).mockReturnValue({ hasRole: (role) => role === 'TRAINER', user: { id: 1 } });
  });

  it('lists the phone as the missing field for a trainer with name, surname and avatar', async () => {
    mockMeResponse(buildTrainerMe());
    renderWithRouter(<OnboardingChecklistCard />);

    expect(await screen.findByText(/^Falta: telefone$/i)).toBeInTheDocument();
    expect(screen.queryByText('Revise seus dados')).not.toBeInTheDocument();
  });

  it('lists the phone after the other missing fields', async () => {
    mockMeResponse(buildTrainerMe({ avatarUrl: null }));
    renderWithRouter(<OnboardingChecklistCard />);

    expect(await screen.findByText(/^Falta: foto e telefone$/i)).toBeInTheDocument();
  });

  it('leaves the phone out of the missing fields once the trainer has one', async () => {
    mockMeResponse(buildTrainerMe({ avatarUrl: null, phone: '+5511999998888' }));
    renderWithRouter(<OnboardingChecklistCard />);

    expect(await screen.findByText(/^Falta: foto$/i)).toBeInTheDocument();
    expect(screen.queryByText(/telefone/i)).not.toBeInTheDocument();
  });
});
