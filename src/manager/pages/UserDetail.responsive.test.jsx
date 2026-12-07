import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { render, screen, within, waitFor } from '../../test/test-utils';
import UserDetail from './UserDetail';
import api from '../../api/axios';

vi.mock('../../api/axios', () => ({
  default: { get: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const trainerOverview = {
  user: {
    id: 'u1',
    firstName: 'Ana',
    lastName: 'Silva',
    email: 'ana@example.com',
    roles: ['trainer'],
    status: 'ACTIVE',
    createdAt: '2026-10-01T12:00:00.000Z',
    deletedAt: null,
  },
  trainer: { id: 't1', createdAt: '2026-10-01T12:00:00.000Z', planTier: 'PRO' },
  counts: {
    students: 7,
    activeStudents: 5,
    protocolsCreated: 11,
    trainingTemplates: 3,
    exerciseTemplates: 4,
    challenges: 2,
    trainers: 0,
    protocolsAssigned: 0,
    workoutSessions: 9,
  },
  lastWorkoutAt: null,
};

// Empty paginated response for every tab list.
const emptyPage = { data: { items: [], total: 0, page: 1, pageSize: 20 } };

// Renders the user detail page of u1.
const renderDetail = () =>
  render(
    <MemoryRouter initialEntries={['/manager/users/u1']}>
      <Routes>
        <Route path="/manager/users/:userId" element={<UserDetail />} />
      </Routes>
    </MemoryRouter>
  );

describe('Manager UserDetail tabs at 375px', () => {
  beforeEach(() => {
    api.get.mockReset();
    api.get.mockImplementation((url) =>
      url === '/admin/manager/users/u1' ? Promise.resolve({ data: trainerOverview }) : Promise.resolve(emptyPage)
    );
  });

  it('renders the section tabs Segmented with wrap', async () => {
    renderDetail();
    await screen.findByRole('heading', { name: /Ana Silva/ });

    const segmented = screen.getByRole('tablist', { name: 'Seções do usuário' });
    expect(segmented).toHaveClass('segmented');
    expect(segmented).toHaveClass('segmented--wrap');
  });

  it('switches tabs through the wrapped Segmented', async () => {
    const user = userEvent.setup();
    renderDetail();
    await screen.findByRole('heading', { name: /Ana Silva/ });
    const segmented = screen.getByRole('tablist', { name: 'Seções do usuário' });
    const lastTab = within(segmented).getAllByRole('tab').at(-1);

    await user.click(lastTab);

    await waitFor(() => expect(lastTab).toHaveAttribute('aria-selected', 'true'));
  });
});
