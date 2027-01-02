import { useEffect, useState } from "react";

// Returns the value only after it has stayed the same for delayMs.
// The search box shows what the user types at once; the list query uses this slower copy.
// The second item sets the slow copy immediately, for "Clear filters", which must not wait.
export function useDebouncedValue<T>(value: T, delayMs: number): [T, (next: T) => void] {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return [debounced, setDebounced];
}
