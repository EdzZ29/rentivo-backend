import { histogramLayout, toHistogram } from './facets.js';

describe('histogramLayout', () => {
  it('splits the range into whole-peso buckets', () => {
    expect(histogramLayout(100, 2500, 24)).toEqual({
      min: 100,
      max: 2500,
      step: 101,
      buckets: 24,
    });
  });

  it('uses fewer buckets when the range is narrow', () => {
    expect(histogramLayout(450, 460, 24)).toEqual({
      min: 450,
      max: 460,
      step: 1,
      buckets: 11,
    });
  });

  it('handles a single price', () => {
    expect(histogramLayout(900, 900, 24)).toEqual({
      min: 900,
      max: 900,
      step: 1,
      buckets: 1,
    });
  });
});

describe('toHistogram', () => {
  it('fills empty buckets and closes the last bucket at max', () => {
    const layout = histogramLayout(100, 400, 3); // step 101
    expect(
      toHistogram(
        [
          { bucket: 0, count: 2 },
          { bucket: 2, count: 1 },
        ],
        layout,
      ),
    ).toEqual([
      { from: 100, to: 200, count: 2 },
      { from: 201, to: 301, count: 0 },
      { from: 302, to: 400, count: 1 },
    ]);
  });

  it('returns no buckets when there are no prices', () => {
    expect(toHistogram([], null)).toEqual([]);
  });
});
