// Registers the Pinslib service worker, detects updates and exposes an
// "Update now" hook used by the <UpdatePrompt /> banner for both library
// owners and students.
export const UPDATE_READY_EVENT = 'pinslib:update-ready';

let waitingRegistration = null;
let reloading = false;

const emitUpdateReady = (registration) => {
  waitingRegistration = registration;
  window.dispatchEvent(new CustomEvent(UPDATE_READY_EVENT));
};

export function hasPendingUpdate() {
  return !!(waitingRegistration && waitingRegistration.waiting);
}

export function applyPendingUpdate() {
  const reg = waitingRegistration;
  if (!reg || !reg.waiting) {
    window.location.reload();
    return;
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });
  reg.waiting.postMessage({ type: 'SKIP_WAITING' });
}

const trackInstalling = (registration, worker) => {
  if (!worker) return;
  worker.addEventListener('statechange', () => {
    if (worker.state === 'installed' && navigator.serviceWorker.controller) {
      emitUpdateReady(registration);
    }
  });
};

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/service-worker.js')
      .then((registration) => {
        if (registration.waiting && navigator.serviceWorker.controller) {
          emitUpdateReady(registration);
        }
        registration.addEventListener('updatefound', () => {
          trackInstalling(registration, registration.installing);
        });
        // Check for new deploys periodically and when the tab regains focus.
        const check = () => registration.update().catch(() => {});
        setInterval(check, 60 * 60 * 1000); // hourly
        window.addEventListener('focus', check);
      })
      .catch(() => {});
  });
}
