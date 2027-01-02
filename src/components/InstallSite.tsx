import { useTranslation } from 'react-i18next';
import { isInstalledApp, useInstallPrompt } from '../lib/pwa';

/** One-tap "install the app" button, only where the browser offers it (Android, Chrome). */
export default function InstallSite({ className = '' }: { className?: string }) {
  const { t } = useTranslation();
  const install = useInstallPrompt();
  if (!install || isInstalledApp()) return null;
  return (
    <button type="button" className={`btn ghost install-site ${className}`} onClick={install}>
      <img src="/icon-192.png" alt="" width="26" height="26" />{t('footer.install')}
    </button>
  );
}
