import { chunk } from './chunk';

describe('chunk', () => {
  it('splits a list into consecutive pieces of at most the given size', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it('returns one piece when the list fits and none for an empty list', () => {
    expect(chunk([1, 2], 5)).toEqual([[1, 2]]);
    expect(chunk([], 5)).toEqual([]);
  });
});
