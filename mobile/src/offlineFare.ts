import type { FareQuote } from './types';

/** Rebuild passenger totals from a cached server quote's unit rates. */
export function repriceCachedFare(quote: FareQuote, adults: number, children: number): FareQuote {
  const lines: FareQuote['lines'] = [];
  if (adults > 0) lines.push({
    label: quote.classCode === 'PF' ? 'Platform visitor' : 'Adult',
    quantity: adults,
    unitPaise: quote.perAdultPaise,
    amountPaise: quote.perAdultPaise * adults,
  });
  if (children > 0) lines.push({
    label: 'Child',
    quantity: children,
    unitPaise: quote.perChildPaise,
    amountPaise: quote.perChildPaise * children,
  });
  return {
    ...quote,
    adults,
    children,
    lines,
    totalPaise: lines.reduce((total, line) => total + line.amountPaise, 0),
  };
}
