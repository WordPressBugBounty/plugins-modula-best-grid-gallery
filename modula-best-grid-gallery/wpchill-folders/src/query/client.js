/**
 * The library's own React Query client, one per page: its entry points
 * (`media-library.js`) wrap what they render in a
 * QueryClientProvider with it. The library does not share the host's client.
 */
import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
	defaultOptions: {
		// One retry, as the host's screens ask per query: a failure shows within seconds.
		queries: { retry: 1 },
	},
});
