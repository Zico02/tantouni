import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '../lib/api';
import { SITE } from '../lib/site';
import { refreshPrices, setPrices, usePrices } from '../lib/usePrices';
import { dh } from './Admin';

const MAX = 1_000_000;
const parse = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v) : NaN);
const ok = (n: number) => Number.isInteger(n) && n >= 1 && n <= MAX;
const SEATS = SITE.boats * SITE.seatsPerBoat;

/** Trip prices: used by the whole site and by every new booking. */
export default function PricesTab({ onAuthError }: { onAuthError: (e: unknown) => void }) {
  const current = usePrices();
  const [person, setPerson] = useState(String(current.person));
  const [family, setFamily] = useState(String(current.family));
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // start from the prices saved on the server, not the ones remembered on this device
  useEffect(() => { refreshPrices().then(() => setReady(true)); }, []);
  useEffect(() => { setPerson(String(current.person)); setFamily(String(current.family)); }, [current]);

  const p = parse(person), f = parse(family);
  const changed = p !== current.person || f !== current.family;

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!ok(p) || !ok(f)) return;
    if (!confirm(`Nouveaux tarifs :\n\n• Par personne : ${dh(p)}\n• Family vs Family : ${dh(f)}\n\nLe site les affichera tout de suite. Enregistrer ?`)) return;
    setBusy(true);
    setMsg(null);
    try {
      setPrices(await api.savePrices({ person: p, family: f }));
      setMsg({ ok: true, text: 'Tarifs enregistrés. Le site est à jour.' });
    } catch (err) {
      onAuthError(err);
      setMsg({ ok: false, text: err instanceof ApiError && err.message === 'bad_price' ? 'Prix invalide : entrez un nombre entier en DH.' : "Impossible d'enregistrer les tarifs." });
    }
    setBusy(false);
  };

  return (
    <div className="adm-page">
      <header className="adm-page__head">
        <div>
          <h1 className="display">Tarifs</h1>
          <p>Le prix de la sortie, affiché partout sur le site et utilisé pour chaque nouvelle réservation.</p>
        </div>
      </header>

      <form className="adm-card adm-prices" onSubmit={save}>
        <div className="adm-prices__row">
          <div className="field">
            <label htmlFor="price-person">Prix par personne</label>
            <div className="adm-price"><input id="price-person" inputMode="numeric" autoComplete="off" disabled={!ready} value={person} onChange={(e) => { setPerson(e.target.value); setMsg(null); }} /><span>DH</span></div>
            <small>Sortie standard, par pêcheur.</small>
          </div>
          <div className="field">
            <label htmlFor="price-family">Family vs Family</label>
            <div className="adm-price"><input id="price-family" inputMode="numeric" autoComplete="off" disabled={!ready} value={family} onChange={(e) => { setFamily(e.target.value); setMsg(null); }} /><span>DH</span></div>
            <small>Prix fixe pour les {SITE.boats} bateaux privatisés.</small>
          </div>
        </div>

        {ok(p) && ok(f) ? (
          <p className="adm-prices__sum">
            Exemple : 2 pêcheurs = <b>{dh(p * 2)}</b> · bateaux complets ({SEATS} pêcheurs) = <b>{dh(p * SEATS)}</b> · Family vs Family = <b>{dh(f)}</b>
          </p>
        ) : <p className="adm-err">Entrez un nombre entier en DH, sans virgule ni espace.</p>}
        <p className="adm-muted">Les réservations déjà enregistrées gardent leur ancien prix.</p>

        {msg && <p className={msg.ok ? 'adm-note adm-prices__msg' : 'adm-err'} role="status">{msg.text}</p>}
        <div className="adm-prices__foot">
          {changed && <button type="button" className="btn ghost" onClick={() => { setPerson(String(current.person)); setFamily(String(current.family)); setMsg(null); }}>Annuler</button>}
          <button className="btn" disabled={!ready || busy || !changed || !ok(p) || !ok(f)}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
        </div>
      </form>
    </div>
  );
}
