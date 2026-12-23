let deferredPrompt = null;
const listeners = new Set();

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  listeners.forEach((cb) => cb(true));
});

window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  localStorage.setItem('pinslib_pwa_installed', '1');
  listeners.forEach((cb) => cb(false));
});

export const canPromptInstall = () => !!deferredPrompt;

export const onInstallAvailability = (cb) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};

export const promptInstall = async () => {
  if (!deferredPrompt) return false;
  deferredPrompt.prompt();
  const choice = await deferredPrompt.userChoice;
  deferredPrompt = null;
  listeners.forEach((cb) => cb(false));
  return choice?.outcome === 'accepted';
};

export const isAppInstalled = () => window.matchMedia('(display-mode: standalone)').matches
  || window.navigator.standalone === true
  || localStorage.getItem('pinslib_in_android_app') === '1';

export const isIOS = () => /iphone|ipad|ipod/i.test(window.navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export const OPEN_INSTALL_EVENT = 'pinslib:open-install';

export const startInstall = async () => {
  if (await promptInstall()) return;
  if (!canPromptInstall()) window.dispatchEvent(new Event(OPEN_INSTALL_EVENT));
};
