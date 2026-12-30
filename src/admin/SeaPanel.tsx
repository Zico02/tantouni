import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import type { BlockedDay, SeaDay } from '../lib/types';
import { frDate } from './Admin';

// Where the sea forecast is read. Plage David is the default every time the page opens.
export type Place = { spot: string; label: string } | { lat: number; lon: number; label: string };
export const PLACES: { spot: string; label: string }[] = [
  { spot: 'david', label: 'Plage David' },
  { spot: 'rabat', label: 'Plage Rabat' },
  { spot: 'tanger', label: 'Plage Tanger' },
];
const samePlace = (a: Place, b: Place) => ('spot' in a && 'spot' in b ? a.spot === b.spot : a.label === b.label);

// Rough guide for a day trip on a small boat. Omar decides; this only flags the risky days.
export type SeaLevel = 'good' | 'fair' | 'bad';
export function seaVerdict(d: SeaDay): { level: SeaLevel; label: string } {
  const gust = d.gust ?? 0;
  const storm = d.code !== null && d.code >= 95;
  if (storm || d.wave > 2.5 || gust > 45) return { level: 'bad', label: 'Déconseillé' };
  if (d.wave > 1.6 || gust > 32) return { level: 'fair', label: 'Mer agitée' };
  return { level: 'good', label: 'Bonne mer' };
}

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
const compass = (deg: number | null) => (deg === null ? '' : COMPASS[Math.round(deg / 45) % 8]);

// WMO weather codes -> short French label
function sky(code: number | null) {
  if (code === null) return '';
  if (code === 0) return 'Ensoleillé';
  if (code <= 2) return 'Peu nuageux';
  if (code === 3) return 'Couvert';
  if (code <= 48) return 'Brouillard';
  if (code <= 67) return 'Pluie';
  if (code <= 77) return 'Neige';
  if (code <= 82) return 'Averses';
  return 'Orage';
}

/** Small weather drawing for a WMO code. */
function SkyIcon({ code }: { code: number | null }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const cloud = <path {...p} d="M7 18h10a4 4 0 0 0 .6-7.96A5.5 5.5 0 0 0 7.1 9.1 4.5 4.5 0 0 0 7 18z" />;
  const sun = (<><circle {...p} cx="12" cy="12" r="4" /><path {...p} d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" /></>);
  let body = cloud;
  if (code === null) body = cloud;
  else if (code === 0) body = sun;
  else if (code <= 2) body = (<><circle {...p} cx="8" cy="8" r="3" /><path {...p} d="M8 2.5v1M2.5 8h1M4.1 4.1l.7.7M11.9 4.1l-.7.7" /><path {...p} d="M9 19h8.5a3.5 3.5 0 0 0 .4-6.98A5 5 0 0 0 8.6 11 4 4 0 0 0 9 19z" /></>);
  else if (code === 3) body = cloud;
  else if (code <= 48) body = (<path {...p} d="M4 9h16M3 13h14M6 17h14" />);
  else if (code <= 82) body = (<><path {...p} d="M7 15h10a4 4 0 0 0 .6-7.96A5.5 5.5 0 0 0 7.1 6.1 4.5 4.5 0 0 0 7 15z" /><path {...p} d="M8 18l-1 2.5M12 18l-1 2.5M16 18l-1 2.5" /></>);
  else body = (<><path {...p} d="M7 14h10a4 4 0 0 0 .6-7.96A5.5 5.5 0 0 0 7.1 5.1 4.5 4.5 0 0 0 7 14z" /><path {...p} d="M12.5 15l-2.5 4h3l-1.5 3" /></>);
  return <svg className="sea-sky" viewBox="0 0 24 24" width="26" height="26" aria-hidden>{body}</svg>;
}

/** Arrow showing where the waves/wind go (the API gives where they come from). */
export const Dir = ({ deg }: { deg: number | null }) =>
  deg === null ? null : (
    <svg className="sea-dir" viewBox="0 0 24 24" width="14" height="14" style={{ transform: `rotate(${deg + 180}deg)` }} aria-hidden>
      <path d="M12 3v18M12 3l-5 6M12 3l5 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
const Waves = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden><path d="M2 9c2-2 4-2 6 0s4 2 6 0 4-2 6 0M2 15c2-2 4-2 6 0s4 2 6 0 4-2 6 0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
);
const Drop = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden><path d="M12 3s6 6.3 6 11a6 6 0 0 1-12 0c0-4.700 6-11 6-11z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /></svg>
);

export function SeaLine({ d }: { d: SeaDay }) {
  const v = seaVerdict(d);
  return (
    <div className={`sea-line is-${v.level}`}>
      <span className={`sea-pill is-${v.level}`}>{v.label}</span>
      <span>Vagues <b>{d.wave.toFixed(1)} m</b> · {Math.round(d.period)} s <Dir deg={d.waveDir} />{compass(d.waveDir)}</span>
      {d.wind !== null && <span>Vent <b>{Math.round(d.wind)} km/h</b>{d.gust !== null && <> (rafales {Math.round(d.gust)})</>} {compass(d.windDir)}</span>}
      {d.water != null && <span>Eau <b>{Math.round(d.water)}°</b></span>}
    </div>
  );
}

/** Search box: the two usual beaches as shortcuts, or any place by name. */
function PlaceSearch({ place, onPlace }: { place: Place; onPlace: (p: Place) => void }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<{ name: string; region: string; lat: number; lon: number }[]>([]);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  // search as you type, a moment after the last key
  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) { setFound([]); setBusy(false); return; }
    setBusy(true);
    let live = true;
    const t = setTimeout(() => {
      api.seaSearch(text).then((r) => live && setFound(r)).catch(() => live && setFound([])).finally(() => live && setBusy(false));
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [q]);

  const pick = (p: Place) => { onPlace(p); setQ(''); setOpen(false); };
  const usual = PLACES.filter((p) => !q.trim() || p.label.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="sea-search" ref={box}>
      <div className="sea-search__field">
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M20 20l-3.5-3.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          placeholder="Chercher un lieu (plage, port, ville)…"
          aria-label="Chercher un lieu pour les conditions en mer"
        />
      </div>
      {open && (
        <ul className="sea-search__menu">
          {usual.length > 0 && <li className="sea-search__label">Suggestions</li>}
          {usual.map((p) => (
            <li key={p.spot}><button type="button" className={samePlace(p, place) ? 'is-on' : ''} onClick={() => pick(p)}><b>{p.label}</b><small>{p.spot === 'david' ? 'Mohammedia · par défaut' : 'Rabat'}</small></button></li>
          ))}
          {q.trim().length >= 2 && <li className="sea-search__label">{busy ? 'Recherche…' : found.length ? 'Résultats' : 'Aucun lieu trouvé'}</li>}
          {found.map((p) => (
            <li key={`${p.lat},${p.lon}`}><button type="button" onClick={() => pick({ lat: p.lat, lon: p.lon, label: p.name })}><b>{p.name}</b><small>{p.region}</small></button></li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function SeaPanel({ days, place, onPlace, selected, onSelect, updated, error, stale, blocked }: {
  days: SeaDay[] | null; place: Place; onPlace: (p: Place) => void; selected: string | null; onSelect: (d: string) => void;
  updated: number | null; error: false | 'no_sea' | 'down'; stale: boolean; blocked: Map<string, BlockedDay>;
}) {
  const today = days?.[0]?.date;
  return (
    <div className="adm-card sea">
      <div className="sea__head">
        <div>
          <h3 className="sea__title">Conditions en mer</h3>
          <p className="sea__sub">
            <b>{place.label}</b>
            {days ? ` · ${days.length} jours` : ''}
            {updated ? ` · mis à jour à ${new Date(updated).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : ''}
            {stale ? ' (ancienne)' : ''} · source Open-Meteo
          </p>
        </div>
        <div className="sea__tools">
          <div className="sea__spots">
            {PLACES.map((p) => (
              <button key={p.spot} className={samePlace(p, place) ? 'is-on' : ''} onClick={() => onPlace(p)}>{p.label}</button>
            ))}
          </div>
          <PlaceSearch place={place} onPlace={onPlace} />
        </div>
      </div>
      {error === 'no_sea' && <p className="adm-muted">Pas de prévisions de mer pour ce lieu : il est trop loin de la côte. Essayez une plage ou un port.</p>}
      {error === 'down' && <p className="adm-muted">Prévisions indisponibles pour le moment.</p>}
      {!days && !error && <p className="adm-muted">Chargement…</p>}
      {days && (
        <ul className="sea__strip">
          {days.map((d) => {
            const v = seaVerdict(d);
            const b = blocked.get(d.date);
            const state = b ? (b.type === 'weather' ? 'Fermé · météo' : 'Fermé') : v.label;
            const tip = `${frDate(d.date, { weekday: 'long', day: 'numeric', month: 'long' })} - ${state}${sky(d.code) ? ` - ${sky(d.code)}${d.rain ? ` · ${d.rain} mm` : ''}` : ''}`;
            return (
              <li key={d.date}>
                <button className={`sea__tile is-${v.level}${selected === d.date ? ' is-sel' : ''}${b ? ' is-closed' : ''}`} onClick={() => onSelect(d.date)} title={tip} aria-label={tip}>
                  <span className="sea__top">
                    <b>{d.date === today ? "Aujourd'hui" : frDate(d.date, { weekday: 'short' })}</b>
                    <span>{frDate(d.date, { day: 'numeric', month: 'short' })}</span>
                  </span>
                  <span className="sea__sky"><SkyIcon code={d.code} /><b>{d.temp !== null ? `${Math.round(d.temp)}°` : '-'}</b></span>
                  <span className="sea__row"><Waves /><b>{d.wave.toFixed(1).replace('.', ',')} m</b><em>{Math.round(d.period)} s</em></span>
                  <span className="sea__row"><Dir deg={d.windDir} /><b>{d.wind !== null ? Math.round(d.wind) : '-'} km/h</b><em>{compass(d.windDir)}</em></span>
                  <span className="sea__gust">Rafales {d.gust !== null ? Math.round(d.gust) : '-'} km/h</span>
                  <span className="sea__row"><Drop /><b>{d.water != null ? `${Math.round(d.water)}°` : '-'}</b><em>eau</em></span>
                  <span className={`sea-pill ${b ? 'is-closed' : `is-${v.level}`}`}>{state}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="sea__legend">
        <span className="is-good">Bonne mer</span><span className="is-fair">Agitée</span><span className="is-bad">Déconseillé</span>
        <em>Vagues max · période · vent max · rafales · température de l'eau</em>
      </p>
    </div>
  );
}
