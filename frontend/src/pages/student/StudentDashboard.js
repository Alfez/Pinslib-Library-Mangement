import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { QRCodeSVG } from 'qrcode.react';
import StudentLayout from '../../layouts/StudentLayout';
import { QrCode, CheckCircle, Clock, BookOpen, MapPin, ScanLine, LogOut, DoorOpen, MessageSquare, AlertTriangle, LayoutDashboard, Star } from 'lucide-react';
import { MockTestOffer } from '../../components/MockTestOffer';
import { BottomTabBar } from '../../components/BottomTabBar';
import { useIsMobile } from '../../hooks/useIsMobile';
import { useLiveTick } from '../../hooks/useLiveTick';
import { Toaster, toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import ProfileEditModal from '../../components/ProfileEditModal';
import QrScanner from '../../components/QrScanner';
import SupportInbox from '../../components/SupportInbox';
import ComplaintsPanel from '../../components/ComplaintsPanel';
import StudentReviewCard from '../../components/StudentReviewCard';
import LeavePanel from '../../components/LeavePanel';
import AttendanceCalendar from '../../components/AttendanceCalendar';
import { generateFeeReceipt } from '../../lib/pdfGenerator';
import { FeePlanSummary } from '../../components/FeePlanFields';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const StudentDashboard = () => {
  const { user, logout } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [tab, setTab] = useState('overview');
  const isMobile = useIsMobile();
  const tick = useLiveTick();

  const load = useCallback(async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/dashboard/student`, { withCredentials: true });
      setData(res.data);
    } catch (err) {
      toast.error('Failed to load your dashboard');
    }
  }, []);

  useEffect(() => { load(); }, [load, tick]);

  const manualToggle = async (checkingIn) => {
    setLoading(true);
    try {
      const res = await axios.post(`${BACKEND_URL}/api/attendance/check-in`,
        { method: 'MANUAL' }, { withCredentials: true });
      const seatMsg = res.data?.seat_number ? ` · Seat ${res.data.seat_number}` : '';
      toast.success(`Attendance marked${seatMsg}`);
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Attendance failed');
    } finally {
      setLoading(false);
    }
  };

  const checkOut = async () => {
    setLoading(true);
    try {
      await axios.post(`${BACKEND_URL}/api/attendance/check-out`, {}, { withCredentials: true });
      toast.success('Checked out — your seat is released');
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Check out failed');
    } finally {
      setLoading(false);
    }
  };

  const handleScan = async (payload) => {
    setScannerOpen(false);
    setLoading(true);
    try {
      const code = payload.includes('/attend/') ? payload.split('/attend/')[1].split(/[?#]/)[0] : payload;
      const res = await axios.post(`${BACKEND_URL}/api/attendance/mark`, { code }, { withCredentials: true });
      if (res.data?.action === 'CHECK_OUT') {
        toast.success('Checked out via QR — your seat is released');
      } else {
        const seatMsg = res.data?.seat_number ? ` · Seat ${res.data.seat_number}` : '';
        toast.success(`Checked in via QR${seatMsg}`);
      }
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'QR scan failed');
    } finally {
      setLoading(false);
    }
  };

  const leaveLibrary = async () => {
    try {
      const res = await axios.post(`${BACKEND_URL}/api/students/me/leave`, {}, { withCredentials: true });
      toast.success(res.data.message);
      setTimeout(async () => { await logout(); window.location.href = '/login'; }, 2500);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not process your exit request');
    }
  };

  const profile = data?.profile || {};
  const isCheckedIn = data?.is_checked_in;
  const suspended = profile.status === 'SUSPENDED';

  return (
    <StudentLayout onEditProfile={() => setIsProfileModalOpen(true)}>
      {user?.approval_status && !['APPROVED', 'LEFT'].includes(user.approval_status) && (
        <div data-testid="student-pending-banner" className="mb-6 p-5 bg-[#FFF7ED] border border-[#FFEDD5] rounded-2xl">
          <h3 className="font-serif font-bold text-[#9A3412] mb-1">Awaiting owner approval</h3>
          <p className="text-sm text-[#575146]">
            Your registration is with the library owner. Attendance, seat and fees activate once you are approved.
          </p>
        </div>
      )}
      {suspended && (
        <div data-testid="student-suspended-banner" className="mb-6 p-5 bg-rose-50 border border-rose-200 rounded-2xl">
          <h3 className="font-serif font-bold text-rose-800 mb-1">Membership suspended</h3>
          <p className="text-sm text-[#575146]">Attendance and borrowing are paused. Please contact the library desk.</p>
        </div>
      )}

      <BottomTabBar testPrefix="student" accent="#047857" active={tab} onSelect={(id) => { setTab(id); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
        items={[
          { id: 'overview', name: 'My Library', short: 'Home', icon: <LayoutDashboard className="w-4 h-4" /> },
          { id: 'messages', name: 'Messages', icon: <MessageSquare className="w-4 h-4" /> },
          { id: 'complaints', name: 'Complaints', icon: <AlertTriangle className="w-4 h-4" />, badge: data?.complaints?.filter((c) => c.status === 'OPEN').length },
          { id: 'review', name: 'Rate Library', short: 'Rate', icon: <Star className="w-4 h-4" /> },
        ]} />

      <div className="tabbar hidden lg:flex w-fit mb-6">
        <button data-testid="student-tab-overview" onClick={() => setTab('overview')} className={tab === 'overview' ? 'tab-on' : 'tab'}>
          <LayoutDashboard className="w-4 h-4" /> My Library
        </button>
        <button data-testid="student-tab-messages" onClick={() => setTab('messages')} className={tab === 'messages' ? 'tab-on' : 'tab'}>
          <MessageSquare className="w-4 h-4" /> Messages
        </button>
        <button data-testid="student-tab-complaints" onClick={() => setTab('complaints')} className={tab === 'complaints' ? 'tab-on' : 'tab'}>
          <AlertTriangle className="w-4 h-4" /> Complaints
          {data?.complaints?.filter((c) => c.status === 'OPEN').length > 0 && (
            <span className="ml-1 px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">
              {data.complaints.filter((c) => c.status === 'OPEN').length}
            </span>
          )}
        </button>
        <button data-testid="student-tab-review" onClick={() => setTab('review')} className={tab === 'review' ? 'tab-on' : 'tab'}>
          <Star className="w-4 h-4" /> Rate Library
        </button>
      </div>

      {tab === 'review' && <StudentReviewCard libraryName={profile.library_name} />}
      {tab === 'messages' && <SupportInbox role="STUDENT" />}
      {tab === 'complaints' && <ComplaintsPanel role="STUDENT" />}

      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <MockTestOffer />
          <div className="space-y-6 lg:col-span-1">
            <div data-testid="student-id-card" className="card-pad relative overflow-hidden">
              <div className="flex items-center gap-4 mb-5">
                <div className="w-16 h-16 rounded-xl overflow-hidden border border-[#E7E2D7] bg-[#ECFDF5]">
                  {profile.picture ? (
                    <img src={profile.picture} alt="Profile" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-2xl font-bold text-[#047857]">
                      {(profile.name || user?.name || 'S').charAt(0)}
                    </div>
                  )}
                </div>
                <div>
                  <h2 className="text-xl font-serif font-bold">{profile.name || user?.name}</h2>
                  <p className="text-xs font-mono text-[#047857]">{profile.student_number || 'ID pending'}</p>
                  {data?.library && <p className="text-xs text-[#8C8373] mt-1">{data.library.name}</p>}
                </div>
              </div>

              <div className="space-y-1">
                <Row label="Mobile Number" value={profile.phone || '—'} />
                <Row label="Active Shift" value={profile.shift || '—'} />
                <Row label={profile.fee_plan?.type === 'EMI' ? 'Agreed Total Fee' : 'Monthly Fee'} value={profile.fee_plan?.type === 'EMI' ? `Rs ${profile.fee_plan.total_fee}` : profile.monthly_fee != null ? `Rs ${profile.monthly_fee}` : 'Not set by owner yet'} />
                <FeePlanSummary plan={profile.fee_plan} testId="student-emi-plan" />
                <div className="flex justify-between items-center py-2.5 border-b border-[#E7E2D7]/70">
                  <span className="text-sm text-[#8C8373]">Today's Seat</span>
                  <span data-testid="student-seat" className="inline-flex items-center gap-1 text-[#047857] font-semibold text-sm">
                    <MapPin className="w-4 h-4" /> {data?.seat ? data.seat.seat_number : 'Auto-allot on check-in'}
                  </span>
                </div>
                <Row label="Days Attended" value={data?.attendance_days ?? 0} />
              </div>

              <button data-testid="student-edit-profile-btn" onClick={() => setIsProfileModalOpen(true)}
                className="btn-outline w-full mt-5">Edit Profile</button>
            </div>

            <div className="card-pad text-center">
              <div className="w-14 h-14 bg-[#ECFDF5] text-[#047857] rounded-full flex items-center justify-center mx-auto mb-4 border border-emerald-100">
                <QrCode className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-serif font-bold mb-1">Self Attendance</h3>
              <p className="text-sm text-[#575146] mb-5">
                {isCheckedIn
                  ? "You're marked present for today. A seat has been allotted to you."
                  : 'Scan the entrance QR or tap once — a vacant seat is allotted automatically.'}
              </p>

              {!isCheckedIn && !['CHECKED_OUT', 'ABSENT', 'ON_LEAVE'].includes(data?.today_status) && (
                <>
                  <button data-testid="student-scan-qr-btn" onClick={() => setScannerOpen(true)} className="btn-outline w-full mb-3">
                    <ScanLine className="w-4 h-4" /> Scan Library QR
                  </button>
                  <button data-testid="student-checkin-btn" onClick={() => manualToggle(true)} disabled={loading || suspended}
                    className="btn-student w-full py-3">
                    <CheckCircle className="w-5 h-5" /> Mark Attendance
                  </button>
                </>
              )}
              {isCheckedIn && (
                <div data-testid="student-attendance-done" className="p-4 bg-[#ECFDF5] border border-emerald-200 rounded-xl text-sm text-emerald-800">
                  <CheckCircle className="w-5 h-5 inline-block mr-1" /> Attendance marked for today
                  {data?.seat && <div className="mt-1 font-mono text-xs">Seat {data.seat.seat_number}</div>}
                </div>
              )}
              {isCheckedIn && (
                <button data-testid="student-checkout-btn" onClick={checkOut} disabled={loading}
                  className="btn-outline w-full mt-3">
                  <DoorOpen className="w-4 h-4" /> Check Out (or scan the QR again)
                </button>
              )}
              {data?.today_status === 'CHECKED_OUT' && (
                <div data-testid="student-checked-out" className="p-4 bg-sky-50 border border-sky-200 rounded-xl text-sm text-sky-800">
                  Checked out for today at {new Date(data.current_session.check_out_time).toLocaleTimeString()} · seat released
                </div>
              )}
              {data?.today_status === 'ABSENT' && (
                <div data-testid="student-marked-absent" className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-sm text-rose-700">
                  The owner marked you absent today.
                </div>
              )}
              {data?.today_status === 'ON_LEAVE' && (
                <div data-testid="student-on-leave" className="p-4 bg-[#FFF7ED] border border-[#FFEDD5] rounded-xl text-sm text-[#9A3412]">
                  You are on leave today.
                </div>
              )}

              {data?.current_session && (
                <p className="text-xs text-[#8C8373] mt-4 font-mono">
                  In at {new Date(data.current_session.check_in_time).toLocaleTimeString()}
                </p>
              )}
            </div>

            <LeavePanel leaves={data?.leaves} leaveToday={data?.leave_today} onChange={load} />

            <AttendanceCalendar title="My Attendance History" />

            <div data-testid="student-personal-qr" className="card-pad text-center">              <h3 className="text-lg font-serif font-bold mb-1">My ID QR</h3>
              <p className="text-sm text-[#575146] mb-4">Show this at the desk and the librarian can scan you in.</p>
              <div className="inline-block bg-white p-4 rounded-xl border border-[#E7E2D7]">
                {profile.user_id ? (
                  <QRCodeSVG value={`BIBLIO:STU:${profile.user_id}`} size={150} level="M" />
                ) : (
                  <div className="w-[150px] h-[150px] bg-[#F5F0E6] animate-pulse rounded" />
                )}
              </div>
            </div>
          </div>

          <div className="space-y-6 lg:col-span-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <MiniStat label="Pending Amount" value={`Rs ${data?.pending_amount ?? 0}`} tone="text-rose-700" testId="student-pending-amount" />
              <MiniStat label="Months Paid" value={data?.fees_paid_count ?? 0} tone="text-emerald-700" testId="student-months-paid" />
              <MiniStat label="Books With Me" value={data?.issued_books?.length ?? 0} tone="text-sky-700" testId="student-books-count" />
            </div>

            <div className="card-pad">
              <h3 className="text-xl font-serif font-bold mb-5 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#C2410C]" /> My Library Books
              </h3>
              <div className="space-y-3" data-testid="student-books-list">
                {data?.issued_books?.map((b) => {
                  const daysLeft = Math.ceil((new Date(b.due_date) - new Date()) / 86400000);
                  return (
                    <div key={b.issue_id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-[#FBF9F5] rounded-xl border border-[#E7E2D7]">
                      <div>
                        <h4 className="font-semibold">{b.book_title}</h4>
                        <p className="text-sm text-[#8C8373]">{b.book_author}</p>
                      </div>
                      <div className="sm:text-right">
                        <span className={daysLeft < 0 ? 'badge-overdue' : 'badge-pending'}>
                          <Clock className="w-3.5 h-3.5" />
                          {daysLeft < 0 ? `Overdue by ${-daysLeft} days` : `Due in ${daysLeft} days`}
                        </span>
                        <p className="text-xs text-[#8C8373] mt-1">Issued {new Date(b.issued_at).toLocaleDateString()}</p>
                      </div>
                    </div>
                  );
                })}
                {data && data.issued_books.length === 0 && (
                  <p className="text-sm text-[#8C8373] text-center py-6">No books issued to you right now.</p>
                )}
              </div>
            </div>

            <div className="card overflow-hidden">
              <div className="p-5 border-b border-[#E7E2D7]">
                <h3 className="text-xl font-serif font-bold">Fee History &amp; Status</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="mobile-cards w-full text-left min-w-[560px]" data-testid="student-fee-table">
                  <thead>
                    <tr className="th">
                      <th className="p-4">Month</th>
                      <th className="p-4">Amount</th>
                      <th className="p-4">Due Date</th>
                      <th className="p-4">Status</th>
                      <th className="p-4 text-right">Receipt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data?.fees?.map((f) => (
                      <tr key={f.fee_id} data-testid={`student-fee-row-${f.fee_id}`} className="tr">
                        <td data-label="Month" className="p-4 font-medium text-sm"><div>{f.month}{f.billing_type === 'EMI' && <div data-testid={`student-emi-label-${f.fee_id}`} className="text-xs text-[#047857] mt-1">EMI {f.installment_number}/{f.installment_count}</div>}</div></td>
                        <td data-label="Amount" className="p-4 font-mono text-sm">Rs {Number(f.amount).toFixed(2)}</td>
                        <td data-label="Due Date" className="p-4 text-xs text-[#8C8373]">{f.due_date || '—'}</td>
                        <td data-label="Status" className="p-4">
                          <span className={f.status === 'PAID' ? 'badge-paid' : 'badge-pending'}>{f.status}</span>
                        </td>
                        <td data-label="Receipt" className="p-4 text-right">
                          {f.status === 'PAID' ? (
                            <button data-testid={`student-download-receipt-${f.fee_id}`} onClick={() => generateFeeReceipt(f, profile)}
                              className="text-sky-700 hover:text-sky-800 text-sm font-semibold">Download</button>
                          ) : (
                            <span className="badge-pending">{f.amount <= 0 ? 'No payment due' : 'Pay at Desk'}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {data && data.fees.length === 0 && (
                      <tr><td colSpan="5" className="p-8 text-center text-sm text-[#8C8373]">No fee records yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card-pad border-rose-200">
              <h3 className="text-lg font-serif font-bold mb-1 flex items-center gap-2">
                <DoorOpen className="w-5 h-5 text-rose-600" /> Leave this library
              </h3>
              <p className="text-sm text-[#575146] mb-4">
                You can leave once all dues are cleared and every book is returned. Your seat is released immediately.
              </p>
              {data && !data.can_leave && (
                <p data-testid="leave-blocked-note" className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3 mb-4">
                  Pending: Rs {data.pending_amount} in dues and {data.issued_books.length} book(s) to return.
                </p>
              )}
              <button data-testid="student-leave-btn" onClick={leaveLibrary} disabled={!data?.can_leave} className="btn-danger">
                Request to Leave
              </button>
            </div>
          </div>
        </div>
      )}

      <QrScanner isOpen={scannerOpen} onClose={() => setScannerOpen(false)} onScan={handleScan} title="Scan Library QR" />
      <ProfileEditModal isOpen={isProfileModalOpen} onClose={() => { setIsProfileModalOpen(false); load(); }} />
      <Toaster theme="light" position={isMobile ? 'top-center' : 'bottom-right'} />
    </StudentLayout>
  );
};

const Row = ({ label, value }) => (
  <div className="flex justify-between items-center py-2.5 border-b border-[#E7E2D7]/70">
    <span className="text-sm text-[#8C8373]">{label}</span>
    <span className="font-semibold text-sm">{value}</span>
  </div>
);

const MiniStat = ({ label, value, tone, testId }) => (
  <div data-testid={testId} className="card-pad">
    <p className="text-[10px] font-mono uppercase tracking-widest text-[#8C8373] mb-2">{label}</p>
    <p className={`text-2xl font-serif font-bold ${tone}`}>{value}</p>
  </div>
);

export default StudentDashboard;
