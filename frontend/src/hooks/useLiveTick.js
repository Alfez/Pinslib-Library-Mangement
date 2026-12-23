import { useEffect, useState } from 'react';

// Global ~5s tick for near-real-time refresh. Pauses when the tab is hidden
// and ticks immediately on tab focus so screens feel instantly fresh.
const INTERVAL_MS = 5000;
let tick = 0;
const listeners = new Set();
let timerId = null;
let visibilityBound = false;

const broadcast = () => {
  tick += 1;
  listeners.forEach((cb) => cb(tick));
};

const start = () => {
  if (timerId || document.hidden) return;
  timerId = setInterval(broadcast, INTERVAL_MS);
};

const stop = () => {
  if (timerId) {
    clearInterval(timerId);
    timerId = null;
  }
};

const bindVisibility = () => {
  if (visibilityBound) return;
  visibilityBound = true;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stop();
    } else {
      broadcast(); // immediate refresh on tab return
      start();
    }
  });
  window.addEventListener('focus', () => {
    broadcast();
    start();
  });
};

export function useLiveTick() {
  const [value, setValue] = useState(tick);
  useEffect(() => {
    bindVisibility();
    listeners.add(setValue);
    start();
    return () => {
      listeners.delete(setValue);
      if (listeners.size === 0) stop();
    };
  }, []);
  return value;
}
