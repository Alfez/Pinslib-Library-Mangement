import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { Activity, Check, X, Send, CalendarPlus, LogIn, LogOut, Clock } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const ACTION_LABELS = {
  CHECK_IN: 'Checked in',
  CHECK_OUT: 'Checked out',
  MARKED_ABSENT: 'Marked absent',
  STAFF_ADDED: 'Added as staff',
  STAFF_UPDATED: 'Profile updated',
  STAFF_REMOVED: 'Staff removed',
  LEAVE_REQUESTED: 'Leave requested',
  LEAVE_APPROVED: 'Leave approved',
  LEAVE_REJECTED: 'Leave rejected',
};

const ACTION_COLOR = {
  CHECK_IN: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  CHECK_OUT: 'text-[#C2410C] bg-[#FFF7ED] border-[#FFEDD5]',
  MARKED_ABSENT: 'text-rose-700 bg-rose-50 border-rose-200',
  STAFF_ADDED: 'text-sky-700 bg-sky-50 border-sky-200',
  STAFF_REMOVED: 'text-rose-700 bg-rose-50 border-rose-200',
  LEAVE_REQUESTED: 'text-amber-700 bg-amber-50 border-amber-200',
  LEAVE_APPROVED: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  LEAVE_REJECTED: 'text-rose-700 bg-rose-50 border-rose-200',
};

export const StaffActivityLog = () => {
  const [rows, setRows] = useState([]);

  const load = useCallback(async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/staff/activities`, { withCredentials: true });
      setRows(res.data);
    } catch (err) { toast.error('Failed to load activity log'); }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="card overflow-hidden" data-testid="staff-activity-log">
      <div className="p-5 border-b border-[#E7E2D7] flex items-center gap-3">
        <Activity className="w-5 h-5 text-[#4338CA]" />
        <div>
          <h2 className="text-lg font-serif font-bold">Staff Activity Log</h2>
          <p className="text-xs text-[#8C8373] mt-1">Every check-in, check-out and leave action recorded by your team.</p>
        </div>
      </div>
      <div className="divide-y divide-[#E7E2D7]">
        {rows.map((r) => (
          <div key={r.activity_id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1">
              <p className="font-semibold text-sm">{r.staff_name} <span className="text-xs text-[#8C8373]">· {r.staff_role || 'Staff'}</span></p>
              <p className="text-xs text-[#575146] mt-1">
                {r.meta?.time && <><Clock className="w-3 h-3 inline mr-1" />{new Date(r.meta.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · </>}
                {r.meta?.method && <span className="font-mono">{r.meta.method}</span>}
                {r.meta?.from && <span> · {r.meta.from} → {r.meta.to}</span>}
                {r.meta?.check_in && <span> · in {new Date(r.meta.check_in).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
              </p>
            </div>
            <span className={`inline-flex px-2 py-1 text-[10px] rounded-full border ${ACTION_COLOR[r.action] || 'text-[#575146] bg-[#F5F0E6] border-[#E7E2D7]'}`}>
              {ACTION_LABELS[r.action] || r.action}
            </span>
            <span className="text-[10px] font-mono text-[#8C8373] whitespace-nowrap">{new Date(r.created_at).toLocaleString()}</span>
          </div>
        ))}
        {rows.length === 0 && <p className="p-6 text-center text-sm text-[#8C8373]">No activity yet.</p>}
      </div>
    </div>
  );
};

export const StaffLeavesApproval = ({ onChange }) => {
  const [rows, setRows] = useState([]);

  const load = useCallback(async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/staff/leaves`, { withCredentials: true });
      setRows(res.data);
    } catch (err) { toast.error('Failed to load leaves'); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const decide = async (leave, action) => {
    try {
      await axios.post(`${BACKEND_URL}/api/staff/leaves/${leave.leave_id}/${action}`,
        { note: '' }, { withCredentials: true });
      toast.success(`Leave ${action}d`);
      load(); onChange?.();
    } catch (err) { toast.error(err.response?.data?.detail || 'Failed'); }
  };

  return (
    <div className="card overflow-hidden" data-testid="staff-leaves-approval">
      <div className="p-5 border-b border-[#E7E2D7]">
        <h2 className="text-lg font-serif font-bold">Staff Leave Requests</h2>
        <p className="text-xs text-[#8C8373] mt-1">Approve or reject leave applications submitted by your team.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left min-w-[720px]">
          <thead>
            <tr className="th">
              <th className="p-4">Staff</th>
              <th className="p-4">From</th>
              <th className="p-4">To</th>
              <th className="p-4">Reason</th>
              <th className="p-4">Status</th>
              <th className="p-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.leave_id} className="tr" data-testid={`leave-row-${r.leave_id}`}>
                <td className="p-4 font-semibold text-sm">{r.staff_name}</td>
                <td className="p-4 text-xs font-mono">{r.from_date}</td>
                <td className="p-4 text-xs font-mono">{r.to_date}</td>
                <td className="p-4 text-xs text-[#575146] max-w-[240px]">{r.reason || '—'}</td>
                <td className="p-4">
                  <span className={r.status === 'APPROVED' ? 'badge-paid' : r.status === 'REJECTED' ? 'badge-overdue' : 'badge-pending'}>
                    {r.status}
                  </span>
                </td>
                <td className="p-4 text-right whitespace-nowrap">
                  {r.status === 'PENDING' && (
                    <>
                      <button data-testid={`approve-leave-${r.leave_id}`} onClick={() => decide(r, 'approve')}
                        className="text-emerald-700 hover:text-emerald-800 text-sm font-semibold">
                        <Check className="w-3.5 h-3.5 inline mr-1" />Approve
                      </button>
                      <button data-testid={`reject-leave-${r.leave_id}`} onClick={() => decide(r, 'reject')}
                        className="ml-3 text-rose-600 hover:text-rose-700 text-sm">
                        <X className="w-3.5 h-3.5 inline mr-1" />Reject
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan="6" className="p-8 text-center text-sm text-[#8C8373]">No leave requests yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const MyStaffPanel = () => {
  const [profile, setProfile] = useState(null);
  const [log, setLog] = useState(null);
  const [leaves, setLeaves] = useState([]);
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [applyOpen, setApplyOpen] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [p, l, lv] = await Promise.all([
        axios.get(`${BACKEND_URL}/api/staff/me/profile`, { withCredentials: true }),
        axios.get(`${BACKEND_URL}/api/staff/me/log?month=${month}`, { withCredentials: true }),
        axios.get(`${BACKEND_URL}/api/staff/leaves/mine`, { withCredentials: true }),
      ]);
      setProfile(p.data);
      setLog(l.data);
      setLeaves(lv.data);
    } catch (err) { toast.error('Failed to load your panel'); }
  }, [month]);

  useEffect(() => { loadAll(); }, [loadAll]);

  const checkIn = async () => {
    try {
      await axios.post(`${BACKEND_URL}/api/staff/me/check-in`, {}, { withCredentials: true });
      toast.success('Checked in'); loadAll();
    } catch (err) { toast.error(err.response?.data?.detail || 'Failed'); }
  };
  const checkOut = async () => {
    try {
      await axios.post(`${BACKEND_URL}/api/staff/me/check-out`, {}, { withCredentials: true });
      toast.success('Checked out'); loadAll();
    } catch (err) { toast.error(err.response?.data?.detail || 'Failed'); }
  };

  if (!profile) return <p className="text-sm text-[#8C8373]">Loading...</p>;

  const today = profile.today;
  const status = today?.status || 'NOT_MARKED';

  return (
    <div className="space-y-6" data-testid="my-staff-panel">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card-pad">
          <p className="text-[10px] font-mono uppercase tracking-widest text-[#8C8373]">Today</p>
          <p className="text-2xl font-serif font-bold mt-2">{status}</p>
          <p className="text-xs text-[#8C8373] mt-1">
            {today?.check_in_time ? `In ${new Date(today.check_in_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Not marked yet'}
            {today?.check_out_time ? ` · Out ${new Date(today.check_out_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
          </p>
          <div className="mt-4 flex gap-2">
            {(!today || status === 'ABSENT') && (
              <button data-testid="my-check-in-btn" onClick={checkIn} className="btn-owner flex-1">
                <LogIn className="w-4 h-4" /> Check In
              </button>
            )}
            {status === 'PRESENT' && (
              <button data-testid="my-check-out-btn" onClick={checkOut} className="btn-outline flex-1">
                <LogOut className="w-4 h-4" /> Check Out
              </button>
            )}
          </div>
        </div>
        <div className="card-pad">
          <p className="text-[10px] font-mono uppercase tracking-widest text-[#8C8373]">This Month</p>
          <p className="text-2xl font-serif font-bold mt-2">{log?.summary.present || 0} <span className="text-sm text-[#575146]">/ {log?.summary.days_in_month || 0} days</span></p>
          <p className="text-xs text-[#8C8373] mt-1">{log?.summary.absent || 0} absent</p>
        </div>
        <div className="card-pad">
          <p className="text-[10px] font-mono uppercase tracking-widest text-[#8C8373]">Role</p>
          <p className="text-2xl font-serif font-bold mt-2">{profile.staff.role}</p>
          <p className="text-xs text-[#8C8373] mt-1">{profile.library?.name}</p>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="p-5 border-b border-[#E7E2D7] flex justify-between items-center">
          <h3 className="text-lg font-serif font-bold">My Leaves</h3>
          <button data-testid="apply-leave-btn" onClick={() => setApplyOpen(true)} className="btn-owner">
            <CalendarPlus className="w-4 h-4" /> Apply for Leave
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[640px]">
            <thead>
              <tr className="th">
                <th className="p-4">From</th>
                <th className="p-4">To</th>
                <th className="p-4">Reason</th>
                <th className="p-4">Status</th>
                <th className="p-4">Applied</th>
              </tr>
            </thead>
            <tbody>
              {leaves.map((l) => (
                <tr key={l.leave_id} className="tr">
                  <td className="p-4 text-xs font-mono">{l.from_date}</td>
                  <td className="p-4 text-xs font-mono">{l.to_date}</td>
                  <td className="p-4 text-xs text-[#575146] max-w-[280px]">{l.reason || '—'}</td>
                  <td className="p-4"><span className={l.status === 'APPROVED' ? 'badge-paid' : l.status === 'REJECTED' ? 'badge-overdue' : 'badge-pending'}>{l.status}</span></td>
                  <td className="p-4 text-xs text-[#8C8373]">{new Date(l.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
              {leaves.length === 0 && (
                <tr><td colSpan="5" className="p-6 text-center text-sm text-[#8C8373]">No leaves applied yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="p-5 border-b border-[#E7E2D7] flex flex-col sm:flex-row gap-3 justify-between sm:items-center">
          <h3 className="text-lg font-serif font-bold">My Attendance</h3>
          <input data-testid="my-log-month" type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="field w-auto" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[560px]">
            <thead>
              <tr className="th">
                <th className="p-4">Date</th>
                <th className="p-4">Status</th>
                <th className="p-4">In</th>
                <th className="p-4">Out</th>
              </tr>
            </thead>
            <tbody>
              {(log?.records || []).map((r) => (
                <tr key={r.attendance_id} className="tr">
                  <td className="p-4 text-xs font-mono">{r.date}</td>
                  <td className="p-4"><span className="badge-neutral">{r.status}</span></td>
                  <td className="p-4 text-xs font-mono">{r.check_in_time ? new Date(r.check_in_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                  <td className="p-4 text-xs font-mono">{r.check_out_time ? new Date(r.check_out_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                </tr>
              ))}
              {(log?.records || []).length === 0 && (
                <tr><td colSpan="4" className="p-6 text-center text-sm text-[#8C8373]">No attendance records this month.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {applyOpen && <ApplyLeaveModal onClose={() => setApplyOpen(false)} onDone={() => { setApplyOpen(false); loadAll(); }} />}
    </div>
  );
};

const ApplyLeaveModal = ({ onClose, onDone }) => {
  const today = new Date().toISOString().slice(0, 10);
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [reason, setReason] = useState('');

  const submit = async () => {
    try {
      await axios.post(`${BACKEND_URL}/api/staff/leaves/mine`,
        { from_date: fromDate, to_date: toDate, reason }, { withCredentials: true });
      toast.success('Leave request submitted');
      onDone();
    } catch (err) { toast.error(err.response?.data?.detail || 'Failed to apply'); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="card p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()} data-testid="apply-leave-modal">
        <div className="flex justify-between items-center mb-5">
          <h3 className="text-lg font-serif font-bold">Apply for Leave</h3>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        <div className="space-y-3">
          <label className="block"><span className="text-xs font-mono uppercase text-[#8C8373]">From</span>
            <input data-testid="leave-from-date" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="field mt-1" /></label>
          <label className="block"><span className="text-xs font-mono uppercase text-[#8C8373]">To</span>
            <input data-testid="leave-to-date" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="field mt-1" /></label>
          <label className="block"><span className="text-xs font-mono uppercase text-[#8C8373]">Reason</span>
            <textarea data-testid="leave-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className="field mt-1 resize-none" /></label>
        </div>
        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="btn-outline flex-1">Cancel</button>
          <button data-testid="leave-submit-btn" onClick={submit} className="btn-owner flex-1"><Send className="w-4 h-4" /> Submit</button>
        </div>
      </div>
    </div>
  );
};

export default MyStaffPanel;
