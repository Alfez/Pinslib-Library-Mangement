import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Download, X, Share, Plus } from 'lucide-react';
import { isAppInstalled, startInstall, isIOS, canPromptInstall } from '../lib/pwaInstall';

const SESSION_DISMISS_KEY = 'pinslib_app_popup_dismissed';

const APPS = {
  owner: { btn: 'btn-owner', accent: '#C2410C', note: 'Run your library from your home screen — seats, students, fees and staff.' },
  library: { btn: 'btn-student', accent: '#047857', note: 'Attendance, seat, fees and books — right on your home screen.' },
};

function appForPath(pathname) {
  if (pathname.startsWith('/admin')) return APPS.owner;
  if (pathname.startsWith('/student')) return APPS.library;
  return null;
}

const IosSteps = ({ accent }) => (
  <ol data-testid="install-prompt-ios-steps" className="mt-3 space-y-2 text-xs text-[#575146]">
    <li className="flex items-center gap-2 rounded-lg bg-[#FBF9F5] border border-[#E7E2D7] p-2.5">
      <span className="font-bold text-sm" style={{ color: accent }}>1</span>
      <span>Tap the <Share className="inline h-4 w-4 align-text-bottom" style={{ color: accent }} /> <b>Share</b> button in Safari</span>
    </li>
    <li className="flex items-center gap-2 rounded-lg bg-[#FBF9F5] border border-[#E7E2D7] p-2.5">
      <span className="font-bold text-sm" style={{ color: accent }}>2</span>
      <span>Scroll and tap <Plus className="inline h-4 w-4 align-text-bottom" style={{ color: accent }} /> <b>Add to Home Screen</b></span>
    </li>
    <li className="flex items-center gap-2 rounded-lg bg-[#FBF9F5] border border-[#E7E2D7] p-2.5">
      <span className="font-bold text-sm" style={{ color: accent }}>3</span>
      <span>Tap <b>Add</b> — Pinslib opens from your home screen</span>
    </li>
  </ol>
);

export const InstallPrompt = () => {
  const { pathname } = useLocation();
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem(SESSION_DISMISS_KEY) === '1');
  const [showIosSteps, setShowIosSteps] = useState(false);

  const app = appForPath(pathname);
  if (!app || isAppInstalled() || dismissed) return null;

  const dismiss = () => {
    sessionStorage.setItem(SESSION_DISMISS_KEY, '1');
    setDismissed(true);
  };

  const ios = isIOS();
  const directSupported = canPromptInstall();

  const onInstall = () => {
    if (ios && !directSupported) {
      setShowIosSteps((s) => !s);
      return;
    }
    startInstall();
  };

  return (
    <div data-testid="install-prompt-banner" className="fixed inset-x-0 bottom-[calc(56px+env(safe-area-inset-bottom))] lg:bottom-0 z-[60] px-3 pb-3 lg:pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2 pointer-events-none">
      <div className="pointer-events-auto mx-auto max-w-md rounded-2xl border border-[#E7E2D7] bg-white shadow-[0_8px_32px_rgba(30,26,21,0.18)] p-4">
        <div className="flex items-start gap-3">
          <img src="/pinslib-icon-192.png" alt="" className="h-11 w-11 rounded-xl flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <p data-testid="install-prompt-title" className="font-serif text-lg font-semibold text-[#1E1A15] leading-tight">Add Pinslib to your home screen</p>
            <p className="text-xs text-[#8C8373] mt-0.5">
              {ios && !directSupported ? 'On iPhone, add Pinslib from Safari — opens like an app.' : app.note}
            </p>
          </div>
          <button data-testid="install-prompt-close" onClick={dismiss} aria-label="Dismiss"
            className="p-1.5 -mt-1 -mr-1 text-[#B3AA98] hover:text-[#1E1A15] rounded-lg">
            <X className="h-4 w-4" />
          </button>
        </div>
        <button data-testid="install-prompt-install" onClick={onInstall}
          className={`${app.btn} w-full mt-3 inline-flex items-center justify-center gap-2`}>
          <Download className="h-4 w-4" />
          {ios && !directSupported ? (showIosSteps ? 'Hide steps' : 'Install the app now') : 'Install the app now'}
        </button>
        {ios && !directSupported && showIosSteps && <IosSteps accent={app.accent} />}
      </div>
    </div>
  );
};

export default InstallPrompt;
