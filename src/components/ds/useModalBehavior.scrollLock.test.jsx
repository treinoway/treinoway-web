import { useState } from 'react';
import PropTypes from 'prop-types';
import userEvent from '@testing-library/user-event';
import { render, screen } from '../../test/test-utils';
import Modal from './Modal';
import Drawer from './Drawer';
import Popover from './Popover';
import ConfirmDialog from './ConfirmDialog';

const OVERLAYS = [['Modal', Modal], ['Drawer', Drawer], ['Popover', Popover]];

// Renders `Overlay` open until its own close button calls onClose.
const ClosableOverlay = ({ Overlay }) => {
  const [open, setOpen] = useState(true);
  if (!open) return <p>Fechado</p>;
  return <Overlay title="Detalhes" onClose={() => setOpen(false)}><p>Conteúdo</p></Overlay>;
};

ClosableOverlay.propTypes = { Overlay: PropTypes.elementType.isRequired };

// A Drawer with a ConfirmDialog stacked on top, each closable on its own.
const StackedOverlays = () => {
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(true);
  if (!drawerOpen) return null;
  return (
    <Drawer title="Exercício" onClose={() => setDrawerOpen(false)}>
      <p>Conteúdo</p>
      {confirmOpen && (
        <ConfirmDialog message="Descartar alterações?" confirmLabel="Descartar" onConfirm={vi.fn()} onCancel={() => setConfirmOpen(false)} />
      )}
    </Drawer>
  );
};

describe('useModalBehavior body scroll lock', () => {
  beforeEach(() => {
    document.body.style.overflow = '';
  });

  afterEach(() => {
    document.body.style.overflow = '';
  });

  it.each(OVERLAYS)('locks the page scroll while a %s is open and restores it on unmount', (_name, Overlay) => {
    const { unmount } = render(<Overlay title="Detalhes" onClose={vi.fn()}><p>Conteúdo</p></Overlay>);

    expect(document.body.style.overflow).toBe('hidden');

    unmount();

    expect(document.body.style.overflow).toBe('');
  });

  it.each(OVERLAYS)('restores the page scroll when the %s is closed by the user', async (_name, Overlay) => {
    const user = userEvent.setup();
    render(<ClosableOverlay Overlay={Overlay} />);
    expect(document.body.style.overflow).toBe('hidden');

    await user.click(screen.getByRole('button', { name: 'Fechar' }));

    expect(screen.getByText('Fechado')).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');
  });

  it('restores the overflow value the page had before opening', () => {
    document.body.style.overflow = 'auto';
    const { unmount } = render(<Modal title="Detalhes" onClose={vi.fn()}><p>Conteúdo</p></Modal>);
    expect(document.body.style.overflow).toBe('hidden');

    unmount();

    expect(document.body.style.overflow).toBe('auto');
  });

  it('keeps the page locked while a stacked overlay closes and unlocks when the last one closes', async () => {
    const user = userEvent.setup();
    render(<StackedOverlays />);
    expect(document.body.style.overflow).toBe('hidden');

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Exercício' })).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');

    await user.click(screen.getByRole('button', { name: 'Fechar' }));

    expect(screen.queryByRole('dialog', { name: 'Exercício' })).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('');
  });
});
