/**
 * Splits a list into consecutive pieces of at most `size` items, keeping the order.
 * @param {Array} items - list to split
 * @param {number} size - largest piece (positive integer)
 * @returns {Array<Array>} the pieces; empty when `items` is empty
 */
export const chunk = (items, size) => {
  const pieces = [];
  for (let start = 0; start < items.length; start += size) {
    pieces.push(items.slice(start, start + size));
  }
  return pieces;
};
