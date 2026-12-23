import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { AlertTriangle, Plus } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const ComplaintsPanel = ({ role = 'ADMIN' }) => {
  const [complaints, setComplaints] = useState([]);
  const [students, setStudents] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ student_id: '', category: 'GENERAL', severity: 'LOW', description: '' });

  const load = useCallback(async () => {
    try {
      const reqs = [axios.get(`${BACKEND_URL}/api/support/complaints`, { withCredentials: true })];
      if (role === 'ADMIN') reqs.push(axios.get(`${BACKEND_URL}/api/students`, { withCredentials: true }));
      const [c, s] = await Promise.all(reqs);
      setComplaints(c.data);
      if (s) setStudents(s.data.filter((x) => x.is_active));
    } catch (err) {
      toast.error('Failed to load complaints');
    }
  }, [role]);

  useEffect(() => { load(); }, [load]);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${BACKEND_URL}/api/support/complaints`, form, { withCredentials: true });
      toast.success('Complaint logged and student notified');
      setOpen(false);
      setForm({ student_id: '', category: 'GENERAL', severity: 'LOW', description: '' });
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to log complaint');
    }
  };

  const resolve = async (c) => {
    try {
      await axios.post(`${BACKEND_URL}/api/support/complaints/${c.complaint_id}/resolve`,
        { resolution: 'Resolved by owner' }, { withCredentials: true });
      toast.success('Complaint resolved');
      load();
    } catch (err) {
      toast.error('Failed to resolve');
    }
  };

  const sevBadge = (s) => (s === 'HIGH' ? 'badge-overdue' : s === 'MEDIUM' ? 'badge-pending' : 'badge-neutral');

  return (
    <div className="space-y-6">
      {role === 'ADMIN' && (
        <div className="flex justify-between items-center">
          <h2 className="text-xl font-serif font-bold">Student Complaints</h2>
          <button data-testid="new-complaint-btn" onClick={() => setOpen(true)} className="btn-owner">
            <Plus className="w-4 h-4" /> Log Complaint
          </button>
        </div>
      )}

      <div className="card overflow-hidden" data-testid="complaints-list">
        <div className="overflow-x-auto">
          <table className="mobile-cards w-full text-left min-w-[680px]">
            <thead>
              <tr className="th">
                {role === 'ADMIN' && <th className="p-4">Student</th>}
                <th className="p-4">Category</th>
                <th className="p-4">Severity</th>
                <th className="p-4">Details</th>
                <th className="p-4">Status</th>
                {role === 'ADMIN' && <th className="p-4 text-right">Action</th>}
              </tr>
            </thead>
            <tbody>
              {complaints.map((c) => (
                <tr key={c.complaint_id} className="tr">
                  {role === 'ADMIN' && (
                    <td data-label="Student" className="p-4">
                      <div>
                        <div className="font-medium text-sm">{c.student_name}</div>
                        <div className="text-xs font-mono text-[#8C8373]">{c.student_number}</div>
                      </div>
                    </td>
                  )}
                  <td data-label="Category" className="p-4 text-sm">{c.category}</td>
                  <td data-label="Severity" className="p-4"><span className={sevBadge(c.severity)}>{c.severity}</span></td>
                  <td data-label="Details" className="p-4 text-sm text-[#575146] max-w-md">{c.description}</td>
                  <td data-label="Status" className="p-4"><span className={c.status === 'OPEN' ? 'badge-pending' : 'badge-paid'}>{c.status}</span></td>
                  {role === 'ADMIN' && (
                    <td data-label="Action" className="p-4 text-right">
                      {c.status === 'OPEN' && (
                        <button data-testid={`resolve-complaint-${c.complaint_id}`} onClick={() => resolve(c)}
                          className="text-emerald-700 hover:text-emerald-800 text-sm font-semibold">Resolve</button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {complaints.length === 0 && (
                <tr><td colSpan="6" className="p-8 text-center text-sm text-[#8C8373]">
                  {role === 'ADMIN' ? 'No complaints logged.' : 'No complaints against you. Keep it up!'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {open && (
        <div className="modal-backdrop">
          <div className="modal-card max-w-md">
            <div className="modal-head">
              <h3 className="text-xl font-serif font-bold flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-[#C2410C]" /> Log Complaint
              </h3>
              <button data-testid="complaint-close" onClick={() => setOpen(false)} className="text-[#8C8373] hover:text-[#1E1A15]">✕</button>
            </div>
            <form onSubmit={submit} className="p-6 space-y-4">
              <div>
                <label className="lbl">Student</label>
                <select data-testid="complaint-student-select" className="field" required
                  value={form.student_id} onChange={(e) => setForm({ ...form, student_id: e.target.value })}>
                  <option value="">Select a student</option>
                  {students.map((s) => <option key={s.user_id} value={s.user_id}>{s.name} ({s.student_number})</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="lbl">Category</label>
                  <select data-testid="complaint-category-select" className="field" value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}>
                    <option value="GENERAL">General</option>
                    <option value="NOISE">Noise</option>
                    <option value="DAMAGE">Damage</option>
                    <option value="PAYMENT">Payment</option>
                    <option value="MISCONDUCT">Misconduct</option>
                  </select>
                </div>
                <div>
                  <label className="lbl">Severity</label>
                  <select data-testid="complaint-severity-select" className="field" value={form.severity}
                    onChange={(e) => setForm({ ...form, severity: e.target.value })}>
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="lbl">Details</label>
                <textarea data-testid="complaint-description-input" className="field min-h-[100px]" required
                  value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <div className="flex justify-end gap-3 pt-2 border-t border-[#E7E2D7]">
                <button type="button" onClick={() => setOpen(false)} className="btn-outline">Cancel</button>
                <button data-testid="complaint-submit-btn" type="submit" className="btn-owner">Log Complaint</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ComplaintsPanel;
