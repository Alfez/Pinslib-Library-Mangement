import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import AdminLayout from '../../layouts/AdminLayout';
import { Users, Library, IndianRupee, CalendarCheck, BookOpen, CheckCircle, Clock, Search, Plus, QrCode, Trash2, MessageSquare, AlertTriangle, UserMinus, Globe, UserCog, Wallet, Activity, User, BookKey, X, UserCheck } from 'lucide-react';
import { Toaster, toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import ProfileEditModal from '../../components/ProfileEditModal';
import AddStudentModal from '../../components/AddStudentModal';
import StudentDetailModal from '../../components/StudentDetailModal';
import LibraryQrPanel from '../../components/LibraryQrPanel';
import PendingApprovals from '../../components/PendingApprovals';
import BookCirculation from '../../components/BookCirculation';
import SupportInbox from '../../components/SupportInbox';
import ComplaintsPanel from '../../components/ComplaintsPanel';
import SuspendedOverlay from '../../components/SuspendedOverlay';
import LibraryProfilePanel from '../../components/LibraryProfilePanel';
import OwnerReviewsPanel from '../../components/OwnerReviewsPanel';
import DayRegister from '../../components/DayRegister';
import StaffPanel from '../../components/StaffPanel';
import OwnerBillingPanel, { OwnerBillingBanner } from '../../components/OwnerBillingPanel';
import MyStaffPanel, { StaffActivityLog } from '../../components/StaffSelfPanels';
import LedgerPanel from '../../components/LedgerPanel';
import { NavDrawer } from '../../components/NavDrawer';
import { StudentContactActions } from '../../components/StudentContactActions';
import { BulkFeeReminders } from '../../components/BulkFeeReminders';
import { BottomTabBar } from '../../components/BottomTabBar';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useLiveTick } from '../../hooks/useLiveTick';
import { generateFeeReceipt } from '../../lib/pdfGenerator';
import { localDateValue } from '../../components/FeePlanFields';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const AdminDashboard = () => {
  const [activeTab, setActiveTab] = useState('seats');
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [stats, setStats] = useState(null);
  const [suspended, setSuspended] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);
  const isMobile = useIsMobile();
  const tick = useLiveTick();
  const { user } = useAuth();

  const isOwner = user?.role === 'ADMIN';
  const isManager = user?.role === 'STAFF' && user?.is_manager;
  const isStaff = user?.role === 'STAFF';
  const canManageTeam = isOwner || isManager;
  const canSeeBilling = isOwner;  // billing & library profile are owner-only

  const loadStats = useCallback(async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/dashboard/admin-stats`, { withCredentials: true });
      setStats(res.data);
      setSuspended(false);
    } catch (err) {
      if (err.response?.status === 402) setSuspended(true);
      else toast.error('Failed to load dashboard stats');
    }
  }, []);

  useEffect(() => {
    if (isStaff && !canManageTeam) {
      setActiveTab('me');
    } else {
      loadStats();
    }
  }, [loadStats, isStaff, canManageTeam, tick]);

  useEffect(() => {
    if (!isOwner) return undefined;
    const load = () => axios.get(`${BACKEND_URL}/api/students/pending`, { withCredentials: true })
      .then((res) => setPendingCount(res.data.length)).catch(() => {});
    load();
    return undefined;
  }, [isOwner, tick]);

  const selectTab = (id) => {
    setActiveTab(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const allTabs = [
    { id: 'me', name: 'My Panel', icon: <User className="w-4 h-4" />, show: isStaff },
    { id: 'seats', name: 'Seat Map', icon: <Library className="w-4 h-4" />, show: true },
    { id: 'students', name: 'Students', icon: <Users className="w-4 h-4" />, show: true },
    { id: 'approvals', name: 'Approvals', icon: <UserCheck className="w-4 h-4" />, show: isOwner },
    { id: 'staff', name: 'Staff', icon: <UserCog className="w-4 h-4" />, show: canManageTeam },
    { id: 'activity', name: 'Activity Log', icon: <Activity className="w-4 h-4" />, show: canManageTeam },
    { id: 'qr', name: 'QR Attendance', icon: <QrCode className="w-4 h-4" />, show: true },
    { id: 'attendance', name: 'Day Register', icon: <CalendarCheck className="w-4 h-4" />, show: true },
    { id: 'books', name: 'Books', icon: <BookOpen className="w-4 h-4" />, show: true },
    { id: 'fees', name: 'Fee Ledger', icon: <IndianRupee className="w-4 h-4" />, show: true },
    { id: 'ledger', name: 'Balance Sheet', icon: <BookKey className="w-4 h-4" />, show: canManageTeam },
    { id: 'messages', name: 'Messages', icon: <MessageSquare className="w-4 h-4" />, show: true },
    { id: 'complaints', name: 'Complaints', icon: <AlertTriangle className="w-4 h-4" />, show: true },
    { id: 'profile', name: 'Library Profile', icon: <Globe className="w-4 h-4" />, show: canSeeBilling },
    { id: 'billing', name: 'Billing & Support', icon: <Wallet className="w-4 h-4" />, show: canSeeBilling },
  ];
  const tabs = allTabs.filter((t) => t.show)
    .map((t) => ({ ...t, badge: t.id === 'messages' ? stats?.open_threads : t.id === 'approvals' ? pendingCount : 0 }));
  const SHORT = { seats: 'Seats', students: 'Students', approvals: 'Approvals', fees: 'Fees', me: 'My Panel', qr: 'QR' };
  const primaryIds = (isOwner ? ['seats', 'students', 'approvals', 'fees'] : isStaff && !canManageTeam ? ['me', 'seats', 'students', 'qr'] : ['seats', 'students', 'fees', 'qr'])
    .filter((id) => tabs.some((t) => t.id === id));
  const primaryTabs = primaryIds.map((id) => ({ ...tabs.find((t) => t.id === id), short: SHORT[id] }));

  if (suspended) {
    return (
      <AdminLayout onEditProfile={() => {}}>
        <div className="space-y-6">
          <SuspendedOverlay />
          <OwnerBillingBanner />
          <OwnerBillingPanel />
        </div>
        <Toaster theme="light" position="bottom-right" />
      </AdminLayout>
    );
  }

  return (
    <AdminLayout onEditProfile={() => setIsProfileModalOpen(true)}>
      <div className="space-y-6">
        {isOwner && <OwnerBillingBanner />}
        {isOwner && pendingCount > 0 && activeTab !== 'approvals' && (
          <button data-testid="approvals-alert" onClick={() => selectTab('approvals')}
            className="w-full flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-sm text-amber-900 hover:bg-amber-100 transition-colors">
            <UserCheck className="w-5 h-5 shrink-0" />
            <span className="flex-1"><span className="font-semibold">{pendingCount} student{pendingCount > 1 ? 's' : ''}</span> waiting for approval</span>
            <span className="font-semibold text-[#C2410C]">Review</span>
          </button>
        )}

        {!isStaff && (!isMobile || activeTab === 'seats') && (
          <div data-testid="admin-stats-bar" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <StatCard testId="stat-students" title="Active Students"
            value={stats ? stats.total_students : '—'}
            subtitle={stats ? `+${stats.new_students_this_month} joined this month` : 'loading'}
            icon={<Users className="w-5 h-5 text-emerald-700" />} />
          <StatCard testId="stat-occupancy" title="Seat Occupancy"
            value={stats ? `${stats.occupancy_percent}%` : '—'}
            subtitle={stats ? `${stats.occupied_seats}/${stats.total_seats} seats · Morning ${stats.morning_occupancy_percent}%` : 'loading'}
            icon={<Library className="w-5 h-5 text-[#C2410C]" />} />
          <StatCard testId="stat-dues" title="Dues Pending"
            value={stats ? `Rs ${stats.dues_amount.toLocaleString()}` : '—'}
            subtitle={stats ? `${stats.dues_students} students · collected Rs ${stats.collected_this_month.toLocaleString()}` : 'loading'}
            icon={<IndianRupee className="w-5 h-5 text-rose-600" />} />
          <StatCard testId="stat-books" title="Books Issued Today"
            value={stats ? stats.books_issued_today : '—'}
            subtitle={stats ? `${stats.books_overdue} overdue · ${stats.present_today} present · ${stats.on_leave_today} on leave` : 'loading'}
            icon={<BookOpen className="w-5 h-5 text-sky-700" />} />
        </div>
        )}

        {isMobile ? (
          <>
            <NavDrawer testPrefix="admin" title={user?.library?.name || 'Pinslib'} active={activeTab} onSelect={selectTab}
              items={tabs} open={moreOpen} onOpenChange={setMoreOpen} hideTrigger />
            <BottomTabBar testPrefix="admin" items={primaryTabs} active={activeTab} onSelect={selectTab}
              onMore={() => setMoreOpen(true)} moreActive={!primaryIds.includes(activeTab)} />
          </>
        ) : (
        <div className="tabbar flex-wrap">
          {tabs.map((tab) => (
            <button key={tab.id} data-testid={`admin-tab-${tab.id}`} onClick={() => setActiveTab(tab.id)}
              className={activeTab === tab.id ? 'tab-on' : 'tab'}>
              {tab.icon} {tab.name}
              {tab.badge > 0 && (
                <span className="ml-1 px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">{tab.badge}</span>
              )}
            </button>
          ))}
        </div>
        )}

        <div>
          {activeTab === 'me' && <MyStaffPanel />}
          {activeTab === 'seats' && <SeatManagement onChange={loadStats} />}
          {activeTab === 'students' && <StudentDirectory onChange={loadStats} />}
          {activeTab === 'approvals' && (
            <div className="space-y-4">
              <h2 className="text-xl font-serif font-bold">Student approvals</h2>
              <PendingApprovals showEmpty onCount={setPendingCount} onChange={loadStats} />
            </div>
          )}
          {activeTab === 'staff' && <StaffPanel canCreate={isOwner} />}
          {activeTab === 'activity' && <StaffActivityLog />}
          {activeTab === 'qr' && <LibraryQrPanel />}
          {activeTab === 'attendance' && <DayRegister onChange={loadStats} />}
          {activeTab === 'books' && <BookCirculation />}
          {activeTab === 'fees' && <FeeLedger user={user} onChange={loadStats} />}
          {activeTab === 'ledger' && <LedgerPanel isOwner={isOwner} />}
          {activeTab === 'messages' && <SupportInbox role="ADMIN" />}
          {activeTab === 'complaints' && <ComplaintsPanel role="ADMIN" />}
          {activeTab === 'profile' && canSeeBilling && (
            <div className="space-y-6">
              <LibraryProfilePanel />
              <OwnerReviewsPanel />
            </div>
          )}
          {activeTab === 'billing' && canSeeBilling && <OwnerBillingPanel />}
        </div>
      </div>
      <ProfileEditModal isOpen={isProfileModalOpen} onClose={() => setIsProfileModalOpen(false)} />
      <Toaster theme="light" position={isMobile ? 'top-center' : 'bottom-right'} />
    </AdminLayout>
  );
};

const StatCard = ({ title, value, subtitle, icon, testId }) => (
  <div data-testid={testId} className="card-pad !p-3.5 sm:!p-6 group hover:border-[#C2410C]/40 transition-colors min-w-0">
    <div className="flex justify-between items-start gap-2 mb-2 sm:mb-3">
      <h3 className="text-[9px] sm:text-[10px] font-mono uppercase tracking-widest text-[#8C8373]">{title}</h3>
      <div className="p-1.5 sm:p-2 bg-[#F5F0E6] rounded-lg group-hover:scale-105 transition-transform shrink-0">{icon}</div>
    </div>
    <div className="text-xl sm:text-3xl font-serif font-bold mb-1 truncate">{value}</div>
    <div className="text-[11px] sm:text-xs text-[#8C8373] line-clamp-2">{subtitle}</div>
  </div>
);

const SeatManagement = ({ onChange }) => {
  const [seats, setSeats] = useState([]);
  const [students, setStudents] = useState([]);
  const [shiftFilter, setShiftFilter] = useState('Morning');
  const [addCount, setAddCount] = useState('4');

  const fetchSeats = useCallback(async () => {
    try {
      const [seatRes, studentRes] = await Promise.all([
        axios.get(`${BACKEND_URL}/api/seats?shift=${encodeURIComponent(shiftFilter)}`, { withCredentials: true }),
        axios.get(`${BACKEND_URL}/api/students`, { withCredentials: true }),
      ]);
      setSeats(seatRes.data);
      setStudents(studentRes.data.filter((s) => s.is_active && s.approval_status === 'APPROVED'));
    } catch (err) {
      toast.error('Failed to load seats');
    }
  }, [shiftFilter]);

  useEffect(() => { fetchSeats(); }, [fetchSeats]);

  const assignSeat = async (seat, userId) => {
    try {
      await axios.put(`${BACKEND_URL}/api/seats/${seat.seat_id}`, {
        assigned_user_id: userId || null,
        status: userId ? 'OCCUPIED' : 'VACANT',
      }, { withCredentials: true });
      toast.success(userId ? 'Seat assigned' : 'Seat released');
      fetchSeats();
      onChange?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to update seat');
    }
  };

  const addSeats = async () => {
    try {
      const prefix = shiftFilter === 'Morning' ? 'A' : shiftFilter === 'Evening' ? 'B' : 'C';
      const res = await axios.post(`${BACKEND_URL}/api/seats/bulk`, {
        count: parseInt(addCount, 10) || 1, shift: shiftFilter, zone: 'Main Hall', prefix,
      }, { withCredentials: true });
      toast.success(`${res.data.created} seats added to the ${shiftFilter} shift`);
      fetchSeats();
      onChange?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to add seats');
    }
  };

  const removeSeat = async (seat) => {
    try {
      await axios.delete(`${BACKEND_URL}/api/seats/${seat.seat_id}`, { withCredentials: true });
      toast.success(`Seat ${seat.seat_number} removed`);
      fetchSeats();
      onChange?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to remove seat');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row justify-between md:items-center gap-4">
        <h2 className="text-xl font-serif font-bold">Visual Floor Map</h2>
        <div className="flex flex-wrap items-center gap-3">
          <div className="tabbar">
            {['Morning', 'Evening', 'Full Day'].map((shift) => (
              <button key={shift} data-testid={`seat-shift-${shift.replace(' ', '-').toLowerCase()}`}
                onClick={() => setShiftFilter(shift)} className={shiftFilter === shift ? 'tab-on' : 'tab'}>
                {shift}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <input data-testid="seat-add-count" type="number" min="1" max="50" value={addCount}
              onChange={(e) => setAddCount(e.target.value)} className="field w-16" />
            <button data-testid="seat-add-btn" onClick={addSeats} className="btn-owner">
              <Plus className="w-4 h-4" /> Add Seats
            </button>
          </div>
        </div>
      </div>

      <div data-testid="seat-map-grid" className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 card p-6">
        {seats.map((seat) => (
          <div key={seat.seat_id} className={`rounded-xl border-2 p-3 flex flex-col gap-2 ${seat.status === 'OCCUPIED' ? 'seat-occupied' : 'seat-vacant'}`}>
            <div className="flex justify-between items-start">
              <span className="font-mono text-base font-bold">{seat.seat_number}</span>
              {seat.status !== 'OCCUPIED' && (
                <button data-testid={`seat-remove-${seat.seat_number}`} onClick={() => removeSeat(seat)} title="Remove seat"
                  className="text-[#8C8373] hover:text-rose-600">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <select data-testid={`seat-assign-${seat.seat_number}`} value={seat.assigned_user_id || ''}
              onChange={(e) => assignSeat(seat, e.target.value)}
              className="w-full bg-white border border-[#D6CEBF] rounded-md px-2 py-1.5 text-[11px] text-[#1E1A15]">
              <option value="">Vacant</option>
              {students.map((s) => <option key={s.user_id} value={s.user_id}>{s.name}</option>)}
            </select>
          </div>
        ))}
        {seats.length === 0 && (
          <div className="col-span-full text-center text-sm text-[#8C8373] py-10">
            No seats in the {shiftFilter} shift yet. Add some above.
          </div>
        )}
      </div>
    </div>
  );
};

const StudentDirectory = ({ onChange }) => {
  const [students, setStudents] = useState([]);
  const [query, setQuery] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [detailId, setDetailId] = useState(null);

  const fetchStudents = useCallback(async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/students`, { withCredentials: true });
      setStudents(res.data);
    } catch (err) {
      toast.error('Failed to load students');
    }
  }, []);

  useEffect(() => { fetchStudents(); }, [fetchStudents]);
  const [remindersOpen, setRemindersOpen] = useState(false);
  const isMobile = useIsMobile();

  const deactivate = async (s) => {
    try {
      await axios.delete(`${BACKEND_URL}/api/students/${s.user_id}`, { withCredentials: true });
      toast.success(`${s.name} deactivated`);
      fetchStudents();
      onChange?.();
    } catch (err) {
      toast.error('Failed to deactivate student');
    }
  };

  const removeStudent = async (s) => {
    try {
      await axios.post(`${BACKEND_URL}/api/students/${s.user_id}/remove`, {}, { withCredentials: true });
      toast.success(`${s.name} removed from the library`);
      fetchStudents();
      onChange?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to remove student');
    }
  };

  const reinstate = async (s) => {
    try {
      const res = await axios.post(`${BACKEND_URL}/api/students/${s.user_id}/reinstate`, {}, { withCredentials: true });
      toast.success(res.data.message);
      fetchStudents();
      onChange?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to reinstate student');
    }
  };

  const filtered = students.filter((s) =>
    `${s.name} ${s.email} ${s.phone || ''} ${s.student_number || ''}`.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="card overflow-hidden">
      <div className="p-5 border-b border-[#E7E2D7] flex flex-col sm:flex-row gap-4 justify-between items-center">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#8C8373]" />
          <input data-testid="student-search-input" value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, mobile or ID..." className="field pl-9" />
        </div>
        <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
          <button data-testid="bulk-reminders-btn" onClick={() => setRemindersOpen(true)} className="btn-outline w-full sm:w-auto">
            <MessageSquare className="w-4 h-4" /> Fee Reminders
          </button>
          <button data-testid="add-student-btn" onClick={() => setAddOpen(true)} className="btn-owner w-full sm:w-auto">
            <Plus className="w-4 h-4" /> Add Student
          </button>
        </div>
      </div>
      {isMobile ? (
        <ul data-testid="student-cards" className="divide-y divide-[#E7E2D7]">
          {filtered.map((s) => (
            <li key={s.user_id} data-testid={`student-card-${s.user_id}`} className={`p-4 ${s.is_active ? '' : 'opacity-60'}`}>
              <div className="flex items-start gap-3">
                <button data-testid={`view-student-${s.user_id}`} onClick={() => setDetailId(s.user_id)} className="flex-1 min-w-0 text-left">
                  <p className="font-semibold text-sm truncate">{s.name}</p>
                  <p className="text-xs font-mono text-[#8C8373] mt-0.5">{s.student_number || '—'} · {s.shift || '—'} · Seat {s.seat_number || '—'}</p>
                  <div className="flex flex-wrap items-center gap-2 mt-1.5">
                    <span className={`text-xs font-mono font-semibold ${s.pending_dues > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>Dues Rs {s.pending_dues ?? 0}</span>
                    <span data-testid={`student-list-fee-${s.user_id}`} className="text-xs font-mono text-[#8C8373]">{s.fee_plan?.type === 'EMI' ? `EMI · Rs ${s.fee_plan.total_fee} total / ${s.fee_plan.installment_count} installments` : s.monthly_fee != null ? `Fee Rs ${s.monthly_fee}` : 'Fee not set'}</span>
                    {s.approval_status !== 'APPROVED' && <span className="badge-info">{s.approval_status}</span>}
                    {s.status === 'SUSPENDED' && <span className="badge-overdue">SUSPENDED</span>}
                  </div>
                </button>
                <StudentContactActions student={s} />
              </div>
              <div className="flex gap-4 mt-3 text-xs">
                <button data-testid={`view-profile-btn-${s.user_id}`} onClick={() => setDetailId(s.user_id)} className="text-[#C2410C] font-semibold">View profile</button>
                {s.is_active && (
                  <>
                    <button data-testid={`deactivate-student-${s.user_id}`} onClick={() => deactivate(s)} className="text-[#8C8373]">Deactivate</button>
                    <button data-testid={`remove-student-${s.user_id}`} onClick={() => removeStudent(s)} className="text-rose-600 inline-flex items-center gap-1"><UserMinus className="w-3.5 h-3.5" /> Remove</button>
                  </>
                )}
                {!s.is_active && ['LEFT', 'REMOVED'].includes(s.approval_status) && (
                  <button data-testid={`reinstate-student-${s.user_id}`} onClick={() => reinstate(s)} className="text-emerald-700 font-semibold">Reinstate</button>
                )}
              </div>
            </li>
          ))}
          {filtered.length === 0 && <li className="p-8 text-center text-sm text-[#8C8373]">No students found.</li>}
        </ul>
      ) : (
      <div className="overflow-x-auto">
        <table className="w-full text-left min-w-[860px]">
          <thead>
            <tr className="th">
              <th className="p-4">Student</th>
              <th className="p-4">Mobile</th>
              <th className="p-4">Shift</th>
              <th className="p-4">Seat</th>
              <th className="p-4">Monthly Fee</th>
              <th className="p-4">Dues</th>
              <th className="p-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((s) => (
              <tr key={s.user_id} data-testid={`student-row-${s.user_id}`} className={`tr ${s.is_active ? '' : 'opacity-60'}`}>
                <td className="p-4">
                  <div className="font-semibold text-sm">{s.name}</div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-xs font-mono text-[#8C8373]">{s.student_number || '—'}</span>
                    {s.approval_status !== 'APPROVED' && <span className="badge-info">{s.approval_status}</span>}
                    {s.status === 'SUSPENDED' && <span className="badge-overdue">SUSPENDED</span>}
                  </div>
                </td>
                <td className="p-4 text-sm text-[#575146]">{s.phone || '—'}</td>
                <td className="p-4 text-sm text-[#575146]">{s.shift || '—'}</td>
                <td className="p-4 text-sm font-mono">{s.seat_number || '—'}</td>
                <td className="p-4 text-sm font-mono" data-testid={`student-table-fee-${s.user_id}`}>{s.fee_plan?.type === 'EMI' ? `EMI · Rs ${s.fee_plan.total_fee} total / ${s.fee_plan.installment_count} installments` : s.monthly_fee != null ? `Rs ${s.monthly_fee}` : 'Not set'}</td>
                <td className={`p-4 text-sm font-mono ${s.pending_dues > 0 ? 'text-rose-700' : 'text-emerald-700'}`}>Rs {s.pending_dues ?? 0}</td>
                <td className="p-4 text-right whitespace-nowrap">
                  <span className="mr-3 align-middle"><StudentContactActions student={s} /></span>
                  <button data-testid={`view-student-${s.user_id}`} onClick={() => setDetailId(s.user_id)}
                    className="text-[#C2410C] hover:text-[#9A3412] text-sm font-semibold">View</button>
                  {s.is_active && (
                    <>
                      <button data-testid={`deactivate-student-${s.user_id}`} onClick={() => deactivate(s)}
                        className="ml-3 text-[#8C8373] hover:text-amber-700 text-sm">Deactivate</button>
                      <button data-testid={`remove-student-${s.user_id}`} onClick={() => removeStudent(s)}
                        className="ml-3 text-rose-600 hover:text-rose-700 text-sm inline-flex items-center gap-1">
                        <UserMinus className="w-3.5 h-3.5" /> Remove
                      </button>
                    </>
                  )}
                  {!s.is_active && ['LEFT', 'REMOVED'].includes(s.approval_status) && (
                    <button data-testid={`reinstate-student-${s.user_id}`} onClick={() => reinstate(s)}
                      className="ml-3 text-emerald-700 hover:text-emerald-800 text-sm font-semibold">
                      Reinstate
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan="7" className="p-8 text-center text-sm text-[#8C8373]">No students found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      )}
      <AddStudentModal isOpen={addOpen} onClose={() => setAddOpen(false)} onCreated={() => { fetchStudents(); onChange?.(); }} />
      {remindersOpen && <BulkFeeReminders students={students} onClose={() => setRemindersOpen(false)} />}
      <StudentDetailModal isOpen={!!detailId} userId={detailId} onClose={() => setDetailId(null)}
        onChanged={() => { fetchStudents(); onChange?.(); }} />
    </div>
  );
};

const FeeLedger = ({ user, onChange }) => {
  const [fees, setFees] = useState([]);
  const [month, setMonth] = useState(localDateValue().slice(0, 7));
  const [showManual, setShowManual] = useState(false);
  const [paying, setPaying] = useState({});
  const tick = useLiveTick();

  const fetchFees = useCallback(async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/fees`, { withCredentials: true });
      setFees(res.data);
    } catch (err) {
      toast.error('Failed to load fees');
    }
  }, []);

  useEffect(() => { fetchFees(); }, [fetchFees, tick]);

  const generate = async () => {
    try {
      const res = await axios.post(`${BACKEND_URL}/api/fees/generate-invoices`, { month, due_day: 5 }, { withCredentials: true });
      toast.success(res.data.created > 0 ? `${res.data.created} invoices created for ${month}` : `No new charges for ${month}; agreed fees are already recorded or no payment is scheduled`);
      fetchFees();
      onChange?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to generate invoices');
    }
  };

  const markPaid = async (fee) => {
    if (paying[fee.fee_id]) return;
    setPaying((current) => ({ ...current, [fee.fee_id]: true }));
    try {
      await axios.post(`${BACKEND_URL}/api/fees/${fee.fee_id}/pay`, { payment_method: 'CASH' }, { withCredentials: true });
      toast.success('Cash payment recorded');
      fetchFees();
      onChange?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to record payment');
    } finally {
      setPaying((current) => ({ ...current, [fee.fee_id]: false }));
    }
  };

  return (
    <div className="card overflow-hidden">
      <div className="p-5 border-b border-[#E7E2D7] flex flex-col sm:flex-row gap-4 justify-between items-center">
        <div><h2 className="text-xl font-serif font-bold">Revenue &amp; Dues</h2><p data-testid="fee-ledger-explanation" className="text-xs text-[#8C8373] mt-1">Actual owner-agreed fees and installment payments. No default charges.</p></div>
        <div className="flex items-center gap-3 flex-wrap">
          <button data-testid="manual-receipt-btn" onClick={() => setShowManual(true)} className="btn-outline">
            <Plus className="w-4 h-4" /> Manual Receipt / Advance
          </button>
          <input data-testid="invoice-month-input" type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="field w-auto" />
          <button data-testid="generate-invoices-btn" onClick={generate} className="btn-student">Generate Invoices</button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="mobile-cards w-full text-left min-w-[760px]">
          <thead>
            <tr className="th">
              <th className="p-4">Student</th>
              <th className="p-4">Month</th>
              <th className="p-4">Amount</th>
              <th className="p-4">Due</th>
              <th className="p-4">Status</th>
              <th className="p-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {fees.map((f) => (
              <tr key={f.fee_id} data-testid={`fee-ledger-row-${f.fee_id}`} className="tr">
                <td data-label="Student" className="p-4">
                  <div>
                    <div className="font-medium text-sm">{f.user_name}</div>
                    <div className="text-xs font-mono text-[#8C8373]">{f.student_number || ''}</div>
                  </div>
                </td>
                <td data-label="Month" className="p-4 text-sm text-[#575146]">
                  <div>{f.month}
                  {f.billing_type === 'EMI' && <div data-testid={`fee-emi-label-${f.fee_id}`} className="text-xs text-[#C2410C] mt-1">EMI {f.installment_number}/{f.installment_count} · Total Rs {Number(f.plan_total).toFixed(2)}</div>}
                  {f.record_type === 'ADVANCE' && <span className="ml-2 badge-pending">Advance</span>}
                  {f.record_type === 'RECEIPT' && <span className="ml-2 text-[10px] font-mono uppercase tracking-wide text-[#8C8373]">Manual</span>}</div>
                </td>
                <td data-testid={`fee-amount-${f.fee_id}`} data-label="Amount" className="p-4 font-mono text-sm">Rs {Number(f.amount).toFixed(2)}</td>
                <td data-label="Due" className="p-4 text-xs text-[#8C8373]">{f.due_date || '—'}</td>
                <td data-label="Status" className="p-4">
                  {f.status === 'PAID' ? (
                    <span className="badge-paid"><CheckCircle className="w-3 h-3" /> Paid</span>
                  ) : (
                    <span className="badge-pending"><Clock className="w-3 h-3" /> Pending</span>
                  )}
                </td>
                <td data-label="Action" className="p-4 text-right">
                  {f.amount <= 0 ? <span data-testid={`fee-no-charge-${f.fee_id}`} className="text-sm text-[#8C8373]">No payment due</span> : f.status === 'PENDING' ? (
                    <button data-testid={`mark-paid-${f.fee_id}`} disabled={paying[f.fee_id]} onClick={() => markPaid(f)}
                      className="text-[#C2410C] hover:text-[#9A3412] text-sm font-semibold">{paying[f.fee_id] ? 'Recording...' : 'Record Cash'}</button>
                  ) : (
                    <button data-testid={`download-receipt-${f.fee_id}`}
                      onClick={() => generateFeeReceipt(f, { name: f.user_name, email: f.user_email, student_number: f.student_number }, user?.library?.name || user?.library_name, user?.library?.logo_path)}
                      className="text-sky-700 hover:text-sky-800 text-sm font-semibold">Download</button>
                  )}
                </td>
              </tr>
            ))}
            {fees.length === 0 && (
              <tr><td colSpan="6" className="p-8 text-center text-sm text-[#8C8373]">No fee records found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {showManual && (
        <ManualFeeModal
          onClose={() => setShowManual(false)}
          onSaved={() => { setShowManual(false); fetchFees(); onChange?.(); }}
        />
      )}
    </div>
  );
};

const ManualFeeModal = ({ onClose, onSaved }) => {
  const [students, setStudents] = useState([]);
  const [saving, setSaving] = useState(false);
  const lastMonth = localDateValue(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1)).slice(0, 7);
  const nextMonth = localDateValue(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1)).slice(0, 7);
  const [form, setForm] = useState({
    user_id: '', record_type: 'RECEIPT', month: lastMonth,
    amount: '', payment_method: 'CASH', mark_paid: true, note: '',
  });

  useEffect(() => {
    (async () => {
      try {
        const res = await axios.get(`${BACKEND_URL}/api/fees/students-mini`, { withCredentials: true });
        setStudents(res.data);
      } catch (err) {
        toast.error('Failed to load students');
      }
    })();
  }, []);

  const pickStudent = (id) => {
    const s = students.find((x) => x.user_id === id);
    setForm((f) => ({ ...f, user_id: id, amount: s?.monthly_fee ?? '' }));
  };

  const changeType = (t) => {
    setForm((f) => ({ ...f, record_type: t, month: t === 'ADVANCE' ? nextMonth : lastMonth }));
  };

  const submit = async () => {
    if (!form.user_id) { toast.error('Select a student'); return; }
    if (!form.amount || parseFloat(form.amount) <= 0) { toast.error('Enter a valid amount'); return; }
    setSaving(true);
    try {
      await axios.post(`${BACKEND_URL}/api/fees/manual`, {
        user_id: form.user_id,
        month: form.month,
        amount: parseFloat(form.amount),
        record_type: form.record_type,
        payment_method: form.payment_method,
        mark_paid: form.mark_paid,
        note: form.note || null,
      }, { withCredentials: true });
      toast.success(form.record_type === 'ADVANCE' ? 'Advance recorded' : 'Receipt recorded');
      onSaved?.();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to record');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div data-testid="manual-fee-modal" className="modal-card max-w-lg">
        <div className="modal-head">
          <h2 className="text-xl font-serif font-bold">Manual Receipt / Advance</h2>
          <button data-testid="manual-fee-close" onClick={onClose} className="text-[#8C8373] hover:text-[#1E1A15]">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button data-testid="manual-type-receipt" onClick={() => changeType('RECEIPT')}
              className={`py-2.5 rounded-lg text-sm font-semibold border transition-colors ${form.record_type === 'RECEIPT' ? 'bg-[#C2410C] text-white border-[#C2410C]' : 'bg-white text-[#575146] border-[#E7E2D7]'}`}>
              Last Month Receipt
            </button>
            <button data-testid="manual-type-advance" onClick={() => changeType('ADVANCE')}
              className={`py-2.5 rounded-lg text-sm font-semibold border transition-colors ${form.record_type === 'ADVANCE' ? 'bg-[#C2410C] text-white border-[#C2410C]' : 'bg-white text-[#575146] border-[#E7E2D7]'}`}>
              Advance Payment
            </button>
          </div>
          <div>
            <label className="lbl">Student</label>
            <select data-testid="manual-student-select" className="field" value={form.user_id} onChange={(e) => pickStudent(e.target.value)}>
              <option value="">Select a student</option>
              {students.filter((s) => s.fee_plan?.type !== 'EMI').map((s) => (
                <option key={s.user_id} value={s.user_id}>{s.name}{s.student_number ? ` · ${s.student_number}` : ''}</option>
              ))}
            </select>
            <p data-testid="manual-fee-emi-note" className="text-xs text-[#8C8373] mt-2">For EMI students, record payment on their scheduled installment in the fee ledger.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="lbl">Month</label>
              <input data-testid="manual-month-input" type="month" className="field" value={form.month} onChange={(e) => setForm({ ...form, month: e.target.value })} />
            </div>
            <div>
              <label className="lbl">Amount (Rs)</label>
              <input data-testid="manual-amount-input" type="number" className="field" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="0" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="lbl">Payment Method</label>
              <select data-testid="manual-method-select" className="field" value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value })}>
                <option value="CASH">Cash</option>
                <option value="ONLINE">Online</option>
              </select>
            </div>
            <div>
              <label className="lbl">Record as Paid</label>
              <select data-testid="manual-markpaid-select" className="field" value={form.mark_paid ? 'yes' : 'no'} onChange={(e) => setForm({ ...form, mark_paid: e.target.value === 'yes' })}>
                <option value="yes">Yes — collected</option>
                <option value="no">No — invoice only</option>
              </select>
            </div>
          </div>
          <div>
            <label className="lbl">Note (optional)</label>
            <input data-testid="manual-note-input" className="field" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="e.g. Paid in cash at desk" />
          </div>
          <p className="text-xs text-[#8C8373]">
            {form.mark_paid
              ? 'This will be added to the Balance Sheet as fee income and reduce the student\u2019s outstanding dues.'
              : 'This creates a pending invoice for the student; it will not affect income until recorded as paid.'}
          </p>
          <button data-testid="manual-fee-submit" onClick={submit} disabled={saving} className="btn-owner w-full py-3">
            {saving ? 'Saving...' : form.record_type === 'ADVANCE' ? 'Record Advance' : 'Record Receipt'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
