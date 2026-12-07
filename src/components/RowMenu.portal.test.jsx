import userEvent from '@testing-library/user-event';
import { render, screen, fireEvent, waitFor } from '../test/test-utils';
import RowMenu from './RowMenu';

const TRIGGER_NAME = 'Ações do convite';
const ORIGINAL_VIEWPORT = { width: window.innerWidth, height: window.innerHeight };

// Sets the jsdom viewport size.
const setViewport = (width, height) => {
  Object.defineProperty(window, 'innerWidth', { value: width, configurable: true, writable: true });
  Object.defineProperty(window, 'innerHeight', { value: height, configurable: true, writable: true });
};

// A DOMRect-like box for the trigger, `top` px from the viewport top.
const triggerRect = (top) => ({ top, bottom: top + 24, left: 311, right: 355, width: 44, height: 24, x: 311, y: top, toJSON: () => ({}) });

// Renders the menu as the last row action inside a card that clips its overflow, like nutri Convites.
const renderInClippingCard = (props = {}) => render(
  <div role="list" style={{ overflow: 'hidden' }}>
    <div role="listitem">
      <span>convite@exemplo.com</span>
      <RowMenu ariaLabel={TRIGGER_NAME} {...props} />
    </div>
  </div>
);

// The dropdown that holds the given menu item.
const dropdownOf = (itemName) => screen.getByRole('button', { name: itemName }).closest('.row-menu-dropdown');

// The --popover-top coordinate (px) written on the dropdown.
const popoverTop = (dropdown) => parseFloat(dropdown.style.getPropertyValue('--popover-top'));

describe('RowMenu portal dropdown', () => {
  let onEdit;
  let onDelete;
  let onResend;

  beforeEach(() => {
    onEdit = vi.fn();
    onDelete = vi.fn();
    onResend = vi.fn();
    setViewport(375, 667);
  });

  afterEach(() => {
    setViewport(ORIGINAL_VIEWPORT.width, ORIGINAL_VIEWPORT.height);
    vi.restoreAllMocks();
  });

  it('renders the open dropdown in document.body, outside the clipping card', async () => {
    const user = userEvent.setup();
    const { container } = renderInClippingCard({ onEdit, onDelete });

    await user.click(screen.getByRole('button', { name: TRIGGER_NAME }));

    const dropdown = dropdownOf('Editar');
    expect(dropdown).toHaveClass('row-menu-dropdown--portal');
    expect(dropdown.parentElement).toBe(document.body);
    expect(container).not.toContainElement(dropdown);
  });

  it('keeps every portaled item clickable', async () => {
    const user = userEvent.setup();
    renderInClippingCard({ onEdit, onDelete, deleteLabel: 'Revogar', extraItems: [{ label: 'Reenviar', onClick: onResend }] });
    const trigger = screen.getByRole('button', { name: TRIGGER_NAME });

    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: 'Reenviar' }));
    expect(onResend).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button', { name: 'Reenviar' })).not.toBeInTheDocument();

    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: 'Revogar' }));
    expect(onDelete).toHaveBeenCalledOnce();

    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: 'Editar' }));
    expect(onEdit).toHaveBeenCalledOnce();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('opens below the trigger when there is room underneath', async () => {
    const user = userEvent.setup();
    renderInClippingCard({ onEdit, onDelete });
    const trigger = screen.getByRole('button', { name: TRIGGER_NAME });
    vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue(triggerRect(100));

    await user.click(trigger);

    expect(popoverTop(dropdownOf('Editar'))).toBeGreaterThanOrEqual(124);
  });

  it('flips above the trigger when the row sits at the bottom of the viewport', async () => {
    const user = userEvent.setup();
    renderInClippingCard({ onEdit, onDelete });
    const trigger = screen.getByRole('button', { name: TRIGGER_NAME });
    vi.spyOn(trigger, 'getBoundingClientRect').mockReturnValue(triggerRect(640));

    await user.click(trigger);

    expect(popoverTop(dropdownOf('Editar'))).toBeLessThan(640);
  });
});

describe('RowMenu outside tap', () => {
  it('closes on a pointerdown outside the trigger and the portaled dropdown', async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    renderInClippingCard({ onEdit, onDelete: vi.fn() });
    const trigger = screen.getByRole('button', { name: TRIGGER_NAME });
    await user.click(trigger);

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Editar' }));
    expect(screen.getByRole('button', { name: 'Editar' })).toBeInTheDocument();

    fireEvent.pointerDown(document.body);

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument());
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(onEdit).not.toHaveBeenCalled();
  });
});
