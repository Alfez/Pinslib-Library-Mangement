import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { X, Phone, Mail, MapPin, CalendarCheck, AlertTriangle } from 'lucide-react';
import { generateFeeReceipt } from '../lib/pdfGenerator';
import { useAuth } from '../context/AuthContext';
import AttendanceCalendar from './AttendanceCalendar';
import CreditHistory from './CreditHistory';
import { StudentContactActions } from './StudentContactActions';
import { FeePlanSummary, apiFeeError } from './FeePlanFields';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const StudentDetailModal = ({ userId, isOpen, onClose, onChanged }) => {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);
  const [data, setData] = useState(null);
  const [paying, setPaying] = useState({});
  const [form, setForm] = useState({ phone: '', shift: 'Morning', monthly_fee: '', joining_date: '', purpose: '' });
  const { user: authUser } = useAuth();

  const fetchDetail = useCallback(async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/students/${userId}/detail`, { withCredentials: true });
      setData(res.data);
      setForm({
        phone: res.data.student.phone || '',
        shift: res.data.student.shift || 'Morning',
        monthly_fee: res.data.student.monthly_fee ?? '',
        joining_date: res.data.student.joining_date || '',
        purpose: res.data.student.purpose || '',
      });
    } catch (err) {
      toast.error('Failed to load student');
    }
  }, [userId]);

  useEffect(() => {
    if (isOpen && userId) fetchDetail();
  }, [isOpen, userId, fetchDetail]);

  if (!isOpen) return null;

  const save = async () => {
    const feeChanged = data?.student?.fee_plan?.type !== 'EMI' && String(form.monthly_fee) !== String(data?.student?.monthly_fee ?? '');
    if (feeChanged && (form.monthly_fee === '' || !Number.isFinite(Number(form.monthly_fee)) || Number(form.monthly_fee) < 0)) {
      toast.error('Enter the agreed monthly fee'); return;
    }
    try {
      await axios.put(`${BACKEND_URL}/api/students/${userId}`, {
        phone: form.phone, shift: form.shift,
        ...(feeChanged ? { monthly_fee: Number(form.monthly_fee) } : {}),
        joining_date: form.joining_date || null, purpose: form.purpose || null,
      }, { withCredentials: true });
      toast.success(feeChanged ? 'Student and unpaid fee ledger updated' : 'Student updated');
      fetchDetail();
      onChanged?.();
    } catch (err) {
      toast.error(apiFeeError(err, 'Update failed'));
    }
  };

  const markPaid = async (feeId) => {
    if (paying[feeId]) return;
    setPaying((current) => ({ ...current, [feeId]: true }));
    try {
      await axios.post(`${BACKEND_URL}/api/fees/${feeId}/pay`, { payment_method: 'CASH' }, { withCredentials: true });
      toast.success('Fee marked as paid');
      fetchDetail();
      onChanged?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to record payment');
    } finally {
      setPaying((current) => ({ ...current, [feeId]: false }));
    }
  };

  const s = data?.student;

  return (
    <div className="modal-backdrop">
      <div data-testid="student-detail-modal" className="modal-card max-w-3xl">
        <div className="modal-head items-start">
          <div>
            <h2 className="text-2xl font-serif font-bold">{s?.name || 'Loading...'}</h2>
            <p className="text-xs font-mono text-[#C2410C] mt-1">{s?.student_number}</p>
            {s && <div className="mt-3"><StudentContactActions student={{ ...s, pending_dues: data.total_pending }} fees={data.fees} /></div>}
          </div>
          <button data-testid="student-detail-close" onClick={onClose} className="text-[#8C8373] hover:text-[#1E1A15]">
            <X className="w-5 h-5" />
          </button>
        </div>

        {data && (
          <div className="p-6 space-y-8">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <InfoTile icon={<Phone className="w-3.5 h-3.5" />} label="Mobile" value={s.phone || '—'} />
              <InfoTile icon={<Mail className="w-3.5 h-3.5" />} label="Email" value={s.email} />
              <InfoTile icon={<MapPin className="w-3.5 h-3.5" />} label="Seat" value={data.seat ? `${data.seat.seat_number} (${data.seat.shift})` : 'Not assigned'} />
              <InfoTile icon={<CalendarCheck className="w-3.5 h-3.5" />} label="Days Attended" value={data.attendance_days} />
              <InfoTile icon={<CalendarCheck className="w-3.5 h-3.5" />} label="Joining Date" value={s.joining_date || '—'} />
              <InfoTile label="Preparing For" value={s.purpose || '—'} />
              <InfoTile label="Total Paid" value={`Rs ${Number(data.total_paid).toFixed(2)}`} valueClass="text-emerald-700" />
              <InfoTile label="Outstanding" value={`Rs ${Number(data.total_pending).toFixed(2)}`} valueClass="text-rose-700" />
            </div>

            <AttendanceCalendar userId={s.user_id} title="Attendance History" />

            <div>
              <h3 className="text-sm font-semibold mb-3">Record at Other Libraries</h3>
              <CreditHistory userId={s.user_id} />
            </div>

            <div className="bg-[#FBF9F5] rounded-xl border border-[#E7E2D7] p-5">
              <h3 className="text-sm font-semibold mb-4">Owner Controls</h3>
              {s.fee_plan?.type !== 'EMI' && <p data-testid="detail-fee-update-note" className="text-xs text-[#8C8373] mb-4">Changing the monthly fee updates unpaid monthly invoices. Paid receipts and manual entries remain unchanged.</p>}
              <FeePlanSummary plan={s.fee_plan} testId="detail-emi-plan" />
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end mt-4">
                <div>
                  <label className="lbl">Mobile</label>
                  <input data-testid="detail-phone-input" className="field" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
                <div>
                  <label className="lbl">Shift</label>
                  <select data-testid="detail-shift-select" className="field" value={form.shift} onChange={(e) => setForm({ ...form, shift: e.target.value })}>
                    <option>Morning</option><option>Evening</option><option>Full Day</option>
                  </select>
                </div>
                {s.fee_plan?.type !== 'EMI' && <div>
                  <label className="lbl">Monthly Fee</label>
                  <input data-testid="detail-fee-input" type="number" min="0" step="0.01" className="field" value={form.monthly_fee} onChange={(e) => setForm({ ...form, monthly_fee: e.target.value })} />
                </div>}
                <div>
                  <label className="lbl">Joining Date</label>
                  <input data-testid="detail-joining-input" type="date" className="field" value={form.joining_date || ''}
                    onChange={(e) => setForm({ ...form, joining_date: e.target.value })} />
                </div>
                <div className="sm:col-span-4">
                  <label className="lbl">Purpose of joining <span className="text-[#8C8373] font-normal">(exam preparing for)</span></label>
                  <input data-testid="detail-purpose-input" className="field" value={form.purpose}
                    onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                    placeholder="e.g. UPSC, SSC CGL, NEET, Banking" />
                </div>
                <button data-testid="detail-save-btn" onClick={save} className="btn-owner">Save Changes</button>
              </div>
            </div>

            {data.complaints?.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#C2410C]" /> Complaints ({data.complaints.length})
                </h3>
                <div className="space-y-2">
                  {data.complaints.map((c) => (
                    <div key={c.complaint_id} className="flex items-start justify-between gap-3 p-3 bg-[#FBF9F5] border border-[#E7E2D7] rounded-lg">
                      <p className="text-sm text-[#575146]">{c.description}</p>
                      <span className={c.status === 'OPEN' ? 'badge-pending' : 'badge-paid'}>{c.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h3 className="text-sm font-semibold mb-4">Fee Submission Track Record</h3>
              <div className="overflow-x-auto">
                <table className="mobile-cards w-full text-left text-sm min-w-[520px]">
                  <thead>
                    <tr className="th">
                      <th className="p-3">Month</th>
                      <th className="p-3">Amount</th>
                      <th className="p-3">Due</th>
                      <th className="p-3">Status</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.fees.map((f) => (
                      <tr key={f.fee_id} className="tr">
                        <td data-label="Month" className="p-3"><div>{f.month}{f.billing_type === 'EMI' && <div data-testid={`detail-emi-label-${f.fee_id}`} className="text-xs text-[#C2410C] mt-1">EMI {f.installment_number}/{f.installment_count}</div>}</div></td>
                        <td data-label="Amount" className="p-3 font-mono">Rs {Number(f.amount).toFixed(2)}</td>
                        <td data-label="Due" className="p-3 text-xs text-[#8C8373]">{f.due_date || '—'}</td>
                        <td data-label="Status" className="p-3"><span className={f.status === 'PAID' ? 'badge-paid' : 'badge-pending'}>{f.status}</span></td>
                        <td data-label="Action" className="p-3 text-right">
                          {f.amount <= 0 ? <span data-testid={`detail-no-charge-${f.fee_id}`} className="text-xs text-[#8C8373]">No payment due</span> : f.status === 'PAID' ? (
                            <button onClick={() => generateFeeReceipt({ ...f, user_name: s.name }, s, authUser?.library?.name || authUser?.library_name, authUser?.library?.logo_path)}
                              className="text-sky-700 hover:text-sky-800 text-xs font-semibold">Receipt</button>
                          ) : (
                            <button data-testid={`detail-mark-paid-${f.fee_id}`} disabled={paying[f.fee_id]} onClick={() => markPaid(f.fee_id)}
                              className="text-[#C2410C] hover:text-[#9A3412] text-xs font-semibold">{paying[f.fee_id] ? 'Recording...' : 'Mark Paid'}</button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {data.fees.length === 0 && (
                      <tr><td colSpan="5" className="py-6 text-center text-[#8C8373]">No fee records yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const InfoTile = ({ icon, label, value, valueClass = 'text-[#1E1A15]' }) => (
  <div className="bg-[#FBF9F5] rounded-xl p-4 border border-[#E7E2D7]">
    <div className="flex items-center gap-1.5 text-[#8C8373] text-[10px] font-mono uppercase tracking-widest mb-2">
      {icon} {label}
    </div>
    <div className={`text-sm font-semibold break-words ${valueClass}`}>{value}</div>
  </div>
);

export default StudentDetailModal;
