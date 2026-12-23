import React, { useMemo, useState } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { X, MessageCircle, CheckCircle2, Loader2, RotateCcw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { buildMessage, waNumber } from './StudentContactActions';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const sentKey = () => `pinslib_fee_reminders_${new Date().toISOString().slice(0, 10)}`;
const loadSent = () => { try { return JSON.parse(localStorage.getItem(sentKey())) || []; } catch { return []; } };

export const BulkFeeReminders = ({ students, onClose }) => {
  const { user } = useAuth();
  const [type, setType] = useState('short');
  const [sent, setSent] = useState(loadSent);
  const [busyId, setBusyId] = useState(null);

  const dues = useMemo(() => students.filter((s) => s.is_active && Number(s.pending_dues) > 0 && waNumber(s.phone))
    .sort((a, b) => Number(b.pending_dues) - Number(a.pending_dues)), [students]);
  const noPhone = students.filter((s) => s.is_active && Number(s.pending_dues) > 0 && !waNumber(s.phone)).length;
  const next = dues.find((s) => !sent.includes(s.user_id));
  const total = dues.reduce((sum, s) => sum + Number(s.pending_dues), 0);

  const markSent = (id) => {
    const list = [...new Set([...sent, id])];
    localStorage.setItem(sentKey(), JSON.stringify(list));
    setSent(list);
  };

  const send = async (s) => {
    const win = window.open('', '_blank');
    setBusyId(s.user_id);
    try {
      let fees;
      if (type === 'full') {
        const res = await axios.get(`${BACKEND_URL}/api/students/${s.user_id}/detail`, { withCredentials: true });
        fees = res.data.fees;
      }
      const url = `https://wa.me/${waNumber(s.phone)}?text=${encodeURIComponent(buildMessage(type, s, user?.library, fees))}`;
      if (win) win.location.href = url; else window.open(url, '_blank');
      markSent(s.user_id);
    } catch (err) {
      if (win) win.close();
      toast.error(`Could not prepare message for ${s.name}`);
    } finally {
      setBusyId(null);
    }
  };

  const reset = () => { localStorage.removeItem(sentKey()); setSent([]); };

  return (
    <div className="modal-backdrop">
      <div data-testid="bulk-reminders-modal" className="modal-card max-w-2xl">
        <div className="modal-head">
          <div>
            <h2 className="text-xl sm:text-2xl font-serif font-bold">Fee reminders</h2>
            <p data-testid="bulk-reminders-summary" className="text-xs text-[#8C8373] mt-1">{dues.length} students · Rs {total.toLocaleString('en-IN')} pending · {dues.filter((s) => sent.includes(s.user_id)).length} sent today</p>
          </div>
          <button data-testid="bulk-reminders-close" onClick={onClose} className="text-[#8C8373] hover:text-[#1E1A15]"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
            <div className="tabbar w-fit">
              <button data-testid="bulk-type-short" onClick={() => setType('short')} className={type === 'short' ? 'tab-on' : 'tab'}>Short reminder</button>
              <button data-testid="bulk-type-full" onClick={() => setType('full')} className={type === 'full' ? 'tab-on' : 'tab'}>Full fee details</button>
            </div>
            {sent.length > 0 && (
              <button data-testid="bulk-reset" onClick={reset} className="text-xs text-[#8C8373] hover:text-[#C2410C] inline-flex items-center gap-1"><RotateCcw className="w-3.5 h-3.5" /> Start over</button>
            )}
          </div>
          {next ? (
            <button data-testid="bulk-send-next" onClick={() => send(next)} disabled={!!busyId}
              className="btn-student w-full py-3 inline-flex items-center justify-center gap-2">
              {busyId === next.user_id ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageCircle className="w-4 h-4" />}
              Send next: {next.name} (Rs {next.pending_dues})
            </button>
          ) : dues.length > 0 && (
            <p data-testid="bulk-all-done" className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800 text-center">All reminders sent for today.</p>
          )}
          <p className="text-xs text-[#8C8373]">Each tap opens WhatsApp with the message ready. Tap Send in WhatsApp, come back and tap "Send next".</p>
          {noPhone > 0 && <p data-testid="bulk-no-phone" className="text-xs text-amber-800">{noPhone} student{noPhone > 1 ? 's' : ''} with dues have no mobile number.</p>}
          <ul className="divide-y divide-[#E7E2D7] border border-[#E7E2D7] rounded-xl">
            {dues.map((s) => {
              const done = sent.includes(s.user_id);
              return (
                <li key={s.user_id} data-testid={`bulk-row-${s.user_id}`} className="flex items-center gap-3 p-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold truncate">{s.name}</p>
                    <p className="text-xs text-[#8C8373] font-mono">{s.phone} · <span className="text-rose-700">Rs {s.pending_dues}</span></p>
                  </div>
                  {done && <CheckCircle2 data-testid={`bulk-sent-${s.user_id}`} className="w-4 h-4 text-emerald-600 shrink-0" aria-label="Sent" />}
                  <button data-testid={`bulk-send-${s.user_id}`} onClick={() => send(s)} disabled={!!busyId}
                    className={`text-xs font-semibold px-3 py-2 rounded-lg border shrink-0 ${done ? 'border-[#E7E2D7] text-[#8C8373]' : 'border-emerald-300 text-[#047857] hover:bg-emerald-50'}`}>
                    {busyId === s.user_id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : done ? 'Resend' : 'Send'}
                  </button>
                </li>
              );
            })}
            {dues.length === 0 && <li data-testid="bulk-empty" className="p-6 text-center text-sm text-[#8C8373]">No students with pending fees.</li>}
          </ul>
        </div>
      </div>
    </div>
  );
};
