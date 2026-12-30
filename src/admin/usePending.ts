import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { Reservation } from '../lib/types';

/** Upcoming bookings still waiting for Omar's call. */
export const countPending = (list: Reservation[]) => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(new Date());
  return list.filter((r) => r.status === 'pending' && r.date >= today).length;
};

/** The number on the "Réservations" tab: read when the admin opens, and again each time the app comes back to the front. */
export function usePending(authed: boolean, onAuthError: (e: unknown) => void) {
  const [pending, setPending] = useState(0);
  const onList = useCallback((list: Reservation[]) => setPending(countPending(list)), []);
  useEffect(() => {
    if (!authed) return;
    const read = () => { if (!document.hidden) api.reservations().then(onList).catch(onAuthError); };
    read();
    document.addEventListener('visibilitychange', read);
    return () => document.removeEventListener('visibilitychange', read);
  }, [authed, onList, onAuthError]);
  return [pending, onList] as const;
}
