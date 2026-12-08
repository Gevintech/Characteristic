import { Capacitor } from '@capacitor/core';

/**
 * Android app (Capacitor) integration. Does nothing in the browser/PWA.
 * Hardware back button: close an open dialog first, then go back through the
 * app's screens, and leave the app only from the home screen.
 */
export async function initNative({ navigate }) {
  if (!Capacitor.isNativePlatform()) return;
  document.documentElement.classList.add('native');
  const { App } = await import('@capacitor/app');
  App.addListener('backButton', ({ canGoBack }) => {
    if (document.querySelector('.modal-root:not(.closing)')) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      return;
    }
    const atHome = !location.hash || location.hash === '#/' || location.hash === '#';
    if (atHome) App.exitApp();
    else if (canGoBack) history.back();
    else navigate('');
  });
}
