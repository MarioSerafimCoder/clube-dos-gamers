// Nearest-rank percentiles; preserve every sample, including outliers.
export function statistics(values) {
  const sorted = values.filter(Number.isFinite).toSorted((a, b) => a - b);
  if (!sorted.length) return { n: 0, min: null, median: null, p75: null, p95: null, max: null };
  const rank = p => sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)];
  return { n: sorted.length, min: sorted[0], median: sorted.length % 2 ? rank(.5) : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2, p75: rank(.75), p95: rank(.95), max: sorted.at(-1) };
}
