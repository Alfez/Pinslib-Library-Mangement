import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const CELL = {
  PRESENT: 'bg-[#ECFDF5] text-emerald-800 border-emerald-200',
  CHECKED_OUT: 'bg-[#ECFDF5] text-emerald-800 border-emerald-200',
  ABSENT: 'bg-rose-50 text-rose-700 border-rose-200',
  ON_LEAVE: 'bg-[#FFF7ED] text-[#9A3412] border-[#FFEDD5]',
};

const shiftMonth = (month, delta) => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const AttendanceCalendar = ({ userId, title = 'Attendance History' }) => {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [data, setData] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/attendance/calendar`, {
        params: userId ? { month, user_id: userId } : { month },
        withCredentials: true,
      });
      setData(res.data);
    } catch (err) {
      setData(null);
    }
  }, [month, userId]);

  useEffect(() => { load(); }, [load]);

  const [y, m] = month.split('-').map(Number);
  const firstWeekday = new Date(y, m - 1, 1).getDay();
  const daysInMonth = data?.days_in_month || new Date(y, m, 0).getDate();
  const monthLabel = new Date(y, m - 1, 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });

  return (
    <div className="card-pad space-y-4" data-testid="attendance-calendar">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h3 className="font-semibold">{title}</h3>
        <div className="flex items-center gap-2">
          <button data-testid="calendar-prev" onClick={() => setMonth(shiftMonth(month, -1))}
            className="p-1.5 rounded-lg border border-[#E7E2D7] hover:border-[#C2410C]/40">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-medium min-w-[140px] text-center" data-testid="calendar-month">{monthLabel}</span>
          <button data-testid="calendar-next" onClick={() => setMonth(shiftMonth(month, 1))}
            className="p-1.5 rounded-lg border border-[#E7E2D7] hover:border-[#C2410C]/40">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {data && (
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="badge-neutral" data-testid="calendar-present-count">{data.summary.present} present</span>
          <span className="badge-neutral" data-testid="calendar-absent-count">{data.summary.absent} absent</span>
          <span className="badge-neutral" data-testid="calendar-leave-count">{data.summary.on_leave} on leave</span>
        </div>
      )}

      <div className="grid grid-cols-7 gap-1.5 text-center">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
          <span key={i} className="text-[10px] font-mono uppercase text-[#8C8373] py-1">{d}</span>
        ))}
        {Array.from({ length: firstWeekday }).map((_, i) => <span key={`e${i}`} />)}
        {Array.from({ length: daysInMonth }).map((_, i) => {
          const day = i + 1;
          const date = `${month}-${String(day).padStart(2, '0')}`;
          const entry = data?.days?.[date];
          const cls = entry ? CELL[entry.status] : 'bg-white text-[#B3AA98] border-[#E7E2D7]';
          const tip = entry
            ? `${date} · ${entry.status.replace('_', ' ').toLowerCase()}${entry.seat_number ? ` · seat ${entry.seat_number}` : ''}${entry.reason ? ` · ${entry.reason}` : ''}`
            : date;
          return (
            <div key={date} title={tip} data-testid={`calendar-day-${date}`}
              className={`aspect-square rounded-lg border text-xs flex items-center justify-center font-medium ${cls}`}>
              {day}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-4 text-xs text-[#8C8373] pt-2 border-t border-[#E7E2D7]">
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-[#ECFDF5] border border-emerald-200" /> Present</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-rose-50 border border-rose-200" /> Absent</span>
        <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-[#FFF7ED] border border-[#FFEDD5]" /> On leave</span>
      </div>
    </div>
  );
};

export default AttendanceCalendar;
