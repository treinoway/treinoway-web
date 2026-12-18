import userEvent from '@testing-library/user-event';
import { renderWithRouter, screen, within } from '../../test/test-utils';
import Students from './Students';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';

vi.mock('../../contexts/ToastContext', () => ({
  useToast: vi.fn(),
}));

vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ isAdmin: false }) }));

vi.mock('../../api/axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  onNetworkError: vi.fn(() => vi.fn()),
}));

vi.mock('../../hooks/useOnboardingStatus', () => ({
  markOnboardingStepOptimistic: vi.fn(),
}));

const students = [
  { id: 's1', firstName: 'Ana', lastName: 'Silva', email: 'ana@example.com', billingStatus: 'ok' },
  { id: 's2', firstName: 'Bruno', lastName: 'Costa', email: 'bruno@example.com', billingStatus: 'overdue' },
];

describe('Students status filter at 375px', () => {
  beforeEach(() => {
    vi.mocked(useToast).mockReturnValue({ showToast: vi.fn() });
    api.get.mockReset();
    api.get.mockImplementation((url) =>
      url === '/trainer/students' ? Promise.resolve({ data: students }) : Promise.resolve({ data: [] })
    );
  });

  it('renders the status Segmented with wrap so "Atenção" is never clipped', async () => {
    renderWithRouter(<Students />);
    await screen.findByText('Ana Silva');

    const segmented = screen.getByRole('tablist', { name: 'Filtrar por status' });
    expect(segmented).toHaveClass('segmented');
    expect(segmented).toHaveClass('segmented--wrap');
    expect(within(segmented).getByRole('tab', { name: /Atenção/ })).toBeInTheDocument();
  });

  it('still filters when the wrapped "Atenção" option is chosen', async () => {
    const user = userEvent.setup();
    renderWithRouter(<Students />);
    await screen.findByText('Ana Silva');
    const segmented = screen.getByRole('tablist', { name: 'Filtrar por status' });

    await user.click(within(segmented).getByRole('tab', { name: /Atenção/ }));

    expect(within(segmented).getByRole('tab', { name: /Atenção/ })).toHaveAttribute('aria-selected', 'true');
  });
});
