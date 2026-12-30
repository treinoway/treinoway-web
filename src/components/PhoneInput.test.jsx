import { useState } from 'react';
import userEvent from '@testing-library/user-event';
import { render, screen } from '../test/test-utils';
import PhoneInput from './PhoneInput';

const COMPLETE = '(11) 98765-4321';

// Holds the value the way a form does, reporting each change to onChange.
const StatefulPhoneInput = ({ initialValue = '', onChange, ...props }) => {
  const [value, setValue] = useState(initialValue);
  const handleChange = (masked) => {
    setValue(masked);
    onChange?.(masked);
  };
  return <PhoneInput aria-label="Telefone" value={value} onChange={handleChange} {...props} />;
};

// Renders the stateful wrapper and returns its input.
const renderInput = (props) => {
  render(<StatefulPhoneInput {...props} />);
  return screen.getByRole('textbox', { name: 'Telefone' });
};

describe('PhoneInput', () => {
  it('masks the digits while typing and reports the masked string', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const input = renderInput({ onChange });

    await user.type(input, '11999998888');

    expect(input).toHaveValue('(11) 99999-8888');
    expect(onChange).toHaveBeenNthCalledWith(3, '(11) 9');
    expect(onChange).toHaveBeenLastCalledWith('(11) 99999-8888');
  });

  it('ignores a 12th digit', async () => {
    const user = userEvent.setup();
    const input = renderInput();

    await user.type(input, '119876543210');

    expect(input).toHaveValue(COMPLETE);
  });

  it('leaves a number typed with "+" untouched', async () => {
    const user = userEvent.setup();
    const input = renderInput();

    await user.type(input, '+351 912 345 678');

    expect(input).toHaveValue('+351 912 345 678');
  });

  it.each([
    ['pasted', (user) => user.paste('5511999998888')],
    ['typed digit by digit', (user) => user.keyboard('5511999998888')],
  ])('drops the country code 55 of a full number %s', async (_how, enter) => {
    const user = userEvent.setup();
    const input = renderInput();

    await user.click(input);
    await enter(user);

    expect(input).toHaveValue('(11) 99999-8888');
  });

  it('empties with one backspace per digit', async () => {
    const user = userEvent.setup();
    const input = renderInput({ initialValue: COMPLETE });

    await user.click(input);
    await user.keyboard('{Backspace>10/}');
    expect(input).toHaveValue('(1');

    await user.keyboard('{Backspace}');
    expect(input).toHaveValue('');
  });

  it('keeps the caret in place when a middle digit is deleted', async () => {
    const user = userEvent.setup();
    const input = renderInput({ initialValue: COMPLETE });
    const afterSeven = COMPLETE.indexOf('7') + 1;

    await user.type(input, '{Backspace}', { initialSelectionStart: afterSeven, initialSelectionEnd: afterSeven });

    expect(input).toHaveValue('(11) 9865-4321');
    expect(input.selectionStart).toBe('(11) 98'.length);
    expect(input.selectionEnd).toBe('(11) 98'.length);
  });

  it('passes the other props to a tel input', () => {
    const input = renderInput({
      id: 'phone',
      className: 'input',
      placeholder: '(11) 99999-9999',
      'aria-invalid': 'true',
      'aria-describedby': 'phone-error',
      disabled: true,
    });

    expect(input).toHaveAttribute('type', 'tel');
    expect(input).toHaveAttribute('inputmode', 'tel');
    expect(input).toHaveAttribute('id', 'phone');
    expect(input).toHaveClass('input');
    expect(input).toHaveAttribute('placeholder', '(11) 99999-9999');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', 'phone-error');
    expect(input).toBeDisabled();
  });
});
