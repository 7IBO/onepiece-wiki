/**
 * TanStack Start entrypoint hook — one fresh Router per server
 * request / per client boot, same recipe as the dashboard (ADR-018).
 */
import { createRouter } from '@tanstack/react-router';
import { installClientErrorListeners, reportClientError } from './lib/client-errors';
import { routeTree } from './routeTree.gen';

export function getRouter() {
  installClientErrorListeners();
  return createRouter({
    routeTree,
    scrollRestoration: true,
    // A render error the router's boundary catches goes to the console
    // (/docs/MONITORING.md); the server's own errors go by `src/start.ts`.
    defaultOnCatch: (error) => reportClientError(error),
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
