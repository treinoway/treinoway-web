import { describe, it, expect, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen, within } from '../../test/test-utils';
import CollaboratorActivityDrawer from './CollaboratorActivityDrawer';
import { makeActivity } from '../../test/collaborationFixtures';

const ALLOWED = makeActivity({ id: 'a-1', actionLabel: 'Alterou · Alunos', studentName: 'Maria Souza' });
const DENIED = makeActivity({ id: 'a-2', actionLabel: 'Tentou alterar · Financeiro', statusCode: 403, studentName: null });

// State of useCollaboratorActivity, ready with `items` unless overridden.
const activityState = (overrides = {}) => ({
  items: [ALLOWED, DENIED],
  nextCursor: null,
  status: 'ready',
  error: null,
  loadingMore: false,
  loadMore: vi.fn(),
  ...overrides,
});

// Renders the drawer for Bruno Lima with `activity` and returns the close handler.
const renderDrawer = (activity) => {
  const onClose = vi.fn();
  render(<CollaboratorActivityDrawer name="Bruno Lima" activity={activity} onClose={onClose} />);
  return onClose;
};

describe('CollaboratorActivityDrawer', () => {
  it('opens a DS Drawer titled with the collaborator name and closes with "Fechar"', async () => {
    const user = userEvent.setup();
    const onClose = renderDrawer(activityState());

    const drawer = screen.getByRole('dialog', { name: 'Atividade de Bruno Lima' });
    expect(drawer).toHaveClass('ds-drawer');
    await user.click(within(drawer).getByRole('button', { name: 'Fechar' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('shows "Carregando..." while the first page loads', () => {
    renderDrawer(activityState({ status: 'loading', items: [] }));

    expect(screen.getByRole('status')).toHaveTextContent('Carregando...');
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('shows the error message in an alert when the log fails to load', () => {
    renderDrawer(activityState({ status: 'error', items: [], error: 'Colaborador não encontrado.' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Colaborador não encontrado.');
  });

  it('shows a DS EmptyBlock without entries', () => {
    renderDrawer(activityState({ items: [] }));

    expect(screen.getByRole('heading', { name: 'Nenhuma atividade ainda' }).closest('.empty-block')).not.toBeNull();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('lists the entries in a DS Timeline, marking the denied attempt apart', () => {
    renderDrawer(activityState());

    const timeline = screen.getByRole('list', { name: 'Atividade de Bruno Lima' });
    expect(timeline).toHaveClass('timeline');
    const [allowed, denied] = within(timeline).getAllByRole('listitem');
    expect(allowed).toHaveTextContent('Alterou · Alunos');
    expect(allowed).toHaveTextContent(/Maria Souza · \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/);
    expect(allowed).toHaveClass('timeline__item--answered');
    expect(denied).toHaveTextContent('Tentou alterar · Financeiro');
    expect(denied).toHaveClass('timeline__item--expired');
  });

  it('offers "Carregar mais" only while there is a next cursor', async () => {
    const user = userEvent.setup();
    const activity = activityState({ nextCursor: 'cursor-2' });
    renderDrawer(activity);

    await user.click(screen.getByRole('button', { name: 'Carregar mais' }));

    expect(activity.loadMore).toHaveBeenCalledTimes(1);
  });

  it('hides "Carregar mais" on the last page', () => {
    renderDrawer(activityState({ nextCursor: null }));

    expect(screen.queryByRole('button', { name: 'Carregar mais' })).not.toBeInTheDocument();
  });

  it('disables the button with "Carregando..." while the next page loads', () => {
    renderDrawer(activityState({ nextCursor: 'cursor-2', loadingMore: true }));

    expect(screen.getByRole('button', { name: 'Carregando...' })).toBeDisabled();
  });

  it('keeps the entries and shows the error when a next page fails', () => {
    renderDrawer(activityState({ nextCursor: 'cursor-2', error: 'Falha ao carregar mais.' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Falha ao carregar mais.');
    expect(screen.getByText('Alterou · Alunos')).toBeInTheDocument();
  });
});
