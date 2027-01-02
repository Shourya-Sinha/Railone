import { repriceCachedFare } from '../offlineFare';
import type { FareQuote } from '../types';

const quote: FareQuote = {
  fareTableVersion: 'demo-v1',
  disclaimer: 'Demo fare only',
  classCode: 'II',
  perAdultPaise: 1_000,
  perChildPaise: 500,
  adults: 1,
  children: 0,
  lines: [{ label: 'Adult', quantity: 1, unitPaise: 1_000, amountPaise: 1_000 }],
  totalPaise: 1_000,
};

describe('cached fare estimates', () => {
  it('recalculates a route estimate for the current adult and child counts', () => {
    const repriced = repriceCachedFare(quote, 2, 1);
    expect(repriced.totalPaise).toBe(2_500);
    expect(repriced.lines.map((line) => line.amountPaise)).toEqual([2_000, 500]);
    expect(repriced.adults).toBe(2);
    expect(repriced.children).toBe(1);
  });

  it('recalculates platform visitors from the saved per-person rate', () => {
    const platform = repriceCachedFare({ ...quote, classCode: 'PF', perAdultPaise: 500, perChildPaise: 500 }, 3, 0);
    expect(platform.totalPaise).toBe(1_500);
    expect(platform.lines).toEqual([{ label: 'Platform visitor', quantity: 3, unitPaise: 500, amountPaise: 1_500 }]);
  });
});
