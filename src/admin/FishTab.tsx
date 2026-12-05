import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, Reorder, motion, useDragControls, type DragControls } from 'motion/react';
import { api } from '../lib/api';
import { fishVisual } from '../lib/fishArt';
import type { Fish } from '../lib/types';
import CaughtStamp from '../components/CaughtStamp';
import FishForm from './FishForm';

function DragRow({ fish, onDrop, children }: { fish: Fish; onDrop: () => void; children: (controls: DragControls) => ReactNode }) {
  const controls = useDragControls();
  return (
    <Reorder.Item value={fish} dragListener={false} dragControls={controls} onDragEnd={onDrop} className="adm-dragitem" whileDrag={{ scale: 1.02, zIndex: 5, boxShadow: '0 18px 40px rgba(0,0,0,.45)' }}>
      {children(controls)}
    </Reorder.Item>
  );
}

export default function FishTab({ onAuthError }: { onAuthError: (e: unknown) => void }) {
  const [list, setList] = useState<Fish[] | null>(null);
  const [editing, setEditing] = useState<Fish | 'new' | null>(null);
  const [q, setQ] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const load = () => api.adminFish().then(setList).catch(onAuthError);
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => {
    const nq = q.trim().toLowerCase();
    return (list ?? []).filter((f) => !nq || f.names.fr.toLowerCase().includes(nq) || f.scientific.toLowerCase().includes(nq));
  }, [list, q]);
  const active = (list ?? []).filter((f) => !f.archived);
  const archived = shown.filter((f) => f.archived);
  const caught = active.filter((f) => f.caught).length;

  const toggle = async (f: Fish) => {
    const next = { ...f, caught: !f.caught };
    setList((l) => l!.map((x) => (x.id === f.id ? next : x)));
    try { await api.updateFish(f.id, { caught: next.caught }); } catch (e) { onAuthError(e); load(); }
  };
  // Archive: hidden from the public site, kept here and can be restored at any time.
  const archive = async (f: Fish, value: boolean) => {
    if (value && !confirm(`Archiver « ${f.names.fr} » ? Il disparaît du site mais reste ici, et vous pourrez le restaurer.`)) return;
    setList((l) => l!.map((x) => (x.id === f.id ? { ...x, archived: value } : x)));
    try { await api.updateFish(f.id, { archived: value }); } catch (e) { onAuthError(e); load(); }
  };
  const remove = async (f: Fish) => {
    if (!confirm(`Supprimer « ${f.names.fr} » du tableau de chasse ?`)) return;
    try { await api.deleteFish(f.id); setList((l) => l!.filter((x) => x.id !== f.id)); } catch (e) { onAuthError(e); }
  };
  const move = async (f: Fish, dir: -1 | 1) => {
    if (!list) return;
    const i = list.findIndex((x) => x.id === f.id);
    let j = i + dir;
    while (j >= 0 && j < list.length && Boolean(list[j].archived) !== Boolean(f.archived)) j += dir;
    if (j < 0 || j >= list.length) return;
    const a = list[i], b = list[j];
    const reordered = [...list];
    reordered[i] = { ...b, order: a.order };
    reordered[j] = { ...a, order: b.order };
    setList(reordered);
    try {
      await Promise.all([api.updateFish(a.id, { order: b.order }), api.updateFish(b.id, { order: a.order })]);
    } catch (e) { onAuthError(e); load(); }
  };
  // drag and drop: the list follows the mouse live, and the new order is saved when the fish is dropped
  const listRef = useRef<Fish[] | null>(null);
  listRef.current = list;
  const reorderActive = (next: Fish[]) => setList((l) => [...next, ...(l ?? []).filter((x) => x.archived)]);
  const saveOrder = async () => {
    const l = listRef.current;
    if (!l) return;
    try { await api.reorderFish(l.map((x) => x.id)); } catch (e) { onAuthError(e); load(); }
  };

  const saved = (f: Fish) => {
    setList((l) => (l!.some((x) => x.id === f.id) ? l!.map((x) => (x.id === f.id ? f : x)) : [...l!, f]));
    setEditing(null);
  };

  const rowBody = (f: Fish, controls?: DragControls) => {
    const v = fishVisual(f);
    return (
      <div className={`adm-fishrow ${controls ? 'has-handle' : ''} ${f.caught ? 'is-caught' : ''} ${f.archived ? 'is-archived' : ''}`}>
        {controls && (
          <button type="button" className="adm-handle" title="Glisser pour déplacer" aria-label="Glisser pour déplacer" onPointerDown={(e) => { e.preventDefault(); controls.start(e); }}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M18 11V6a2 2 0 0 0-4 0v0M14 10V4a2 2 0 0 0-4 0v2M10 10.5V6a2 2 0 0 0-4 0v8" /><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" /></svg>
          </button>
        )}
        <div className="adm-fishrow__img">
          <img src={v.src} alt="" />
          {f.caught && <CaughtStamp />}
        </div>
        <div className="adm-fishrow__name">
          <b>{f.names.fr}</b>
          <small>{f.scientific} · {{ legend: 'Légende', prized: 'Trophée', common: 'Classique' }[f.rarity]}{f.youtube ? ' · ▶ vidéo' : ''}{f.image ? ' · 📷 photo' : ''}</small>
        </div>
        <label className="adm-switch" title="Capturé ?">
          <input type="checkbox" checked={f.caught} onChange={() => toggle(f)} />
          <span className="adm-switch__track"><span /></span>
          <em>{f.caught ? 'Capturé' : 'À capturer'}</em>
        </label>
        <div className="adm-fishrow__actions">
          <button className="adm-icon-btn" title="Monter" onClick={() => move(f, -1)} disabled={!!q}>↑</button>
          <button className="adm-icon-btn" title="Descendre" onClick={() => move(f, 1)} disabled={!!q}>↓</button>
          <button className="btn ghost sm" onClick={() => setEditing(f)}>Modifier</button>
          {f.archived
            ? <button className="btn ghost sm" onClick={() => archive(f, false)}>Restaurer</button>
            : <button className="adm-icon-btn" title="Archiver (cacher du site)" onClick={() => archive(f, true)}>📦</button>}
          <button className="adm-icon-btn" title="Supprimer" onClick={() => remove(f)}>🗑</button>
        </div>
      </div>
    );
  };
  const renderRow = (f: Fish) => (
    <motion.div layout key={f.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, x: -30 }}>{rowBody(f)}</motion.div>
  );

  return (
    <div className="adm-page">
      <header className="adm-page__head">
        <div>
          <h1 className="display">Tableau de chasse</h1>
          <p><b style={{ color: 'var(--sun)' }}>{caught}</b> / {active.length} espèces capturées · cochez une espèce dès que vous la sortez de l'eau !<br />Pour changer l'ordre, attrapez un poisson par la main ✋ et glissez-le à sa nouvelle place.</p>
        </div>
        <button className="btn" onClick={() => setEditing('new')}>+ Ajouter un poisson</button>
      </header>

      <div className="adm-filters">
        <input className="adm-input" placeholder="Rechercher…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {!list && <p className="adm-muted">Chargement…</p>}
      {q.trim() ? (
        <div className="adm-fish">
          <AnimatePresence>
            {shown.filter((f) => !f.archived).map(renderRow)}
          </AnimatePresence>
        </div>
      ) : (
        <Reorder.Group as="div" axis="y" values={active} onReorder={reorderActive} className="adm-fish">
          {active.map((f) => (
            <DragRow key={f.id} fish={f} onDrop={saveOrder}>{(c) => rowBody(f, c)}</DragRow>
          ))}
        </Reorder.Group>
      )}

      {archived.length > 0 && (
        <>
          <h2 className="adm-fish__archive-title">
            📦 Archivés ({archived.length}) · cachés du site
            <button className="btn ghost sm" onClick={() => setShowArchived((v) => !v)}>{showArchived ? 'Masquer' : 'Afficher'}</button>
          </h2>
          {showArchived && (
            <div className="adm-fish">
              <AnimatePresence>{archived.map(renderRow)}</AnimatePresence>
            </div>
          )}
        </>
      )}
      <AnimatePresence>
        {editing && (
          <FishForm key="form" fish={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={saved} onAuthError={onAuthError} />
        )}
      </AnimatePresence>
    </div>
  );
}
