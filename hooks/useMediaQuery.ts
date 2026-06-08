import { useState, useEffect } from 'react';

export function useMediaQuery(query: string, defaultMatch = false): boolean {
  const [matches, setMatches] = useState(defaultMatch);

  useEffect(() => {
    const mq = window.matchMedia(query);
    setMatches(mq.matches);

    const onChange = (e: MediaQueryListEvent) => setMatches(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}
