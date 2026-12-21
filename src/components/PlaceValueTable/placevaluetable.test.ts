import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { buildPlaceValueRows, describeExtremes, formatApproximateValue } from './placevaluetable.ts';

describe('formatApproximateValue', () => {
  it('rounds to a whole number and says it is approximate', () => {
    assert.equal(formatApproximateValue({ value: 37.6, unit: '°C' }), 'approximately 38°C');
  });

  it('says when the value is still loading', () => {
    assert.equal(formatApproximateValue({ value: undefined, unit: '°C' }), 'Loading');
  });

  it('says when there is no data', () => {
    assert.equal(formatApproximateValue({ value: Number.NaN, unit: '°C' }), 'No data');
  });

  it('adds a + above zero when signed, and never shows -0', () => {
    assert.equal(formatApproximateValue({ value: 2.6, unit: '°C', signed: true }), 'approximately +3°C');
    assert.equal(formatApproximateValue({ value: -2.6, unit: '°C', signed: true }), 'approximately -3°C');
    assert.equal(formatApproximateValue({ value: -0.2, unit: '°C', signed: true }), 'approximately 0°C');
  });
});

describe('describeExtremes', () => {
  const labels = { unit: '°C', highestLabel: 'Hottest capital', lowestLabel: 'Coolest' };

  it('names the highest and lowest places', () => {
    const values = [
      { name: 'Darwin', value: 33.6 },
      { name: 'Hobart', value: 18.7 },
      { name: 'Sydney', value: 25 }
    ];
    assert.equal(
      describeExtremes({ values, ...labels }),
      'Hottest capital: Darwin, approximately 34°C. Coolest: Hobart, approximately 19°C.'
    );
  });

  it('lists places tied once rounded, skipping places with no data', () => {
    const values = [
      { name: 'Darwin', value: 34.2 },
      { name: 'Perth', value: 33.8 },
      { name: 'Hobart', value: 19 },
      { name: 'Nowhere', value: Number.NaN }
    ];
    assert.equal(
      describeExtremes({ values, ...labels }),
      'Hottest capital: Darwin and Perth, approximately 34°C. Coolest: Hobart, approximately 19°C.'
    );
  });

  it('says once when every place reads the same', () => {
    const values = [
      { name: 'Sydney', value: 25.1 },
      { name: 'Canberra', value: 24.9 }
    ];
    assert.equal(describeExtremes({ values, ...labels }), 'All places approximately 25°C.');
  });

  it('has nothing to say while loading or without data', () => {
    assert.equal(describeExtremes({ values: undefined, ...labels }), undefined);
    assert.equal(describeExtremes({ values: [{ name: 'Darwin', value: Number.NaN }], ...labels }), undefined);
  });
});

describe('buildPlaceValueRows', () => {
  it('builds a row per place and a cell per column, matching values by place name', () => {
    const rows = buildPlaceValueRows({
      placeNames: ['Darwin', 'Hobart'],
      columns: [
        { key: '2026-12-03', label: 'Thursday December 3' },
        { key: '2026-12-04', label: 'Friday December 4' }
      ],
      valuesByColumn: {
        '2026-12-03': [
          { name: 'Hobart', value: 19.2 },
          { name: 'Darwin', value: 33.5 }
        ]
      },
      unit: '°C'
    });

    assert.deepEqual(rows, [
      {
        placeName: 'Darwin',
        cells: [
          { key: '2026-12-03', text: 'approximately 34°C' },
          { key: '2026-12-04', text: 'Loading' }
        ]
      },
      {
        placeName: 'Hobart',
        cells: [
          { key: '2026-12-03', text: 'approximately 19°C' },
          { key: '2026-12-04', text: 'Loading' }
        ]
      }
    ]);
  });
});
