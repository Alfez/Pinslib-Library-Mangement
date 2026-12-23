import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { CheckCircle, LogOut, UserX, Plane, Clock } from 'lucide-react';
import { useLiveTick } from '../hooks/useLiveTick';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const STATUS_META = {
  PRESENT: { label: 'Present', cls: 'bg-[#ECFDF5] text-emerald-800 border-emerald-200' },
  CHECKED_OUT: { label: 'Checked out', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  ON_LEAVE: { label: 'On leave today', cls: 'bg-[#FFF7ED] text-[#9A3412] border-[#FFEDD5]' },
  ABSENT: { label: 'Absent', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  NOT_MARKED: { label: 'Not marked', cls: 'bg-[#F5F0E6] text-[#8C8373] border-[#E7E2D7]' },
};

const DayRegister = ({ onChange }) => {
  const [data, setData] = useState(null);
  const [seats, setSeats] = useState([]);
  const [filter, setFilter] = useState('ALL');
  const [leaveFor, setLeaveFor] = useState(null);
  const [leaveRange, setLeaveRange] = useState({ from_date: '', to_date: '', reason: '' });
  const tick = useLiveTick();

  const load = useCallback(async () => {
    try {
      const [reg, seatRes] = await Promise.all([
        axios.get(`${BACKEND_URL}/api/attendance/register`, { withCredentials: true }),
        axios.get(`${BACKEND_URL}/api/seats`, { withCredentials: true }),
      ]);
      setData(reg.data);
      setSeats(seatRes.data);
    } catch (err) {
      toast.error('Failed to load the day register');
    }
  }, []);

  useEffect(() => { load(); }, [load, tick]);

  const act = async (fn, msg) => {
    try {
      const res = await fn();
      toast.success(res?.data?.message || msg);
      load();
      onChange?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Action failed');
    }
  };

  const markPresent = (s) => act(
    () => axios.post(`${BACKEND_URL}/api/attendance/mark-present/${s.user_id}`, {}, { withCredentials: true }),
    'Marked present');

  const markAbsent = (s) => act(
    () => axios.post(`${BACKEND_URL}/api/attendance/mark-absent/${s.user_id}`, {}, { withCredentials: true }),
    'Marked absent');

  const checkOut = (s) => act(
    () => axios.post(`${BACKEND_URL}/api/attendance/check-out/${s.attendance_id}`, {}, { withCredentials: true }),
    'Checked out');

  const cancelLeave = (s) => act(
    () => axios.delete(`${BACKEND_URL}/api/attendance/leave/${s.leave.leave_id}`, { withCredentials: true }),
    'Leave cancelled');

  const submitLeave = async (e) => {
    e.preventDefault();
    await act(
      () => axios.post(`${BACKEND_URL}/api/attendance/mark-leave/${leaveFor.user_id}`, leaveRange, { withCredentials: true }),
      'Marked on leave');
    setLeaveFor(null);
    setLeaveRange({ from_date: '', to_date: '', reason: '' });
  };

  const changeSeat = (s, seatId) => {
    if (!seatId) return;
    act(() => axios.post(`${BACKEND_URL}/api/attendance/${s.attendance_id}/change-seat`,
      { seat_id: seatId }, { withCredentials: true }), 'Seat updated');
  };

  if (!data) return <p className="text-sm text-[#8C8373]">Loading today's register...</p>;

  const rows = filter === 'ALL' ? data.students : data.students.filter((s) => s.status === filter);
  const c = data.counts;

  const chips = [
    ['ALL', `All ${c.total}`], ['PRESENT', `Present ${c.present}`], ['CHECKED_OUT', `Checked out ${c.checked_out}`],
    ['ON_LEAVE', `On leave ${c.on_leave}`], ['ABSENT', `Absent ${c.absent}`], ['NOT_MARKED', `Not marked ${c.not_marked}`],
  ];

  return (
    <div className="space-y-5" data-testid="day-register">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3">
        <div>
          <h2 className="text-xl font-serif font-bold">Day Register</h2>
          <p className="text-xs text-[#8C8373] mt-1">{data.date} · seats are allotted on check-in and released on check-out</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {chips.map(([key, label]) => (
          <button key={key} data-testid={`register-filter-${key.toLowerCase()}`} onClick={() => setFilter(key)}
            className={`px-3 py-1.5 rounded-full text-sm border transition-colors ${
              filter === key ? 'bg-[#1E1A15] text-white border-[#1E1A15]'
                : 'bg-white border-[#E7E2D7] text-[#575146] hover:border-[#C2410C]/40'}`}>
            {label}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {rows.map((s) => {
          const meta = STATUS_META[s.status];
          const availableSeats = seats.filter((x) => x.seat_id === s.seat_id || x.status === 'VACANT');
          return (
            <div key={s.user_id} data-testid={`register-row-${s.user_id}`}
              className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-4 bg-[#FBF9F5] rounded-xl border border-[#E7E2D7]">
              <div className="flex items-center gap-3 min-w-[220px]">
                <div className="w-10 h-10 rounded-full bg-white border border-[#E7E2D7] flex items-center justify-center text-sm font-semibold">
                  {s.name?.[0]}
                </div>
                <div>
                  <div className="font-semibold text-sm">{s.name}</div>
                  <div className="text-xs font-mono text-[#8C8373]">{s.student_number} · {s.shift || '—'}</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <span data-testid={`register-status-${s.user_id}`} className={`px-3 py-1 rounded-full text-xs font-semibold border ${meta.cls}`}>
                  {meta.label}
                </span>
                {s.check_in_time && (
                  <span className="text-xs font-mono text-[#8C8373] flex items-center gap-1">
                    <Clock className="w-3 h-3" /> in {new Date(s.check_in_time).toLocaleTimeString()}
                    {s.check_out_time && ` · out ${new Date(s.check_out_time).toLocaleTimeString()}`}
                  </span>
                )}
                {s.status === 'ON_LEAVE' && s.leave && (
                  <span className="text-xs text-[#8C8373]">{s.leave.from_date} → {s.leave.to_date}</span>
                )}
                {s.status === 'PRESENT' && (
                  <span className="flex items-center gap-2 text-xs">
                    Seat
                    <select data-testid={`register-seat-${s.user_id}`} value={s.seat_id || ''}
                      onChange={(e) => changeSeat(s, e.target.value)}
                      className="bg-white border border-[#D6CEBF] rounded-md px-2 py-1 text-xs font-mono">
                      {!s.seat_id && <option value="">Unassigned</option>}
                      {availableSeats.map((x) => <option key={x.seat_id} value={x.seat_id}>{x.seat_number} · {x.shift}</option>)}
                    </select>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {s.status === 'PRESENT' ? (
                  <button data-testid={`register-checkout-${s.user_id}`} onClick={() => checkOut(s)} className="btn-outline text-sm">
                    <LogOut className="w-4 h-4" /> Check out
                  </button>
                ) : (
                  <button data-testid={`register-present-${s.user_id}`} onClick={() => markPresent(s)} className="btn-owner text-sm">
                    <CheckCircle className="w-4 h-4" /> Mark present
                  </button>
                )}
                {s.status !== 'ABSENT' && (
                  <button data-testid={`register-absent-${s.user_id}`} onClick={() => markAbsent(s)} className="btn-outline text-sm">
                    <UserX className="w-4 h-4" /> Absent
                  </button>
                )}
                {s.status === 'ON_LEAVE' ? (
                  <button data-testid={`register-cancel-leave-${s.user_id}`} onClick={() => cancelLeave(s)} className="btn-outline text-sm">
                    Cancel leave
                  </button>
                ) : (
                  <button data-testid={`register-leave-${s.user_id}`} onClick={() => setLeaveFor(s)} className="btn-outline text-sm">
                    <Plane className="w-4 h-4" /> On leave
                  </button>
                )}
              </div>
            </div>
          );
        })}
        {rows.length === 0 && <p className="text-sm text-[#8C8373] text-center py-8">No students in this view.</p>}
      </div>

      {leaveFor && (
        <div className="modal-backdrop">
          <div className="modal-card max-w-md">
            <div className="modal-head">
              <h3 className="text-xl font-serif font-bold">Leave for {leaveFor.name}</h3>
              <button data-testid="owner-leave-close" onClick={() => setLeaveFor(null)} className="text-[#8C8373] hover:text-[#1E1A15]">✕</button>
            </div>
            <form onSubmit={submitLeave} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="lbl">From</label>
                  <input data-testid="owner-leave-from" type="date" className="field" value={leaveRange.from_date}
                    onChange={(e) => setLeaveRange({ ...leaveRange, from_date: e.target.value })} />
                </div>
                <div>
                  <label className="lbl">To</label>
                  <input data-testid="owner-leave-to" type="date" className="field" value={leaveRange.to_date}
                    onChange={(e) => setLeaveRange({ ...leaveRange, to_date: e.target.value })} />
                </div>
              </div>
              <p className="text-xs text-[#8C8373]">Leave both blank to mark leave for today only.</p>
              <div>
                <label className="lbl">Reason (optional)</label>
                <input data-testid="owner-leave-reason" className="field" value={leaveRange.reason}
                  onChange={(e) => setLeaveRange({ ...leaveRange, reason: e.target.value })} />
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-[#E7E2D7]">
                <button type="button" onClick={() => setLeaveFor(null)} className="btn-outline">Cancel</button>
                <button data-testid="owner-leave-submit" type="submit" className="btn-owner">Mark On Leave</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default DayRegister;
