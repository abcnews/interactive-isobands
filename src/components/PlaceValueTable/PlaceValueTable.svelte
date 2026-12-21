<script lang="ts">
  import type { PointValue } from '../../lib/rastergrid.ts';
  import AccessibleHide from '../AccessibleHide/AccessibleHide.svelte';
  import { buildPlaceValueRows, type PlaceValueColumn } from './placevaluetable.ts';

  interface Props {
    /** Table caption, read first by screen readers, e.g. "Approximate forecast maximum temperatures in capital cities". */
    caption: string;
    /** Row headers, in display order. */
    placeNames: string[];
    /** Column headers, e.g. one per forecast day. */
    columns: PlaceValueColumn[];
    /** Sampled values per column key. A missing key reads as "Loading". */
    valuesByColumn: Record<string, PointValue[] | undefined>;
    /** Appended to each value, e.g. "°C". */
    unit?: string;
    /** Adds a + to values above zero, for differences such as anomalies. */
    signed?: boolean;
  }

  let { caption, placeNames, columns, valuesByColumn, unit, signed = false }: Props = $props();

  const rows = $derived(buildPlaceValueRows({ placeNames, columns, valuesByColumn, unit, signed }));
</script>

<!--
  Visually hidden: a text version of the maps for screen readers. The maps stay in the reading order
  (each has its own alt text), and this table gives the numbers they show at places readers know.
-->
<AccessibleHide>
  <table>
    <caption>{caption}</caption>
    <thead>
      <tr>
        <th scope="col">Place</th>
        {#each columns as { key, label } (key)}
          <th scope="col">{label}</th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each rows as { placeName, cells } (placeName)}
        <tr>
          <th scope="row">{placeName}</th>
          {#each cells as { key, text } (key)}
            <td>{text}</td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
</AccessibleHide>
