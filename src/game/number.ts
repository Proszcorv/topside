/**
 * The typed number. A dot or comma before exactly three digits groups
 * thousands ("3 500", "3.500", "3,500" and "3500 gold" read as 3500); before
 * one, two or four or more it marks decimals ("20.4" and "20,4" read as 20.4).
 */
export function parseNumber(s: string): number | null {
  const kept = s.replace(/[^0-9.,]/g, '');
  const last = Math.max(kept.lastIndexOf('.'), kept.lastIndexOf(','));
  const tail = last < 0 ? '' : kept.slice(last + 1);
  const decimal = last >= 0 && tail.length > 0 && tail.length !== 3;
  const whole = (decimal ? kept.slice(0, last) : kept).replace(/[.,]/g, '');
  const digits = decimal ? `${whole || '0'}.${tail}` : whole;
  return /\d/.test(digits) ? Number(digits) : null;
}
