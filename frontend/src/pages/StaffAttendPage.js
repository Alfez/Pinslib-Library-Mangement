import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { CheckCircle, LogOut, AlertTriangle, Building2 } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const StaffAttendPage = () => {
  const { code } = useParams();
  const [loading, setLoading] = useState(true);
  const [staff, setStaff] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const r = await axios.get(`${BACKEND_URL}/api/staff/scan/${code}`);
        if (!r.data.valid) { setError('This QR code is not valid.'); }
        else { setStaff(r.data); }
      } catch (err) { setError('Could not load staff details.'); }
      setLoading(false);
    })();
  }, [code]);

  const scan = async () => {
    setLoading(true);
    try {
      const r = await axios.post(`${BACKEND_URL}/api/staff/scan`, { code });
      setResult(r.data);
    } catch (err) { setError(err.response?.data?.detail || 'Scan failed'); }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-[#FBF9F5] flex items-center justify-center p-4">
      <div className="max-w-md w-full card p-8 text-center" data-testid="staff-attend-page">
        <BrandLogo testId="staff-attend-brand-logo" className="w-14 h-14 mx-auto mb-4" />
        <h1 className="text-2xl font-serif font-bold">Staff Attendance</h1>
        {loading && <p className="text-sm text-[#8C8373] mt-4">Loading...</p>}

        {error && !staff && (
          <div className="mt-6 p-4 bg-rose-50 border border-rose-200 rounded-xl" data-testid="staff-attend-error">
            <AlertTriangle className="w-6 h-6 text-rose-600 mx-auto mb-2" />
            <p className="text-sm text-rose-700">{error}</p>
          </div>
        )}

        {staff && !result && (
          <>
            <div className="mt-6 p-4 bg-[#FFF7ED] border border-[#FFEDD5] rounded-xl text-left">
              <p className="text-xs font-mono uppercase text-[#8C8373] mb-1">Hello,</p>
              <p className="text-xl font-serif font-bold">{staff.staff_name}</p>
              <p className="text-xs text-[#575146] mt-1">{staff.staff_role}</p>
              <div className="mt-3 flex items-center gap-2 text-xs text-[#575146]">
                <Building2 className="w-4 h-4 text-[#C2410C]" /> {staff.library_name}
              </div>
              {staff.today && (
                <p className="mt-3 text-xs font-mono text-[#8C8373]">
                  Today: <span className="font-bold">{staff.today.status}</span> · In {staff.today.check_in_time ? new Date(staff.today.check_in_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                </p>
              )}
            </div>
            <button data-testid="staff-scan-mark" onClick={scan} disabled={loading}
              className="btn-platform w-full mt-6 py-3.5 text-base">
              {staff.today?.status === 'PRESENT' ? (
                <><LogOut className="w-5 h-5" /> Check Out</>
              ) : (
                <><CheckCircle className="w-5 h-5" /> Check In</>
              )}
            </button>
            {error && <p className="mt-3 text-xs text-rose-600">{error}</p>}
          </>
        )}

        {result && (
          <div className="mt-6 p-6 bg-emerald-50 border border-emerald-200 rounded-xl" data-testid="staff-attend-result">
            <CheckCircle className="w-10 h-10 text-emerald-700 mx-auto mb-3" />
            <p className="text-lg font-serif font-bold text-emerald-900">
              {result.action === 'CHECK_IN' ? 'Checked In' : 'Checked Out'}
            </p>
            <p className="text-sm text-emerald-800 mt-1">{result.staff_name}</p>
            <p className="text-xs font-mono text-emerald-700 mt-2">
              {new Date().toLocaleString()}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default StaffAttendPage;
