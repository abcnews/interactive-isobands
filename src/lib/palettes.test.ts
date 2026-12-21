import { ColourMode } from '@abcnews/palette';
import { describe, expect, it } from 'vitest';
import { ANOMALY_THRESHOLDS, anomalyColourAt, anomalyColours } from './palettes.ts';

describe('anomaly palette', () => {
  it('has 8 cools and 8 warms, one per 1°C bucket, with no neutral band', () => {
    const colours = anomalyColours(ColourMode.Light);
    expect(colours).toHaveLength(16);
    expect(colours).not.toContain('#F2F2F2');
    expect(colours[7]).toBe('#CEDCDF'); // -1 to 0
    expect(colours[8]).toBe('#EDD4C7'); // 0 to 1
  });

  it('puts the bucket edges on whole degrees from -7 to +7, one fewer than colours', () => {
    expect(ANOMALY_THRESHOLDS).toEqual([-7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('blends with the grey at 0 and each bucket colour at its middle, holding the ends', () => {
    const colourAt = anomalyColourAt(ColourMode.Light);
    expect(colourAt(0)).toBe('#f2f2f2');
    expect(colourAt(0.5)).toBe('#edd4c7');
    expect(colourAt(-0.5)).toBe('#cedcdf');
    expect(colourAt(-6.5)).toBe('#3b3f9f');
    expect(colourAt(-7)).toBe('#281d8c');
    expect(colourAt(-20)).toBe('#281d8c');
    expect(colourAt(20)).toBe('#67062b');
    expect(anomalyColourAt(ColourMode.Dark)(0)).toBe('#1c1c1c');
  });
});
