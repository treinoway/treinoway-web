import { screen, waitFor } from '@testing-library/react';
import { renderWithRouter } from '../../test/test-utils';
import MyProtocols from './MyProtocols';
import api from '../../api/axios';

vi.mock('../../api/axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const mockProtocols = [
  {
    id: 1,
    status: 'ACTIVE',
    startDate: '2024-01-01',
    expirationDate: '2024-03-31',
    trainer: { firstName: 'Trainer', lastName: 'Silva' },
  },
  {
    id: 2,
    status: 'COMPLETED',
    startDate: '2023-06-01',
    expirationDate: '2023-08-31',
    trainer: { firstName: 'Trainer', lastName: 'Costa' },
  },
];

describe('MyProtocols', () => {
  beforeEach(() => {
    api.get.mockReset();
  });

  it('shows loading state while data is being fetched', () => {
    api.get.mockImplementation(() => new Promise(() => {}));

    renderWithRouter(<MyProtocols />);

    expect(screen.getByText(/carregando/i)).toBeInTheDocument();
  });

  it('renders the page title', async () => {
    api.get.mockResolvedValue({ data: [] });

    renderWithRouter(<MyProtocols />);

    await waitFor(() => {
      expect(screen.getByText('Minhas rotinas')).toBeInTheDocument();
    });
  });

  it('uses the DS page header with the title in type-h1', async () => {
    api.get.mockResolvedValue({ data: [] });
    renderWithRouter(<MyProtocols />);

    const title = await screen.findByRole('heading', { level: 1, name: 'Minhas rotinas' });
    expect(title).toHaveClass('type-h1');
    expect(title.closest('.ds-page-header')).toBeInTheDocument();
  });

  it('shows empty state when user has no protocols', async () => {
    api.get.mockResolvedValue({ data: [] });

    renderWithRouter(<MyProtocols />);

    await waitFor(() => {
      expect(screen.getByText('Nenhuma rotina atribuída ainda')).toBeInTheDocument();
    });
  });

  it('fetches protocols on mount from /my/protocols', async () => {
    api.get.mockResolvedValue({ data: mockProtocols });

    renderWithRouter(<MyProtocols />);

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith('/my/protocols');
    });
  });

  it('renders protocol cards for each protocol', async () => {
    api.get.mockResolvedValue({ data: mockProtocols });

    renderWithRouter(<MyProtocols />);

    await waitFor(() => {
      expect(screen.getByText('Trainer Silva')).toBeInTheDocument();
      expect(screen.getByText('Trainer Costa')).toBeInTheDocument();
    });
  });

  it('renders link to protocol detail for each protocol card', async () => {
    api.get.mockResolvedValue({ data: mockProtocols });

    renderWithRouter(<MyProtocols />);

    await waitFor(() => {
      const links = screen.getAllByRole('link');
      const detailLinks = links.filter((l) => l.getAttribute('href')?.includes('/my/protocols/'));
      expect(detailLinks).toHaveLength(2);
    });
  });

  it('shows translated status badge for each protocol', async () => {
    api.get.mockResolvedValue({ data: mockProtocols });

    renderWithRouter(<MyProtocols />);

    await waitFor(() => {
      expect(screen.getByText('Ativo')).toBeInTheDocument();
      expect(screen.getByText('Concluído')).toBeInTheDocument();
    });
  });

  it('does not show raw status string in badges', async () => {
    api.get.mockResolvedValue({ data: mockProtocols });

    renderWithRouter(<MyProtocols />);

    await waitFor(() => screen.getByText('Ativo'));

    expect(screen.queryByText('ACTIVE')).not.toBeInTheDocument();
    expect(screen.queryByText('COMPLETED')).not.toBeInTheDocument();
  });

  it('renders expiration dates without showing Invalid Date', async () => {
    api.get.mockResolvedValue({ data: mockProtocols });

    renderWithRouter(<MyProtocols />);

    await waitFor(() => {
      expect(screen.getByText(/31\/03\/2024/)).toBeInTheDocument();
      expect(screen.getByText(/31\/08\/2023/)).toBeInTheDocument();
      expect(screen.queryByText(/Invalid Date/i)).not.toBeInTheDocument();
    });
  });
});
