import { useEffect, useSyncExternalStore } from 'react';

// Two apps can be installed on a phone's home screen: the public site (TANTOUNI) and the captain's area (Capitaine).

/** True when opened from the home screen icon, not in a browser tab. */
export const isInstalledApp = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

/** Chrome's install question, kept until the user taps our button. */
interface InstallEvent extends Event { prompt: () => Promise<unknown> }
const inAdmin = () => location.pathname.startsWith('/admin');
let waiting: { e: InstallEvent; admin: boolean } | null = null;
const listeners = new Set<() => void>();
const setWaiting = (w: typeof waiting) => { waiting = w; listeners.forEach((l) => l()); };
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  setWaiting({ e: e as InstallEvent, admin: inAdmin() });
});
window.addEventListener('appinstalled', () => setWaiting(null));

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** The install action when the browser offers one, otherwise null. */
export function useInstallPrompt() {
  const w = useSyncExternalStore(subscribe, () => waiting);
  if (!w || w.admin !== inAdmin()) return null;   // an offer made for the other app
  return () => { setWaiting(null); void w.e.prompt(); };   // the browser lets us ask only once per event
}

const SITE_APP = { manifest: '/site.webmanifest', name: 'TANTOUNI', worker: '/site-sw.js', scope: '/' };
const ADMIN_APP = { manifest: '/admin.webmanifest', name: 'Capitaine', worker: '/admin-sw.js', scope: '/admin' };

/** Puts the right app in the page head: the captain's while /admin is open, otherwise the public site. */
export function usePhoneApp(admin: boolean) {
  useEffect(() => {
    const app = admin ? ADMIN_APP : SITE_APP;
    const add = (tag: 'link' | 'meta', attrs: Record<string, string>) => {
      const el = document.createElement(tag);
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      document.head.append(el);
      return el;
    };
    const added = [
      add('link', { rel: 'manifest', href: app.manifest }),
      add('meta', { name: 'mobile-web-app-capable', content: 'yes' }),
      add('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' }),
      add('meta', { name: 'apple-mobile-web-app-title', content: app.name }),
      add('meta', { name: 'apple-mobile-web-app-status-bar-style', content: 'black' }),
    ];
    if (import.meta.env.PROD) navigator.serviceWorker?.register(app.worker, { scope: app.scope }).catch(() => { /* the app works without it */ });
    const clean = () => added.forEach((el) => el.remove());
    if (!admin) return clean;

    const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const touch = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    const view = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    const before = { view: view?.content, title: document.title, theme: theme?.content, touch: touch?.href };
    if (view) view.content += ', viewport-fit=cover';   // lets the bottom tabs leave room for the iPhone's home bar
    document.title = 'Espace capitaine · TANTOUNI';
    if (theme) theme.content = '#041e4a';
    if (touch) touch.href = '/admin-touch-icon.png?v=2';
    return () => {
      clean();
      if (view && before.view) view.content = before.view;
      document.title = before.title;
      if (theme && before.theme) theme.content = before.theme;
      if (touch && before.touch) touch.href = before.touch;
    };
  }, [admin]);
}
