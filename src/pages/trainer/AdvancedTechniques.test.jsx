import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import AdvancedTechniques from './AdvancedTechniques';
import { useToast } from '../../contexts/ToastContext';
import api from '../../api/axios';
import { DROP_SET, OWN_TECHNIQUE, makeTechnique, techniqueEnvelope } from '../../test/advancedTechniqueFixtures';
import { cellUnder, expectCellParity, expectColumnHeaders } from '../../test/libraryTable';

// Mutable auth state the AuthContext mock returns; each test picks the role.
const authState = vi.hoisted(() => ({ isAdmin: true }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => authState }));
vi.mock('../../contexts/ToastContext', () => ({ useToast: vi.fn() }));
vi.mock('../../api/axios', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  onNetworkError: vi.fn(() => vi.fn()),
}));

const mockShowToast = vi.fn();

// Test helper: LocationProbe.
const LocationProbe = () => <div data-testid="location">{useLocation().pathname}</div>;

// Test helper: renderPage.
const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/trainer/advanced-techniques']}>
      <Routes>
        <Route path="/trainer/advanced-techniques" element={<AdvancedTechniques />} />
        <Route path="*" element={<LocationProbe />} />
      </Routes>
    </MemoryRouter>,
  );

describe('AdvancedTechniques library page (criterion 9)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // why: the default render is an admin, who sees the Visibilidade column; non-admin tests set isAdmin = false.
    authState.isAdmin = true;
    vi.mocked(useToast).mockReturnValue({ showToast: mockShowToast });
    api.get.mockResolvedValue(techniqueEnvelope([DROP_SET, OWN_TECHNIQUE]));
  });

  it('renders the page title and fetches /trainer/advanced-techniques', async () => {
    renderPage();

    expect(screen.getByRole('heading', { name: 'Técnicas avançadas' })).toBeInTheDocument();
    expect(await screen.findByText('Drop set')).toBeInTheDocument();
    expect(screen.getByText('Tempo 3-1-3')).toBeInTheDocument();
    expect(api.get.mock.calls[0][0]).toBe('/trainer/advanced-techniques');
  });

  it('shows an admin the Público badge only on system techniques', async () => {
    authState.isAdmin = true;
    renderPage();
    await screen.findByText('Drop set');

    expect(screen.getAllByText('Público')).toHaveLength(1);
    const systemRow = screen.getByRole('row', { name: /Drop set/ });
    expect(cellUnder(systemRow, 'Visibilidade')).toHaveTextContent(/^Público$/);
    expect(cellUnder(screen.getByRole('row', { name: /Tempo 3-1-3/ }), 'Visibilidade')).toHaveTextContent(/^—$/);
  });

  it('renders the list as a design-system table with the technique columns, visibility and no selection column for an admin', async () => {
    authState.isAdmin = true;
    renderPage();

    const table = await screen.findByRole('table');
    expect(table).toHaveClass('table', 'library-table');
    expect(table.closest('.table-card')).not.toBeNull();
    expectColumnHeaders(['Técnica', 'Mídia', 'Visibilidade', 'Ações']);
    expect(screen.queryByRole('columnheader', { name: 'Selecionar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('hides the Visibilidade column and the Público badge from a non-admin, still listing system techniques', async () => {
    authState.isAdmin = false;
    renderPage();

    const table = await screen.findByRole('table');
    expect(table).toHaveClass('table', 'library-table');
    expectColumnHeaders(['Técnica', 'Mídia', 'Ações']);
    expect(screen.queryByRole('columnheader', { name: 'Visibilidade' })).not.toBeInTheDocument();
    expect(screen.queryByText('Público')).not.toBeInTheDocument();
    const systemRow = screen.getByRole('row', { name: /Drop set/ });
    expect(within(systemRow).getByRole('button', { name: 'Abrir técnica Drop set' })).toBeInTheDocument();
    expectCellParity(systemRow);
    expectCellParity(screen.getByRole('row', { name: /Tempo 3-1-3/ }));
  });

  it('keeps a system technique read-only for a non-admin and the own technique menu in the Ações column', async () => {
    authState.isAdmin = false;
    renderPage();

    const systemRow = await screen.findByRole('row', { name: /Drop set/ });
    expect(cellUnder(systemRow, 'Ações')).toBeEmptyDOMElement();
    const ownRow = screen.getByRole('row', { name: /Tempo 3-1-3/ });
    expect(within(cellUnder(ownRow, 'Ações')).getByRole('button', { name: 'Ações da técnica Tempo 3-1-3' })).toBeInTheDocument();
  });

  it('keeps the description as subtitle in the name cell of a system technique, with an empty actions cell', async () => {
    renderPage();

    const row = await screen.findByRole('row', { name: /Drop set/ });
    const nameCell = cellUnder(row, 'Técnica');
    expect(within(nameCell).getByRole('button', { name: 'Abrir técnica Drop set' })).toHaveTextContent('Drop set');
    expect(within(nameCell).getByText('Na falha, reduz a carga e continua sem descanso.')).toBeInTheDocument();
    expect(screen.getAllByText('Na falha, reduz a carga e continua sem descanso.')).toHaveLength(1);
    expect(cellUnder(row, 'Mídia')).toHaveTextContent(/^—$/);
    expect(within(row).getAllByRole('cell')[3]).toBeEmptyDOMElement();
    expectCellParity(row);
  });

  it('fills the row of an own technique: subtitle, "—" cells and the actions menu', async () => {
    renderPage();

    const row = await screen.findByRole('row', { name: /Tempo 3-1-3/ });
    expect(within(cellUnder(row, 'Técnica')).getByText('Fase excêntrica de três segundos.')).toBeInTheDocument();
    expect(cellUnder(row, 'Mídia')).toHaveTextContent(/^—$/);
    expect(cellUnder(row, 'Visibilidade')).toHaveTextContent(/^—$/);
    expect(within(within(row).getAllByRole('cell')[3]).getByRole('button', { name: 'Ações da técnica Tempo 3-1-3' })).toBeInTheDocument();
    expectCellParity(row);
  });

  it('shows "Vídeo" or "GIF" in the media column according to the media the technique carries', async () => {
    api.get.mockResolvedValue(techniqueEnvelope([
      makeTechnique({ id: 'tech-video', name: 'Bi-set', videoUrl: 'https://www.youtube.com/watch?v=abc123XYZ' }),
      makeTechnique({ id: 'tech-gif', name: 'Pirâmide', gifUrl: 'https://media.example.com/piramide.gif' }),
    ]));
    renderPage();

    const videoRow = await screen.findByRole('row', { name: /Bi-set/ });
    expect(cellUnder(videoRow, 'Mídia')).toHaveTextContent(/^Vídeo$/);
    expect(cellUnder(screen.getByRole('row', { name: /Pirâmide/ }), 'Mídia')).toHaveTextContent(/^GIF$/);
    expect(screen.getAllByText('Vídeo')).toHaveLength(1);
    expect(screen.getAllByText('GIF')).toHaveLength(1);
  });

  it('opens the editor when a non-interactive cell of the row is clicked', async () => {
    const user = userEvent.setup();
    renderPage();

    const row = await screen.findByRole('row', { name: /Tempo 3-1-3/ });
    await user.click(cellUnder(row, 'Visibilidade'));

    expect(await screen.findByTestId('location')).toHaveTextContent('/trainer/advanced-techniques/tech-own');
  });

  it('does not open the editor when the actions menu trigger is clicked', async () => {
    const user = userEvent.setup();
    renderPage();

    const row = await screen.findByRole('row', { name: /Tempo 3-1-3/ });
    await user.click(within(row).getByRole('button', { name: 'Ações da técnica Tempo 3-1-3' }));

    expect(within(row).getByRole('button', { name: 'Excluir' })).toBeInTheDocument();
    expect(screen.queryByTestId('location')).not.toBeInTheDocument();
  });

  it('offers no actions menu for system techniques but does for own ones', async () => {
    renderPage();
    await screen.findByText('Drop set');

    expect(screen.queryByRole('button', { name: /ações da técnica Drop set/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /ações da técnica Tempo 3-1-3/i })).toBeInTheDocument();
  });

  it('sends the search term as q', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Drop set');

    await user.type(screen.getByRole('searchbox', { name: /buscar técnicas/i }), 'tempo');

    await waitFor(() => {
      const lastParams = api.get.mock.calls.at(-1)[1]?.params;
      expect(lastParams).toMatchObject({ q: 'tempo' });
    });
  });

  it('navigates to the editor when opening a row and when creating', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Drop set');

    await user.click(screen.getByRole('button', { name: 'Abrir técnica Tempo 3-1-3' }));

    expect(await screen.findByTestId('location')).toHaveTextContent('/trainer/advanced-techniques/tech-own');
  });

  it('goes to /new from the "Nova técnica" button', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Drop set');

    await user.click(screen.getByRole('button', { name: /nova técnica/i }));

    expect(await screen.findByTestId('location')).toHaveTextContent('/trainer/advanced-techniques/new');
  });

  it('deletes an own technique through the ConfirmDialog', async () => {
    const user = userEvent.setup();
    api.delete.mockResolvedValue({ data: OWN_TECHNIQUE });
    renderPage();
    await screen.findByText('Tempo 3-1-3');

    await user.click(screen.getByRole('button', { name: /ações da técnica Tempo 3-1-3/i }));
    await user.click(screen.getByText('Excluir'));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /excluir/i }));

    await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/trainer/advanced-techniques/tech-own'));
  });

  it('does not delete when the confirmation is cancelled', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText('Tempo 3-1-3');

    await user.click(screen.getByRole('button', { name: /ações da técnica Tempo 3-1-3/i }));
    await user.click(screen.getByText('Excluir'));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /cancelar/i }));

    expect(api.delete).not.toHaveBeenCalled();
  });

  it('shows an error state with retry when loading fails', async () => {
    api.get.mockRejectedValue(Object.assign(new Error('x'), { userMessage: 'Falha de rede' }));
    renderPage();

    expect(await screen.findByText('Não foi possível carregar as técnicas')).toBeInTheDocument();
  });
});
