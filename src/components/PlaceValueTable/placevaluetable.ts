import type { PointValue } from '../../lib/rastergrid.ts';

/**
 * Text for one cell of the screen reader table.
 * - `undefined` values are still loading.
 * - NaN means the grid has no data at that place.
 * - Values are rounded to whole numbers and called "approximately": the grid is coarse (a cell is
 *   kilometres wide) and the value is interpolated between cells, so it's not a station reading.
 * - `signed` adds a + to values above zero, for differences such as anomalies ("approximately +3°C").
 */
export const formatApproximateValue = ({ value, unit = '', signed = false }: { value: number | undefined; unit?: string; signed?: boolean }) => {
  if (value === undefined) return 'Loading';
  if (Number.isNaN(value)) return 'No data';
  const rounded = Math.round(value) || 0; // || 0 turns -0 into 0
  return `approximately ${signed && rounded > 0 ? '+' : ''}${rounded}${unit}`;
};

/** Places that share an extreme value, e.g. two cities tied for hottest. */
export type Extreme = { names: string[]; value: number };

/**
 * The highest and lowest values and which places have them. Compares whole numbers, as they're
 * shown, so places that read the same are tied rather than one winning by a fraction of a degree.
 * Undefined while loading or when no place has data.
 */
export const findExtremes = (values: readonly PointValue[] | undefined): { highest: Extreme; lowest: Extreme } | undefined => {
  const rounded = (values ?? [])
    .filter(({ value }) => !Number.isNaN(value))
    .map(({ name, value }) => ({ name, value: Math.round(value) }));
  if (!rounded.length) return;

  const extremeAt = (value: number): Extreme => ({
    names: rounded.filter(place => place.value === value).map(({ name }) => name),
    value
  });
  const allValues = rounded.map(({ value }) => value);
  return { highest: extremeAt(Math.max(...allValues)), lowest: extremeAt(Math.min(...allValues)) };
};

const listFormat = new Intl.ListFormat('en-AU', { type: 'conjunction' });

/**
 * A short sentence on the highest and lowest places, for a map's alt text, e.g.
 * "Hottest: Darwin, approximately 34°C. Coolest: Hobart, approximately 19°C."
 * Kept light because the full table follows the maps. Undefined when there's nothing to say yet.
 */
export const describeExtremes = ({
  values,
  unit = '',
  signed = false,
  highestLabel = 'Highest',
  lowestLabel = 'Lowest'
}: {
  values: readonly PointValue[] | undefined;
  unit?: string;
  /** Adds a + to values above zero (see `formatApproximateValue`). */
  signed?: boolean;
  highestLabel?: string;
  lowestLabel?: string;
}) => {
  const extremes = findExtremes(values);
  if (!extremes) return;

  const { highest, lowest } = extremes;
  const describe = (label: string, { names, value }: Extreme) =>
    `${label}: ${listFormat.format(names)}, ${formatApproximateValue({ value, unit, signed })}.`;

  // Every place reads the same, so a highest and lowest would just repeat each other.
  if (highest.value === lowest.value) return `All places ${formatApproximateValue({ value: highest.value, unit, signed })}.`;
  return `${describe(highestLabel, highest)} ${describe(lowestLabel, lowest)}`;
};

/** One table column: the key matches a key of `valuesByColumn`, the label is its header text. */
export type PlaceValueColumn = { key: string; label: string };

/** A row per place, in the order given, with one cell of text per column. */
export const buildPlaceValueRows = ({
  placeNames,
  columns,
  valuesByColumn,
  unit,
  signed
}: {
  placeNames: readonly string[];
  columns: readonly PlaceValueColumn[];
  valuesByColumn: Readonly<Record<string, readonly PointValue[] | undefined>>;
  unit?: string;
  signed?: boolean;
}) =>
  placeNames.map(placeName => ({
    placeName,
    cells: columns.map(({ key }) => ({
      key,
      text: formatApproximateValue({ value: valuesByColumn[key]?.find(({ name }) => name === placeName)?.value, unit, signed })
    }))
  }));
