import { useEffect, useState } from 'react';

/**
 * False for the first `ms` milliseconds after mounting, then true. Pages that hold their layout until related data
 * arrives (so it does not jump as it loads) use it to stop waiting, so a slow source never leaves a page blank.
 */
export function useGrace(ms = 1500): boolean {
  const [over, setOver] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setOver(true), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return over;
}
