import { createRouter as createTanStackRouter, lazyRouteComponent } from '@tanstack/react-router';
import { routeTree } from './routeTree.gen';

export function getRouter() {
  return createTanStackRouter({
    routeTree,
    defaultPreload: 'intent',
    scrollRestoration: true,
    // most visits never render it
    defaultNotFoundComponent: lazyRouteComponent(
      () => import('@/components/not-found'),
      'NotFound',
    ),
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
