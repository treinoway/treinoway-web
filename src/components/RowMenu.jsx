import { useState, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import PropTypes from 'prop-types';
import { MoreVertical } from 'lucide-react';
import useDismissablePopover from '../hooks/useDismissablePopover';
import useAnchoredPopoverPosition, { placeFlipEnd } from '../hooks/useAnchoredPopoverPosition';

// Stops a click inside the menu from reaching the row's own click handler.
const stopRowClick = (e) => e.stopPropagation();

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
  const handleDismiss = useCallback(() => setOpen(false), []);
  useDismissablePopover({ open, refs: [triggerRef, dropdownRef], onDismiss: handleDismiss });
  useAnchoredPopoverPosition({ open, triggerRef, popoverRef: dropdownRef, place: placeFlipEnd });

  const handleTriggerClick = (e) => {
    e.stopPropagation();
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
        <div ref={dropdownRef} className="row-menu-dropdown row-menu-dropdown--portal" onClick={stopRowClick}>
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
