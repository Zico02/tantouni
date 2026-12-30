import { useEffect, useSyncExternalStore } from 'react';

// The captain's area can be installed on a phone's home screen. Only /admin: the public site stays a website.

/** True when opened from the home screen icon, not in a browser tab. */
export const isInstalledApp = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

// iPads say they are Macs, but Macs have no touch screen
export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Chrome's install question, kept until the user taps our button. */
interface InstallEvent extends Event { prompt: () => Promise<unknown> }
let waiting: InstallEvent | null = null;
const listeners = new Set<() => void>();
const setWaiting = (e: InstallEvent | null) => { waiting = e; listeners.forEach((l) => l()); };
window.addEventListener('beforeinstallprompt', (e) => {
  if (!location.pathname.startsWith('/admin')) return;
  e.preventDefault();
  setWaiting(e as InstallEvent);
});
window.addEventListener('appinstalled', () => setWaiting(null));

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** The install action when the browser offers one, otherwise null. */
export function useInstallPrompt() {
  const e = useSyncExternalStore(subscribe, () => waiting);
  return e && (() => { setWaiting(null); void e.prompt(); });   // the browser lets us ask only once per event
}

/** Name, icon and colour of the app, in the page head only while the captain's area is open. */
export function useAdminApp() {
  useEffect(() => {
    const add = (tag: 'link' | 'meta', attrs: Record<string, string>) => {
      const el = document.createElement(tag);
      Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
      document.head.append(el);
      return el;
    };
    const added = [
      add('link', { rel: 'manifest', href: '/admin.webmanifest' }),
      add('meta', { name: 'mobile-web-app-capable', content: 'yes' }),
      add('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' }),
      add('meta', { name: 'apple-mobile-web-app-title', content: 'Capitaine' }),
      add('meta', { name: 'apple-mobile-web-app-status-bar-style', content: 'black' }),
    ];
    const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const touch = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
    const view = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    const before = { view: view?.content, title: document.title, theme: theme?.content, touch: touch?.href };
    if (view) view.content += ', viewport-fit=cover';   // lets the bottom tabs leave room for the iPhone's home bar
    document.title = 'Espace capitaine · TANTOUNI';
    if (theme) theme.content = '#041e4a';
    if (touch) touch.href = '/admin-touch-icon.png';
    if (import.meta.env.PROD) navigator.serviceWorker?.register('/admin-sw.js', { scope: '/admin' }).catch(() => { /* the app works without it */ });
    return () => {
      added.forEach((el) => el.remove());
      if (view && before.view) view.content = before.view;
      document.title = before.title;
      if (theme && before.theme) theme.content = before.theme;
      if (touch && before.touch) touch.href = before.touch;
    };
  }, []);
}
