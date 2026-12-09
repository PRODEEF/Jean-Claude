import { useEffect, useState } from "react";

/** L'heure actuelle, relue chaque minute : de quoi faire avancer un trait « maintenant ». */
export function useNow(active = true): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return;
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}
