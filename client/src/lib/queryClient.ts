import { QueryClient } from "@tanstack/react-query";
import { shouldRetryRequest } from "./apiError";

// Lists add `placeholderData: keepPreviousData` themselves, so a page change
// keeps the old rows on screen while the new ones load.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: shouldRetryRequest,
    },
  },
});
