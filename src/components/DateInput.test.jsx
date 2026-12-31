import { useState } from 'react';
import PropTypes from 'prop-types';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { fireEvent, render, screen } from '../test/test-utils';
import DateInput from './DateInput';

const FILLED = '1990-05-15';
const FILLED_TEXT = '15/05/1990';
const handleChange = vi.fn();

// Parent form that stores what the field reports and can change the value from outside.
const Form = ({ initial = '' }) => {
  const [value, setValue] = useState(initial);
  return (
    <>
      <label htmlFor="date">Data</label>
      <DateInput
        id="date"
        value={value}
        onChange={(event) => {
          handleChange(event.target.value);
          setValue(event.target.value);
        }}
      />
      <button type="button" onClick={() => setValue(FILLED)}>Restaurar</button>
      <button type="button" onClick={() => setValue('')}>Limpar</button>
    </>
  );
};

Form.propTypes = { initial: PropTypes.string };

// The date text field.
const field = () => screen.getByLabelText('Data');

// Replaces the whole text in one single change (user-event refuses to paste over a field already at its maxLength).
const replaceText = (text) => fireEvent.change(field(), { target: { value: text } });

describe('DateInput', () => {
  beforeEach(() => {
    handleChange.mockReset();
  });

  describe('first render', () => {
    it('shows the value it is mounted with, without reporting a change', () => {
      render(<Form initial={FILLED} />);
      expect(field()).toHaveValue(FILLED_TEXT);
      expect(handleChange).not.toHaveBeenCalled();
    });

    it.each(['', null, undefined])('is empty when mounted with %o', (value) => {
      render(<DateInput aria-label="Data" value={value} onChange={handleChange} />);
      expect(field()).toHaveValue('');
      expect(field()).toHaveAttribute('placeholder', 'dd/mm/aaaa');
    });
  });

  describe('typing', () => {
    it('masks the digits and reports the ISO date once complete', async () => {
      const user = userEvent.setup();
      render(<Form />);
      await user.type(field(), '15051990');
      expect(field()).toHaveValue(FILLED_TEXT);
      expect(handleChange).toHaveBeenLastCalledWith(FILLED);
    });

    it('keeps the rest of a typed date when one character is deleted', async () => {
      const user = userEvent.setup();
      render(<Form />);
      await user.type(field(), '15051990');
      await user.type(field(), '{Backspace}');
      expect(field()).toHaveValue('15/05/199');
      expect(handleChange).toHaveBeenLastCalledWith('');
    });

    it('keeps the rest of a mounted date when one character is deleted, and accepts the correction', async () => {
      const user = userEvent.setup();
      render(<Form initial={FILLED} />);
      await user.type(field(), '{Backspace}');
      expect(field()).toHaveValue('15/05/199');
      await user.type(field(), '1');
      expect(field()).toHaveValue('15/05/1991');
      expect(handleChange).toHaveBeenLastCalledWith('1991-05-15');
    });

    it('empties the field and reports an empty value when all the text is deleted', async () => {
      const user = userEvent.setup();
      render(<Form initial={FILLED} />);
      await user.clear(field());
      expect(field()).toHaveValue('');
      expect(screen.queryByText('Data inválida')).not.toBeInTheDocument();
    });
  });

  describe('invalid date', () => {
    it('shows "Data inválida" and keeps the text when a filled date becomes invalid', () => {
      render(<Form initial={FILLED} />);
      replaceText('31/02/1990');
      expect(screen.getByText('Data inválida')).toBeInTheDocument();
      expect(field()).toHaveValue('31/02/1990');
      expect(handleChange).toHaveBeenLastCalledWith('');
    });

    it('drops the error once the date is valid again', async () => {
      const user = userEvent.setup();
      render(<Form />);
      await user.type(field(), '31021990');
      expect(screen.getByText('Data inválida')).toBeInTheDocument();
      replaceText('28/02/1990');
      expect(screen.queryByText('Data inválida')).not.toBeInTheDocument();
      expect(handleChange).toHaveBeenLastCalledWith('1990-02-28');
    });
  });

  describe('value changed from outside', () => {
    it('shows a value that arrives after the first render', () => {
      const { rerender } = render(<DateInput aria-label="Data" value="" onChange={handleChange} />);
      rerender(<DateInput aria-label="Data" value={FILLED} onChange={handleChange} />);
      expect(field()).toHaveValue(FILLED_TEXT);
    });

    it('restores the saved date over a half-deleted one, then still follows a reset to empty', async () => {
      const user = userEvent.setup();
      render(<Form initial={FILLED} />);
      await user.type(field(), '{Backspace}');
      await user.click(screen.getByRole('button', { name: 'Restaurar' }));
      expect(field()).toHaveValue(FILLED_TEXT);
      await user.click(screen.getByRole('button', { name: 'Limpar' }));
      expect(field()).toHaveValue('');
    });

    it('clears the error together with the invalid text', async () => {
      const user = userEvent.setup();
      render(<Form />);
      await user.type(field(), '31021990');
      await user.click(screen.getByRole('button', { name: 'Restaurar' }));
      expect(field()).toHaveValue(FILLED_TEXT);
      expect(screen.queryByText('Data inválida')).not.toBeInTheDocument();
    });
  });
});
