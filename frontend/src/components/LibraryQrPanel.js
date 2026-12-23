import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import { RefreshCw, ScanLine, Printer } from 'lucide-react';
import QrScanner from './QrScanner';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const LibraryQrPanel = () => {
  const [code, setCode] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [lastDesk, setLastDesk] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/attendance/library-qr`, { withCredentials: true });
      setCode(res.data.code);
    } catch (err) {
      toast.error('Failed to load library QR');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const regenerate = async () => {
    try {
      const res = await axios.post(`${BACKEND_URL}/api/attendance/library-qr/regenerate`, {}, { withCredentials: true });
      setCode(res.data.code);
      toast.success('New QR generated. Old printouts will stop working.');
    } catch (err) {
      toast.error('Failed to regenerate QR');
    }
  };

  const attendUrl = code ? `${window.location.origin}/attend/${code}` : '';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div data-testid="library-qr-panel" className="card-pad text-center">
        <h2 className="text-xl font-serif font-bold mb-2">Library Entrance QR</h2>
        <p className="text-sm text-[#575146] mb-6">
          Print this once and paste it at the entrance. Any student scanning it with their phone camera lands on their own profile and can check in or out.
        </p>
        <div className="inline-block bg-white p-5 rounded-2xl border border-[#E7E2D7]">
          {attendUrl ? <QRCodeSVG value={attendUrl} size={210} level="M" /> : <div className="w-[210px] h-[210px] bg-[#F5F0E6] animate-pulse rounded" />}
        </div>
        <p data-testid="library-qr-url" className="mt-5 text-xs font-mono text-[#C2410C] break-all">{attendUrl}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button data-testid="qr-print-btn" onClick={() => window.print()} className="btn-outline">
            <Printer className="w-4 h-4" /> Print
          </button>
          <button data-testid="qr-regenerate-btn" onClick={regenerate} className="btn-outline">
            <RefreshCw className="w-4 h-4" /> Generate new QR
          </button>
        </div>
      </div>

      <div className="card-pad">
        <h2 className="text-xl font-serif font-bold mb-2">Desk Scanner</h2>
        <p className="text-sm text-[#575146] mb-6">Scan a student's personal ID QR from their portal to check them in or out at the desk.</p>
        <button data-testid="desk-scan-btn" onClick={() => setScannerOpen(true)} className="btn-student w-full py-3">
          <ScanLine className="w-5 h-5" /> Open Desk Scanner
        </button>
        {lastDesk && (
          <div data-testid="desk-scan-result" className="mt-6 p-4 bg-[#FBF9F5] rounded-xl border border-[#E7E2D7]">
            <p className="font-semibold text-sm">{lastDesk.student_name}</p>
            <p className="text-xs font-mono text-[#8C8373] mt-1">{lastDesk.student_number}</p>
            <p className={`text-sm mt-2 font-semibold ${lastDesk.action === 'CHECK_IN' ? 'text-emerald-700' : 'text-[#C2410C]'}`}>
              {lastDesk.action === 'CHECK_IN' ? 'Checked In' : 'Checked Out'}
            </p>
          </div>
        )}
      </div>

      <QrScanner isOpen={scannerOpen} onClose={() => setScannerOpen(false)} title="Scan Student ID QR"
        onScan={async (text) => {
          setScannerOpen(false);
          try {
            const res = await axios.post(`${BACKEND_URL}/api/attendance/desk-scan`, { payload: text }, { withCredentials: true });
            setLastDesk(res.data);
            toast.success(`${res.data.student_name} ${res.data.action === 'CHECK_IN' ? 'checked in' : 'checked out'}`);
          } catch (err) {
            toast.error(err.response?.data?.detail || 'Scan failed');
          }
        }} />
    </div>
  );
};

export default LibraryQrPanel;
