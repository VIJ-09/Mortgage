import { useState, useEffect } from "react";

/**
 * Returns a debounced version of `value` that only updates
 * after the user has stopped typing for `delay` milliseconds.
 *
 * Usage:
 *   const debouncedSearch = useDebounce(filters.searchTerm, 400);
 *   useEffect(() => { runSearch(1); }, [debouncedSearch]);
 */
export function useDebounce(value, delay = 400) {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(timer); // Clears timer if value changes before delay
  }, [value, delay]);

  return debouncedValue;
}
