export interface PriceBucket {
  /** Whole pesos, inclusive. */
  from: number;
  to: number;
  count: number;
}

export interface HistogramLayout {
  min: number;
  max: number;
  step: number;
  buckets: number;
}

export const DEFAULT_BUCKETS = 24;

/**
 * Whole-peso buckets covering [min, max] (research R6): at most `maxBuckets` buckets of equal
 * integer width; fewer when the range is narrow.
 */
export function histogramLayout(
  min: number,
  max: number,
  maxBuckets = DEFAULT_BUCKETS,
): HistogramLayout {
  const range = max - min + 1;
  const step = Math.max(1, Math.ceil(range / maxBuckets));
  return { min, max, step, buckets: Math.ceil(range / step) };
}

/** Fills empty buckets and closes the last one at `max`. */
export function toHistogram(
  rows: { bucket: number; count: number }[],
  layout: HistogramLayout | null,
): PriceBucket[] {
  if (!layout) return [];
  const counts = new Map(
    rows.map((row) => [Number(row.bucket), Number(row.count)]),
  );
  return Array.from({ length: layout.buckets }, (_, index) => {
    const from = layout.min + index * layout.step;
    return {
      from,
      to: Math.min(from + layout.step - 1, layout.max),
      count: counts.get(index) ?? 0,
    };
  });
}
