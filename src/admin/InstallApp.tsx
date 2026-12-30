import { useState } from 'react';
import { isInstalledApp, isIos, useInstallPrompt } from '../lib/pwa';

const KEY = 'tantouni-admin-install-hidden';
const wasHidden = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

/** "Put the captain's area on your home screen", shown until it is done or dismissed. */
export default function InstallApp() {
  const install = useInstallPrompt();
  const [hidden, setHidden] = useState(wasHidden);
  if (hidden || isInstalledApp() || (!install && !isIos())) return null;
  const hide = () => {
    try { localStorage.setItem(KEY, '1'); } catch { /* private mode */ }
    setHidden(true);
  };
  return (
    <div className="adm-install">
      <img src="/icon-192.png" alt="" width="44" height="44" />
      <div>
        <b>Installer l'espace capitaine</b>
        <small>{install
          ? "Une icône sur votre écran d'accueil, comme une vraie application."
          : <>Dans Safari : touchez <b>Partager</b>, puis <b>Sur l'écran d'accueil</b>.</>}</small>
      </div>
      {install && <button className="btn sm" onClick={install}>Installer</button>}
      <button className="adm-icon-btn" aria-label="Masquer" title="Masquer" onClick={hide}>✕</button>
    </div>
  );
}
