import { renderWithRouter, screen } from '../../test/test-utils';
import UsersList from './UsersList';
import { listUsers } from '../api';
import { breaksLongWords, computedValue, viewportOf } from '../../test/responsive/cascade';

vi.mock('../api', () => ({ listUsers: vi.fn() }));

const MOBILE = viewportOf(375);
const LONG_EMAIL = 'maria.fernanda.albuquerque.silva@academiaexemplo.com.br';

const user = {
  id: 'u1',
  firstName: 'Maria',
  lastName: 'Fernanda',
  email: LONG_EMAIL,
  roles: ['trainer'],
  isStudent: false,
  deletedAt: null,
  createdAt: '2026-10-01T12:00:00.000Z',
};

describe('Manager UsersList at 375px', () => {
  beforeEach(() => {
    vi.mocked(listUsers).mockReset();
    vi.mocked(listUsers).mockResolvedValue({ items: [user], total: 1 });
  });

  it('renders the users table inside an admin-table-wrap that scrolls horizontally', async () => {
    renderWithRouter(<UsersList />);
    await screen.findByRole('button', { name: 'Maria Fernanda' });

    const wrap = screen.getByRole('table').closest('.admin-table-wrap');
    expect(wrap).not.toBeNull();
    expect(['auto', 'scroll']).toContain(computedValue(wrap, 'overflow-x', MOBILE));
  });

  it('breaks the long email both under the name (mobile) and in the email column', async () => {
    renderWithRouter(<UsersList />);
    await screen.findByRole('button', { name: 'Maria Fernanda' });

    const emails = screen.getAllByText(LONG_EMAIL);
    expect(emails.length).toBeGreaterThan(0);
    emails.forEach((email) => expect(breaksLongWords(email, MOBILE, email.closest('table'))).toBe(true));
  });
});
