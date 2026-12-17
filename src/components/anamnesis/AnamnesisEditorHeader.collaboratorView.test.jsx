import { describe, it, expect, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { render, screen } from '../../test/test-utils';
import AnamnesisEditorHeader from './AnamnesisEditorHeader';

const ownAnamnesis = { id: 'a1', title: 'Anamnese de Saúde', version: 2, isGeneral: false, parentId: 'p1' };
const generalAnamnesis = { id: 'a2', title: 'Anamnese Geral', version: 1, isGeneral: true, parentId: null };
const MENU_NAME = 'Mais ações da anamnese';

// Handlers of the header; `withAssign: false` leaves onAssign out, as the workspace does when sending is not allowed.
const buildHandlers = ({ withAssign }) => ({
  onPreview: vi.fn(),
  onFork: vi.fn(),
  onCopy: vi.fn(),
  ...(withAssign ? { onAssign: vi.fn() } : {}),
});

// Renders the header for `anamnesis` with or without onAssign and returns the handlers.
const renderHeader = (anamnesis, { withAssign }) => {
  const handlers = buildHandlers({ withAssign });
  render(<AnamnesisEditorHeader anamnesis={anamnesis} hasSections {...handlers} />);
  return handlers;
};

// Opens the actions menu when the header renders one (a general anamnesis without onAssign may have nothing to put in it).
const openMenuIfPresent = async (user) => {
  const trigger = screen.queryByRole('button', { name: MENU_NAME });
  if (trigger) await user.click(trigger);
};

describe('AnamnesisEditorHeader without onAssign (collaborator not allowed to send)', () => {
  it('own anamnesis: no "Enviar para alunos" primary nor menu item; preview and "Nova versão" stay', async () => {
    const user = userEvent.setup();
    const handlers = renderHeader(ownAnamnesis, { withAssign: false });

    expect(screen.queryByRole('button', { name: 'Enviar para alunos' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pré-visualizar' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: MENU_NAME }));
    expect(screen.queryByRole('button', { name: 'Enviar para alunos' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Nova versão' }));
    expect(handlers.onFork).toHaveBeenCalledTimes(1);
  });

  it('general anamnesis: no "Enviar para alunos" in the menu; copy and preview stay', async () => {
    const user = userEvent.setup();
    const handlers = renderHeader(generalAnamnesis, { withAssign: false });

    expect(screen.getByRole('button', { name: 'Pré-visualizar' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Copiar para minha coleção' }));
    expect(handlers.onCopy).toHaveBeenCalledTimes(1);

    await openMenuIfPresent(user);
    expect(screen.queryByRole('button', { name: 'Enviar para alunos' })).not.toBeInTheDocument();
  });
});

describe('AnamnesisEditorHeader with onAssign', () => {
  it('own anamnesis: "Enviar para alunos" is the primary action and calls onAssign', async () => {
    const user = userEvent.setup();
    const handlers = renderHeader(ownAnamnesis, { withAssign: true });

    const send = screen.getByRole('button', { name: 'Enviar para alunos' });
    expect(send).toHaveClass('btn--primary');
    await user.click(send);
    expect(handlers.onAssign).toHaveBeenCalledTimes(1);
  });

  it('general anamnesis: "Enviar para alunos" is in the menu and calls onAssign', async () => {
    const user = userEvent.setup();
    const handlers = renderHeader(generalAnamnesis, { withAssign: true });

    expect(screen.queryByRole('button', { name: 'Enviar para alunos' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: MENU_NAME }));
    await user.click(screen.getByRole('button', { name: 'Enviar para alunos' }));
    expect(handlers.onAssign).toHaveBeenCalledTimes(1);
  });
});
