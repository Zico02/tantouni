import { useState } from 'react';
import { isInstalledApp, useInstallPrompt } from '../lib/pwa';

const KEY = 'tantouni-admin-install-hidden';
const wasHidden = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

/** One-tap install, only where the browser offers it (Android, Chrome). Nothing is shown on an iPhone. */
export default function InstallApp() {
  const install = useInstallPrompt();
  const [hidden, setHidden] = useState(wasHidden);
  if (hidden || isInstalledApp() || !install) return null;
  const hide = () => {
    try { localStorage.setItem(KEY, '1'); } catch { /* private mode */ }
    setHidden(true);
  };
  return (
    <div className="adm-install">
      <img src="/admin-icon-192.png" alt="" width="44" height="44" />
      <div>
        <b>Installer l'espace capitaine</b>
        <small>Une icône sur votre écran d'accueil, comme une vraie application.</small>
      </div>
      <button className="btn sm" onClick={install}>Installer</button>
      <button className="adm-icon-btn" aria-label="Masquer" title="Masquer" onClick={hide}>✕</button>
    </div>
  );
}
