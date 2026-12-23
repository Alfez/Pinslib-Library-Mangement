import React, { useState } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { UserPlus } from 'lucide-react';
import { FeePlanFields, feePlanPayload, feePlanError, apiFeeError, localDateValue } from './FeePlanFields';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const AddStudentModal = ({ isOpen, onClose, onCreated }) => {
  const [form, setForm] = useState({
    name: '', email: '', phone: '', password: '', shift: 'Morning', monthly_fee: '', purpose: '',
    payment_plan: 'MONTHLY', total_fee: '', installment_count: '', first_due_date: '', joining_date: localDateValue(),
  });
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const update = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    const error = feePlanError(form);
    if (error) { toast.error(error); return; }
    setLoading(true);
    try {
      const res = await axios.post(`${BACKEND_URL}/api/students`, {
        name: form.name, email: form.email, phone: form.phone, password: form.password,
        shift: form.shift, purpose: form.purpose, joining_date: form.joining_date, ...feePlanPayload(form),
      }, { withCredentials: true });
      toast.success(`${res.data.name} added — fee ledger updated`);
      setForm({ name: '', email: '', phone: '', password: '', shift: 'Morning', monthly_fee: '', purpose: '', payment_plan: 'MONTHLY', total_fee: '', installment_count: '', first_due_date: '', joining_date: localDateValue() });
      onCreated?.();
      onClose();
    } catch (err) {
      toast.error(apiFeeError(err, 'Failed to add student'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card max-w-lg">
        <div className="modal-head">
          <h2 className="text-xl font-serif font-bold flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-[#C2410C]" /> Register Student
          </h2>
          <button data-testid="add-student-close" onClick={onClose} className="text-[#8C8373] hover:text-[#1E1A15]">✕</button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="lbl">Full Name</label>
              <input data-testid="add-student-name" className="field" value={form.name} onChange={update('name')} required />
            </div>
            <div>
              <label className="lbl">Mobile Number</label>
              <input data-testid="add-student-phone" className="field" value={form.phone} onChange={update('phone')} placeholder="+91 98xxxxxxxx" required />
            </div>
            <div>
              <label className="lbl">Email</label>
              <input data-testid="add-student-email" type="email" className="field" value={form.email} onChange={update('email')} required />
            </div>
            <div>
              <label className="lbl">Temp Password</label>
              <input data-testid="add-student-password" type="text" className="field" value={form.password} onChange={update('password')} required />
            </div>
            <div>
              <label className="lbl">Shift</label>
              <select data-testid="add-student-shift" className="field" value={form.shift} onChange={update('shift')}>
                <option value="Morning">Morning</option>
                <option value="Evening">Evening</option>
                <option value="Full Day">Full Day</option>
              </select>
            </div>
            <div>
              <label className="lbl">Joining date</label>
              <input data-testid="add-student-joining-date" type="date" className="field" value={form.joining_date} onChange={update('joining_date')} required />
            </div>
            <div className="sm:col-span-2"><FeePlanFields prefix="add-student" value={form} onChange={setForm} /></div>
            <div className="sm:col-span-2">
              <label className="lbl">Purpose of joining <span className="text-[#8C8373] font-normal">(exam preparing for)</span></label>
              <input data-testid="add-student-purpose" className="field" value={form.purpose} onChange={update('purpose')}
                placeholder="e.g. UPSC, SSC CGL, NEET, Banking, Board Exams" required />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-4 border-t border-[#E7E2D7]">
            <button data-testid="add-student-cancel" type="button" onClick={onClose} className="btn-outline">Cancel</button>
            <button data-testid="add-student-submit" type="submit" disabled={loading} className="btn-owner">
              {loading ? 'Saving...' : 'Add Student'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddStudentModal;
