import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Toaster, toast } from 'sonner';
import { CheckCircle, LogOut, MapPin, Clock, ShieldAlert, LogIn, UserPlus } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { MockTestAd } from '../components/MockTestAd';
import { useAuth } from '../context/AuthContext';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const AttendPage = () => {
  const { code } = useParams();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const [info, setInfo] = useState(null);
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    axios.get(`${BACKEND_URL}/api/attendance/verify-code/${code}`)
      .then((res) => setInfo(res.data))
      .catch(() => setInfo({ valid: false }));
  }, [code]);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const res = await axios.get(`${BACKEND_URL}/api/dashboard/student`, { withCredentials: true });
      setData(res.data);
    } catch (err) {
      /* pending users still see their banner */
    }
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const mark = async () => {
    setBusy(true);
    try {
      const res = await axios.post(`${BACKEND_URL}/api/attendance/mark`, { code }, { withCredentials: true });
      toast.success(res.data.action === 'CHECK_IN' ? 'Checked in. Have a productive session!' : 'Checked out. See you soon!');
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not mark attendance');
    } finally {
      setBusy(false);
    }
  };

  const shell = (children) => (
    <div className="min-h-screen bg-[#FBF9F5] flex items-center justify-center p-5">
      <div className="w-full max-w-md">
        <div className="flex items-center gap-3 mb-7 justify-center">
          <BrandLogo testId="attend-brand-logo" />
          <div>
            <h1 className="font-serif font-bold text-lg leading-tight">{info?.library_name || 'Pinslib'}</h1>
            <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#047857]">Entrance Check-in</p>
          </div>
        </div>
        {children}
      </div>
      <Toaster theme="light" position="bottom-center" />
    </div>
  );

  if (!info || authLoading) {
    return shell(<div className="card-pad text-center text-sm text-[#8C8373]">Checking the code...</div>);
  }

  if (!info.valid) {
    return shell(
      <div data-testid="attend-invalid-code" className="card-pad text-center">
        <ShieldAlert className="w-10 h-10 text-rose-600 mx-auto mb-4" />
        <h2 className="text-xl font-serif font-bold mb-2">This QR is no longer active</h2>
        <p className="text-sm text-[#575146]">Ask the library owner for the current entrance QR code.</p>
      </div>
    );
  }

  if (!user) {
    return shell(
      <div className="space-y-4">
        <div data-testid="attend-login-prompt" className="card-pad space-y-4">
          <div className="text-center">
            <div className="inline-flex items-center justify-center h-12 w-12 rounded-2xl bg-[#ECFDF5] text-[#047857] mb-3">
              <UserPlus className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-serif font-bold">Welcome to {info.library_name}</h2>
            <p className="text-sm text-[#575146] mt-1">
              You scanned this library's attendance QR. Sign in to check in, or register as a new student here.
            </p>
            <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-[#047857]/20 bg-[#ECFDF5] px-3 py-1 text-[11px] font-mono uppercase tracking-wider text-[#047857]">
              Library code <span className="font-bold tracking-[0.15em]">{info.library_code}</span>
            </div>
          </div>
          <button data-testid="attend-register-btn"
            onClick={() => navigate(`/login?mode=register&code=${info.library_code}&next=/attend/${code}`)}
            className="btn-student w-full py-3 inline-flex items-center justify-center gap-2">
            <UserPlus className="w-4 h-4" /> Register with this library
          </button>
          <button data-testid="attend-login-btn"
            onClick={() => navigate(`/login?next=/attend/${code}`)}
            className="btn-outline w-full py-3 inline-flex items-center justify-center gap-2">
            <LogIn className="w-4 h-4" /> Already a member? Sign in
          </button>
        </div>
        <MockTestAd />
      </div>
    );
  }

  if (user.role === 'STUDENT' && user.approval_status !== 'APPROVED') {
    return shell(
      <div data-testid="attend-pending-approval" className="card-pad text-center">
        <Clock className="w-10 h-10 text-[#C2410C] mx-auto mb-4" />
        <h2 className="text-xl font-serif font-bold mb-2">Awaiting owner approval</h2>
        <p className="text-sm text-[#575146] mb-5">
          {user.name}, your registration is with the library owner. Once approved you can mark attendance here.
        </p>
        <button onClick={() => navigate('/student')} className="btn-outline w-full">Go to my portal</button>
      </div>
    );
  }

  const profile = data?.profile || user;
  const isIn = data?.is_checked_in;

  return shell(
    <div className="space-y-4">
    <div data-testid="attend-profile-card" className="card-pad space-y-6">
      <div className="flex items-center gap-4">
        <div className="w-14 h-14 rounded-xl overflow-hidden bg-[#ECFDF5] flex items-center justify-center text-2xl font-bold text-[#047857] border border-emerald-100">
          {profile.picture ? <img src={profile.picture} alt="" className="w-full h-full object-cover" /> : (profile.name || 'S').charAt(0)}
        </div>
        <div>
          <h2 className="text-xl font-serif font-bold">{profile.name}</h2>
          <p className="text-xs font-mono text-[#047857]">{profile.student_number || 'ID pending'}</p>
        </div>
      </div>

      <div className="space-y-1 text-sm">
        <div className="flex justify-between py-2.5 border-b border-[#E7E2D7]/70">
          <span className="text-[#8C8373]">Shift</span><span className="font-semibold">{profile.shift || '—'}</span>
        </div>
        <div className="flex justify-between py-2.5 border-b border-[#E7E2D7]/70">
          <span className="text-[#8C8373]">Seat</span>
          <span className="inline-flex items-center gap-1 text-[#047857] font-semibold">
            <MapPin className="w-4 h-4" /> {data?.seat ? data.seat.seat_number : 'Not assigned'}
          </span>
        </div>
        <div className="flex justify-between py-2.5 border-b border-[#E7E2D7]/70">
          <span className="text-[#8C8373]">Pending dues</span>
          <span className={data?.pending_amount ? 'text-rose-700 font-semibold' : 'text-emerald-700 font-semibold'}>Rs {data?.pending_amount ?? 0}</span>
        </div>
        <div className="flex justify-between py-2.5">
          <span className="text-[#8C8373]">Status right now</span>
          <span className="font-semibold">{isIn ? 'Inside library' : 'Not checked in'}</span>
        </div>
      </div>

      <button data-testid="attend-mark-btn" onClick={mark} disabled={busy}
        className={isIn ? 'btn w-full py-4 text-base bg-rose-600 text-white hover:bg-rose-700' : 'btn-student w-full py-4 text-base'}>
        {isIn ? <><LogOut className="w-5 h-5" /> Check Out</> : <><CheckCircle className="w-5 h-5" /> Check In</>}
      </button>

      <button onClick={() => navigate('/student')} className="w-full text-sm text-[#8C8373] hover:text-[#1E1A15]">
        Open my full portal
      </button>
    </div>
    <MockTestAd />
    </div>
  );
};

export default AttendPage;
