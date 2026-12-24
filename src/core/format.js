// Damage/score formatting. Doubles all the way to Infinity and NaN - that is the joke.
const S = ['', 'K', 'MILLION', 'BILLION', 'TRILLION', 'QUADRILLION', 'QUINTILLION', 'SEXTILLION', 'SEPTILLION', 'OCTILLION', 'NONILLION', 'DECILLION'];
const SS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
export function fmt(n, short = false) {
  if (Number.isNaN(n)) return 'NaN';
  if (!Number.isFinite(n)) return short ? '\u221e' : 'INFINITY';
  if (n < 1000) return String(Math.round(n));
  const e = Math.floor(Math.log10(n)), k = Math.floor(e / 3);
  const T = short ? SS : S;
  if (k < T.length) { const m = n / Math.pow(10, k * 3); return (m < 10 ? m.toFixed(2) : m < 100 ? m.toFixed(1) : m.toFixed(0)) + (k === 1 || short ? '' : ' ') + T[k]; }
  const m = n / Math.pow(10, e);
  return m.toFixed(short ? 1 : 2) + 'e' + e;
}
