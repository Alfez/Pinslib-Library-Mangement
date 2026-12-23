import React, { useState } from 'react';
import axios from 'axios';
import { Phone } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

export const PhoneRequiredGate = () => {
  const { user, setUser, logout } = useAuth();
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  if (!user || !['ADMIN', 'STUDENT'].includes(user.role) || user.phone) return null;

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await axios.put(`${BACKEND_URL}/api/auth/phone`, { phone }, { withCredentials: true });
      setUser({ ...user, phone: res.data.phone });
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not save mobile number');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-[#1E1A15]/50 backdrop-blur-sm">
      <form data-testid="phone-required-modal" onSubmit={save} className="w-full max-w-sm rounded-2xl bg-white border border-[#E7E2D7] shadow-2xl p-6 space-y-4">
        <div className="w-11 h-11 rounded-xl bg-[#FFF7ED] flex items-center justify-center"><Phone className="w-5 h-5 text-[#C2410C]" /></div>
        <div>
          <h2 className="text-xl font-serif font-bold">Add your mobile number</h2>
          <p className="text-sm text-[#575146] mt-1">A mobile number is required to use Pinslib. Your library uses it for fee reminders and important updates.</p>
        </div>
        <input data-testid="phone-required-input" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)}
          className="field" placeholder="+91 98xxxxxxxx" required autoFocus />
        {error && <p data-testid="phone-required-error" role="alert" className="text-xs text-rose-700">{error}</p>}
        <button data-testid="phone-required-save" type="submit" disabled={saving} className="btn-owner w-full py-3">
          {saving ? 'Saving…' : 'Save and continue'}
        </button>
        <button data-testid="phone-required-logout" type="button" onClick={async () => { await logout(); window.location.href = '/login'; }}
          className="w-full text-xs text-[#8C8373] hover:text-rose-600">Not you? Log out</button>
      </form>
    </div>
  );
};
