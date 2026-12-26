import { SignedPointsPipe } from './signed-points.pipe';

describe('SignedPointsPipe', () => {
  const samples: [number | null | undefined, string][] = [
    [null, 'Unavailable'],
    [undefined, 'Unavailable'],
    [NaN, 'Unavailable'],
    [Infinity, 'Unavailable'],
    [-Infinity, 'Unavailable'],
    [0, '0 pts'],
    [-0, '0 pts'],
    [1, '+1 pt'],
    [-1, '−1 pt'],
    [50, '+50 pts'],
    [-50, '−50 pts'],
    [-125, '−125 pts'],
  ];

  for (const [value, expected] of samples) {
    const input = Object.is(value, -0) ? '-0' : String(value);
    it(`formats ${input} as "${expected}"`, () => {
      expect(new SignedPointsPipe().transform(value)).toBe(expected);
    });
  }
});
