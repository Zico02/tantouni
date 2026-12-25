import { useEffect, useSyncExternalStore } from 'react';
import { api } from './api';
import { SITE } from './site';

export interface Prices { person: number; family: number }

/*
 * Trip prices. Omar changes them in the admin ("Tarifs"); the server is the reference.
 * The last known prices are kept on the device so a page never flashes an old amount,
 * and SITE holds the starting ones, for a first visit or when the server can't be reached.
 */
const KEY = 'tantouni-prices';
const valid = (p: unknown): p is Prices => {
  const x = p as Prices | null;
  return !!x && Number.isFinite(x.person) && x.person > 0 && Number.isFinite(x.family) && x.family > 0;
};

let prices: Prices = { person: SITE.pricePerPerson, family: SITE.familyPrice };
try {
  const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  if (valid(saved)) prices = saved;
} catch { /* private mode or damaged value: start from SITE */ }

const listeners = new Set<() => void>();
export function setPrices(p: Prices) {
  if (!valid(p) || (p.person === prices.person && p.family === prices.family)) return;
  prices = { person: p.person, family: p.family };
  try { localStorage.setItem(KEY, JSON.stringify(prices)); } catch { /* private mode */ }
  listeners.forEach((l) => l());
}

let loading: Promise<void> | null = null;
/** Ask the server for the current prices (several calls at once share one request). */
export function refreshPrices() {
  loading ??= api.config()
    .then((c) => setPrices({ person: c.price, family: c.familyPrice }))
    .catch(() => { /* keep the last known prices */ })
    .finally(() => { loading = null; });
  return loading;
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export function usePrices(): Prices {
  useEffect(() => { void refreshPrices(); }, []);
  return useSyncExternalStore(subscribe, () => prices);
}
