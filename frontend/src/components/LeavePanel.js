import React, { useState } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { Plane } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const LeavePanel = ({ leaves = [], leaveToday, onChange }) => {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ from_date: '', to_date: '', reason: '' });

  const apply = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${BACKEND_URL}/api/attendance/leave`, form, { withCredentials: true });
      toast.success('Leave recorded — the library owner can see it');
      setOpen(false);
      setForm({ from_date: '', to_date: '', reason: '' });
      onChange?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not apply for leave');
    }
  };

  const cancel = async (lv) => {
    try {
      await axios.delete(`${BACKEND_URL}/api/attendance/leave/${lv.leave_id}`, { withCredentials: true });
      toast.success('Leave cancelled');
      onChange?.();
    } catch (err) {
      toast.error('Could not cancel leave');
    }
  };

  return (
    <div className="card-pad space-y-4" data-testid="leave-panel">
      <div className="flex justify-between items-center gap-3">
        <h3 className="font-semibold">Leave</h3>
        <button data-testid="apply-leave-btn" onClick={() => setOpen(true)} className="btn-outline text-sm">
          <Plane className="w-4 h-4" /> Apply for leave
        </button>
      </div>

      {leaveToday ? (
        <div data-testid="on-leave-today" className="p-4 rounded-xl bg-[#FFF7ED] border border-[#FFEDD5]">
          <p className="text-sm font-semibold text-[#9A3412]">You are on leave today</p>
          <p className="text-xs text-[#575146] mt-1">
            {leaveToday.from_date} → {leaveToday.to_date}{leaveToday.reason ? ` · ${leaveToday.reason}` : ''}
          </p>
        </div>
      ) : (
        <p className="text-sm text-[#8C8373]">Not coming in today? Apply for leave so the owner knows.</p>
      )}

      {leaves.length > 0 && (
        <div className="space-y-2">
          {leaves.slice(0, 5).map((lv) => (
            <div key={lv.leave_id} className="flex justify-between items-center text-sm py-2 border-b border-[#E7E2D7] last:border-0">
              <span>{lv.from_date} → {lv.to_date}<span className="text-xs text-[#8C8373] block">{lv.reason}</span></span>
              <button data-testid={`cancel-leave-${lv.leave_id}`} onClick={() => cancel(lv)}
                className="text-xs font-semibold text-rose-600">Cancel</button>
            </div>
          ))}
        </div>
      )}

      {open && (
        <div className="modal-backdrop">
          <div className="modal-card max-w-md">
            <div className="modal-head">
              <h3 className="text-xl font-serif font-bold">Apply for leave</h3>
              <button data-testid="leave-close" onClick={() => setOpen(false)} className="text-[#8C8373] hover:text-[#1E1A15]">✕</button>
            </div>
            <form onSubmit={apply} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="lbl">From</label>
                  <input data-testid="leave-from" type="date" className="field" value={form.from_date}
                    onChange={(e) => setForm({ ...form, from_date: e.target.value })} />
                </div>
                <div>
                  <label className="lbl">To</label>
                  <input data-testid="leave-to" type="date" className="field" value={form.to_date}
                    onChange={(e) => setForm({ ...form, to_date: e.target.value })} />
                </div>
              </div>
              <p className="text-xs text-[#8C8373]">Leave both blank for just today.</p>
              <div>
                <label className="lbl">Reason (optional)</label>
                <input data-testid="leave-reason" className="field" value={form.reason}
                  onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Out of town, exam, unwell..." />
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-[#E7E2D7]">
                <button type="button" onClick={() => setOpen(false)} className="btn-outline">Cancel</button>
                <button data-testid="leave-submit" type="submit" className="btn-student">Apply Leave</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default LeavePanel;
