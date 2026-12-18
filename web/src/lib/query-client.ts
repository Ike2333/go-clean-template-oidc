import {QueryClient} from '@tanstack/react-query';

/**
 * Shared TanStack Query client.
 *
 * Server data is cached per query key and reused across screens. Management
 * data changes rarely, so a short stale window avoids refetching on every
 * navigation while mutations still invalidate or patch the affected entries.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: 1,
    },
  },
});
