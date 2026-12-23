import React, { useState } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { Send } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const ApplyModal = ({ library, onClose }) => {
  const [form, setForm] = useState({ name: '', phone: '', email: '', password: '', shift: 'Morning' });
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      await axios.post(`${BACKEND_URL}/api/auth/register`, {
        ...form, library_code: library.code, role: 'STUDENT',
      });
      setDone(true);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not send your application');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card max-w-md">
        <div className="modal-head">
          <h3 className="text-xl font-serif font-bold">{done ? 'Application sent' : `Apply to ${library.name}`}</h3>
          <button data-testid="apply-close" onClick={onClose} className="text-[#8C8373] hover:text-[#1E1A15]">✕</button>
        </div>
        {done ? (
          <div className="p-6 space-y-4">
            <div data-testid="apply-success" className="p-4 bg-[#ECFDF5] border border-emerald-200 rounded-xl text-sm text-emerald-800">
              Your application has gone to the library owner. Once they approve you with a shift and fee,
              sign in with the email and password you just set.
            </div>
            <button data-testid="apply-done-btn" onClick={onClose} className="btn-owner w-full">Done</button>
          </div>
        ) : (
          <form onSubmit={submit} className="p-6 space-y-4">
            <p className="text-sm text-[#575146]">
              No account needed — fill this in and the owner reviews your application.
            </p>
            <div>
              <label className="lbl">Full Name</label>
              <input data-testid="apply-name" className="field" value={form.name} onChange={(e) => set('name', e.target.value)} required />
            </div>
            <div>
              <label className="lbl">Mobile Number</label>
              <input data-testid="apply-phone" className="field" value={form.phone} onChange={(e) => set('phone', e.target.value)} required />
            </div>
            <div>
              <label className="lbl">Email</label>
              <input data-testid="apply-email" type="email" className="field" value={form.email} onChange={(e) => set('email', e.target.value)} required />
            </div>
            <div>
              <label className="lbl">Set a Password</label>
              <input data-testid="apply-password" type="password" className="field" value={form.password}
                onChange={(e) => set('password', e.target.value)} required />
            </div>
            <div>
              <label className="lbl">Preferred Shift</label>
              <select data-testid="apply-shift" className="field" value={form.shift} onChange={(e) => set('shift', e.target.value)}>
                <option>Morning</option><option>Evening</option><option>Full Day</option>
              </select>
            </div>
            <button data-testid="apply-submit" type="submit" disabled={sending} className="btn-owner w-full py-3">
              <Send className="w-4 h-4" /> {sending ? 'Sending...' : 'Send Application'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default ApplyModal;
