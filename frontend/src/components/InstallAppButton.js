import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Share, Plus, X, Smartphone, MoreVertical, Download } from 'lucide-react';
import { canPromptInstall, onInstallAvailability, promptInstall, isAppInstalled, isIOS, OPEN_INSTALL_EVENT } from '../lib/pwaInstall';

const Step = ({ n, accent, children }) => (
  <li className="flex items-center gap-2 flex-wrap rounded-xl bg-[#FBF9F5] border border-[#E7E2D7] p-3">
    <span className="font-bold" style={{ color: accent }}>{n}</span> {children}
  </li>
);

export const InstallAppButton = ({ accent = '#C2410C' }) => {
  const [open, setOpen] = useState(false);
  const [canPrompt, setCanPrompt] = useState(canPromptInstall());

  useEffect(() => onInstallAvailability(setCanPrompt), []);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_INSTALL_EVENT, show);
    return () => window.removeEventListener(OPEN_INSTALL_EVENT, show);
  }, []);

  if (isAppInstalled()) return null;

  const install = async () => {
    if (await promptInstall()) setOpen(false);
  };

  return (
    <>
      <button data-testid="install-app-btn" onClick={() => setOpen(true)} title="Install the app" aria-label="Install the app"
        className="lg:hidden p-2 text-[#8C8373] hover:text-[#1E1A15] transition-colors">
        <Smartphone className="w-5 h-5" />
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center bg-[#1E1A15]/50 backdrop-blur-sm" onClick={() => setOpen(false)}>
          <div data-testid="install-app-sheet" onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img src="/pinslib-icon-192.png" alt="" className="w-12 h-12 rounded-xl shrink-0" />
                <div className="min-w-0">
                  <h2 className="text-xl font-serif font-bold">Install Pinslib</h2>
                  <p className="text-xs text-[#8C8373]">Adds Pinslib to your home screen — opens like an app</p>
                </div>
              </div>
              <button data-testid="install-app-close" onClick={() => setOpen(false)} className="p-1 text-[#8C8373]"><X className="w-5 h-5" /></button>
            </div>
            {canPrompt ? (
              <button data-testid="install-app-now" onClick={install}
                className="w-full py-3.5 rounded-xl text-white font-semibold inline-flex items-center justify-center gap-2" style={{ background: accent }}>
                <Download className="w-4 h-4" /> Install the app now
              </button>
            ) : isIOS() ? (
              <ol data-testid="install-ios-steps" className="space-y-3 text-sm text-[#575146]">
                <Step n="1" accent={accent}>Tap the <Share className="w-4 h-4" style={{ color: accent }} /> <b>Share</b> button in Safari</Step>
                <Step n="2" accent={accent}>Tap <Plus className="w-4 h-4" style={{ color: accent }} /> <b>Add to Home Screen</b></Step>
                <Step n="3" accent={accent}>Tap <b>Add</b> — Pinslib appears on your home screen</Step>
              </ol>
            ) : (
              <ol data-testid="install-android-steps" className="space-y-3 text-sm text-[#575146]">
                <Step n="1" accent={accent}>Open this page in <b>Chrome</b> and tap <MoreVertical className="w-4 h-4" style={{ color: accent }} /> (top right)</Step>
                <Step n="2" accent={accent}>Tap <b>Install app</b> or <b>Add to Home screen</b></Step>
                <Step n="3" accent={accent}>Tap <b>Install</b> — Pinslib appears on your home screen</Step>
              </ol>
            )}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
};
