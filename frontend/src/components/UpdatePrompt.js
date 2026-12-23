import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { RefreshCw, X } from 'lucide-react';
import { UPDATE_READY_EVENT, hasPendingUpdate, applyPendingUpdate } from '../serviceWorkerRegistration';

const DISMISS_KEY = 'pinslib_update_dismissed_at';

// Shows an "App update available" banner to library owners (/admin) and
// students (/student) whenever the service worker detects a new deploy.
export const UpdatePrompt = () => {
  const { pathname } = useLocation();
  const [ready, setReady] = useState(hasPendingUpdate());
  const [updating, setUpdating] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const onReady = () => setReady(true);
    window.addEventListener(UPDATE_READY_EVENT, onReady);
    return () => window.removeEventListener(UPDATE_READY_EVENT, onReady);
  }, []);

  const inApp = pathname.startsWith('/admin') || pathname.startsWith('/student');
  if (!inApp || !ready || dismissed) return null;

  const update = () => {
    setUpdating(true);
    sessionStorage.removeItem(DISMISS_KEY);
    applyPendingUpdate();
  };

  const dismiss = () => {
    sessionStorage.setItem(DISMISS_KEY, String(Date.now()));
    setDismissed(true);
  };

  const accent = pathname.startsWith('/admin') ? '#C2410C' : '#1F7A5C';

  return (
    <div data-testid="update-prompt-banner" className="fixed inset-x-0 top-[calc(0.75rem+env(safe-area-inset-top))] z-[70] px-3 pointer-events-none">
      <div className="pointer-events-auto mx-auto max-w-md rounded-2xl border border-[#E7E2D7] bg-white shadow-[0_8px_32px_rgba(30,26,21,0.18)] p-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: `${accent}1A`, color: accent }}>
            <RefreshCw className="h-5 w-5" />
          </div>
          <div className="flex-1 min-w-0">
            <p data-testid="update-prompt-title" className="font-serif text-base font-semibold text-[#1E1A15] leading-tight">New version available</p>
            <p className="text-xs text-[#8C8373] mt-0.5">Update Pinslib to get the latest features and fixes.</p>
          </div>
          <button data-testid="update-prompt-now" onClick={update} disabled={updating}
            className="px-3 py-2 rounded-lg text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-70"
            style={{ background: accent }}>
            <RefreshCw className={`h-4 w-4 ${updating ? 'animate-spin' : ''}`} />
            {updating ? 'Updating…' : 'Update now'}
          </button>
          <button data-testid="update-prompt-close" onClick={dismiss} aria-label="Dismiss"
            className="p-1.5 text-[#B3AA98] hover:text-[#1E1A15] rounded-lg">
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default UpdatePrompt;
