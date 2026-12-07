import { useState, useRef, useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';
import PropTypes from 'prop-types';
import { MoreVertical } from 'lucide-react';
import useDismissablePopover from '../hooks/useDismissablePopover';
import useAnchoredPopoverPosition, { placeFlipEnd } from '../hooks/useAnchoredPopoverPosition';

const ENABLED_ITEM_SELECTOR = '.row-menu-item:not(:disabled)';
const ARROW_STEPS = { ArrowDown: 1, ArrowUp: -1 };

// Stops a click inside the menu from reaching the row's own click handler.
const stopRowClick = (e) => e.stopPropagation();

// Enabled items of the open dropdown, in DOM order.
const enabledItems = (dropdown) => Array.from(dropdown?.querySelectorAll(ENABLED_ITEM_SELECTOR) ?? []);

// Focuses the enabled item `step` places away from the focused one, wrapping at both ends.
const focusSiblingItem = (dropdown, step) => {
  const items = enabledItems(dropdown);
  if (items.length === 0) return;
  const current = items.indexOf(document.activeElement);
  const fallback = step > 0 ? 0 : items.length - 1;
  const next = current === -1 ? fallback : (current + step + items.length) % items.length;
  items[next].focus();
};

// Keyboard access for the portaled menu: Enter/Space open on the first enabled item, arrows wrap, Escape/Tab close back at the trigger.
const useRowMenuKeyboard = ({ open, setOpen, triggerRef, dropdownRef }) => {
  const focusFirstOnOpenRef = useRef(false);

  useEffect(() => {
    if (!open || !focusFirstOnOpenRef.current) return;
    focusFirstOnOpenRef.current = false;
    enabledItems(dropdownRef.current)[0]?.focus();
  }, [open, dropdownRef]);

  useEffect(() => {
    if (!open) return undefined;
    // why: closing on keyup lets the Tab default action run while the focused item is still mounted.
    const handleKeyUp = (e) => { if (e.key === 'Tab') setOpen(false); };
    document.addEventListener('keyup', handleKeyUp);
    return () => document.removeEventListener('keyup', handleKeyUp);
  }, [open, setOpen]);

  const handleDismiss = useCallback((reason) => {
    setOpen(false);
    if (reason === 'escape') triggerRef.current?.focus();
  }, [setOpen, triggerRef]);

  const markOpenedWith = (clickEvent) => {
    // why: detail 0 means the click came from Enter/Space (or a screen reader), so the keyboard user lands on the first item.
    focusFirstOnOpenRef.current = !open && clickEvent.detail === 0;
  };

  const handleDropdownKeyDown = (e) => {
    if (e.key === 'Tab') {
      // why: the portal sits at the end of body; moving focus to the trigger first makes Tab continue in the row's order.
      triggerRef.current?.focus();
      return;
    }
    const step = ARROW_STEPS[e.key];
    if (!step) return;
    e.preventDefault();
    focusSiblingItem(dropdownRef.current, step);
  };

  return { handleDismiss, markOpenedWith, handleDropdownKeyDown };
};

// Three-dot row menu; the dropdown is portaled to body (escapes clipping cards) and flips above the trigger near the viewport bottom.
const RowMenu = ({
  ariaLabel,
  onEdit,
  onDelete,
  deleteLabel = 'Excluir',
  deleteDisabled = false,
  deleteDisabledTitle,
  extraItems = [],
  triggerDisabled = false,
}) => {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef(null);
  const triggerRef = useRef(null);
  const { handleDismiss, markOpenedWith, handleDropdownKeyDown } = useRowMenuKeyboard({ open, setOpen, triggerRef, dropdownRef });
  useDismissablePopover({ open, refs: [triggerRef, dropdownRef], onDismiss: handleDismiss });
  useAnchoredPopoverPosition({ open, triggerRef, popoverRef: dropdownRef, place: placeFlipEnd });

  const handleTriggerClick = (e) => {
    e.stopPropagation();
    markOpenedWith(e);
    setOpen((prev) => !prev);
  };

  const handleItemClick = (e, callback) => {
    e.stopPropagation();
    setOpen(false);
    // why: park focus on the trigger so a sheet/dialog opened by the item can return focus here when it closes.
    triggerRef.current?.focus();
    callback();
  };

  return (
    <div className="row-menu" onClick={stopRowClick}>
      <button
        ref={triggerRef}
        type="button"
        className="row-menu-trigger"
        aria-label={ariaLabel}
        title={ariaLabel}
        aria-expanded={open}
        onClick={handleTriggerClick}
        disabled={triggerDisabled}
      >
        <MoreVertical size={20} strokeWidth={2} aria-hidden="true" />
      </button>
      {open && createPortal(
        <div
          ref={dropdownRef}
          className="row-menu-dropdown row-menu-dropdown--portal"
          onClick={stopRowClick}
          onKeyDown={handleDropdownKeyDown}
        >
          {onEdit && (
            <button type="button" className="row-menu-item" onClick={(e) => handleItemClick(e, onEdit)}>
              Editar
            </button>
          )}
          {extraItems.map((item) => (
            <button
              key={item.label}
              type="button"
              className={`row-menu-item${item.danger ? ' row-menu-item--danger' : ''}`}
              onClick={(e) => handleItemClick(e, item.onClick)}
              disabled={item.disabled}
              title={item.title}
            >
              {item.label}
            </button>
          ))}
          {typeof onDelete === 'function' && (
            <button
              type="button"
              className="row-menu-item row-menu-item--danger"
              onClick={(e) => handleItemClick(e, onDelete)}
              disabled={deleteDisabled}
              title={deleteDisabled ? deleteDisabledTitle : undefined}
            >
              {deleteLabel}
            </button>
          )}
        </div>,
        document.body
      )}
    </div>
  );
};

RowMenu.propTypes = {
  ariaLabel: PropTypes.string.isRequired,
  onEdit: PropTypes.func,
  onDelete: PropTypes.func,
  deleteLabel: PropTypes.string,
  deleteDisabled: PropTypes.bool,
  deleteDisabledTitle: PropTypes.string,
  extraItems: PropTypes.arrayOf(PropTypes.shape({
    label: PropTypes.string.isRequired,
    onClick: PropTypes.func.isRequired,
    danger: PropTypes.bool,
    disabled: PropTypes.bool,
    title: PropTypes.string,
  })),
  triggerDisabled: PropTypes.bool,
};

export default RowMenu;
