import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { X, Camera } from 'lucide-react';

const REGION_ID = 'qr-reader-region';

const QrScanner = ({ isOpen, onClose, onScan, title = 'Scan QR Code' }) => {
  const scannerRef = useRef(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const start = async () => {
      try {
        const scanner = new Html5Qrcode(REGION_ID, { verbose: false });
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          (decodedText) => {
            if (cancelled) return;
            cancelled = true;
            onScan(decodedText);
          },
          () => {}
        );
      } catch (e) {
        setError('Camera unavailable. Allow camera access or paste the code below.');
      }
    };
    start();

    return () => {
      cancelled = true;
      const scanner = scannerRef.current;
      if (scanner) {
        scanner.stop().then(() => scanner.clear()).catch(() => {});
        scannerRef.current = null;
      }
    };
  }, [isOpen, onScan]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-[#1E1A15]/50 backdrop-blur-sm">
      <div className="modal-card max-w-md my-0">
        <div className="modal-head">
          <h3 className="font-serif font-bold flex items-center gap-2">
            <Camera className="w-5 h-5 text-[#047857]" /> {title}
          </h3>
          <button data-testid="qr-scanner-close" onClick={onClose} className="text-[#8C8373] hover:text-[#1E1A15]">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 space-y-4">
          <div id={REGION_ID} data-testid="qr-scanner-region" className="rounded-xl overflow-hidden bg-[#F5F0E6] min-h-[220px]" />
          {error && <p className="text-sm text-rose-700" data-testid="qr-scanner-error">{error}</p>}
          <ManualEntry onSubmit={onScan} />
        </div>
      </div>
    </div>
  );
};

const ManualEntry = ({ onSubmit }) => {
  const [value, setValue] = useState('');
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (value.trim()) onSubmit(value.trim()); }}
      className="border-t border-[#E7E2D7] pt-4 space-y-2">
      <label className="lbl">Or paste the code</label>
      <div className="flex gap-2">
        <input data-testid="qr-manual-input" value={value} onChange={(e) => setValue(e.target.value)}
          placeholder="BIBLIO:... or the attend link" className="field flex-1" />
        <button data-testid="qr-manual-submit" type="submit" className="btn-student">Submit</button>
      </div>
    </form>
  );
};

export default QrScanner;
