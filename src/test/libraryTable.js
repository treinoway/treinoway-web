import { screen, within } from '@testing-library/react';

// Returns the cell of `row` that sits under the column header whose visible text is `columnLabel`.
export const cellUnder = (row, columnLabel) => {
  const headers = within(screen.getByRole('table')).getAllByRole('columnheader');
  const index = headers.findIndex((header) => header.textContent.trim() === columnLabel);
  if (index < 0) throw new Error(`No column header with the text "${columnLabel}"`);
  return within(row).getAllByRole('cell')[index];
};

// Asserts the column headers of the Biblioteca table, in order, by accessible name.
export const expectColumnHeaders = (names) => {
  const headers = within(screen.getByRole('table')).getAllByRole('columnheader');
  expect(headers).toHaveLength(names.length);
  names.forEach((name, index) => expect(headers[index]).toHaveAccessibleName(name));
};

// Asserts that `row` has exactly one cell per column header of the Biblioteca table.
export const expectCellParity = (row) => {
  const headers = within(screen.getByRole('table')).getAllByRole('columnheader');
  expect(within(row).getAllByRole('cell')).toHaveLength(headers.length);
};
