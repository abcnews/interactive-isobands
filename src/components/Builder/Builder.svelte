<script lang="ts">
  import { BuilderStyleRoot, UpdateChecker } from '@abcnews/components-builder';
  import { BUILDER_ROUTES, routeFromSearch, routeHref, type BuilderRouteId } from './routes.ts';

  // Read once: changing route is a full page load (see routes.ts).
  const route = routeFromSearch(window.location.search);

  /** Each builder is its own chunk, and only the current one loads (the isobands builder registers hash listeners on import). */
  const ROUTE_COMPONENTS: Record<BuilderRouteId, () => Promise<{ default: import('svelte').Component }>> = {
    isobands: () => import('./IsobandsBuilder/IsobandsBuilder.svelte'),
    weather: () => import('./WeatherBuilder/WeatherBuilder.svelte')
  };
  const routeComponent = ROUTE_COMPONENTS[route]();
</script>

<BuilderStyleRoot>
  <!-- Sits in the sidebar's top padding, so it doesn't push either builder's layout around. -->
  <nav class="builder-nav" aria-label="Builders">
    {#each BUILDER_ROUTES as { id, label } (id)}
      <a href={routeHref(id, window.location.href)} aria-current={id === route ? 'page' : undefined}>{label}</a>
    {/each}
  </nav>

  {#await routeComponent then { default: RouteComponent }}
    <RouteComponent />
  {:catch e}
    <p class="builder-error" role="alert">Could not load this builder: {e instanceof Error ? e.message : e}</p>
  {/await}

  <!-- Offers newer releases. Only the version in the path changes, so the route and the settings in the hash carry over. -->
  <UpdateChecker />
</BuilderStyleRoot>

<style>
  .builder-nav {
    position: fixed;
    top: 0.5rem;
    right: 1rem;
    z-index: 1;
    display: flex;
    gap: 1rem;
    font-size: 0.85rem;

    a {
      color: inherit;
      opacity: 0.7;
    }

    a[aria-current='page'] {
      opacity: 1;
      font-weight: 700;
      text-decoration: none;
    }
  }

  .builder-error {
    margin: 4rem auto;
    text-align: center;
  }
</style>
