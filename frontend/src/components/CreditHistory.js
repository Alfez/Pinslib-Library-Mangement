import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { History, AlertTriangle, CheckCircle } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const CreditHistory = ({ userId }) => {
  const [data, setData] = useState(null);

  useEffect(() => {
    axios.get(`${BACKEND_URL}/api/students/${userId}/credit-history`, { withCredentials: true })
      .then((r) => setData(r.data))
      .catch(() => setData(null));
  }, [userId]);

  if (!data) return null;

  if (data.matched_records === 0) {
    return (
      <div data-testid="credit-history-none" className="p-3 rounded-xl bg-[#F5F0E6] border border-[#E7E2D7] text-xs text-[#575146]">
        <History className="w-3.5 h-3.5 inline mr-1" /> No record of this student at any other library registered with us.
      </div>
    );
  }

  return (
    <div className="space-y-2" data-testid="credit-history">
      <div className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
        data.is_defaulter ? 'bg-rose-50 border-rose-200 text-rose-700' : 'bg-[#ECFDF5] border-emerald-200 text-emerald-800'}`}>
        {data.is_defaulter
          ? <><AlertTriangle className="w-4 h-4" /> Left Rs {data.total_outstanding_elsewhere.toLocaleString()} unpaid at a previous library</>
          : <><CheckCircle className="w-4 h-4" /> Clean payment record at {data.matched_records} previous librar{data.matched_records === 1 ? 'y' : 'ies'}</>}
      </div>
      {(data.libraries || []).map((lib, i) => (
        <div key={i} className="p-3 rounded-xl bg-white border border-[#E7E2D7] text-xs space-y-1">
          <p className="font-semibold text-sm">{lib.library_name}{lib.library_city ? ` · ${lib.library_city}` : ''}</p>
          <p className="text-[#575146]">
            {lib.months_paid} month(s) paid (Rs {lib.total_paid.toLocaleString()}) · {lib.months_unpaid} unpaid
            {lib.outstanding > 0 && <span className="text-rose-700 font-semibold"> · Rs {lib.outstanding.toLocaleString()} outstanding</span>}
          </p>
          {lib.last_payment && (
            <p className="text-[#8C8373]">Last payment: {lib.last_payment.month} · Rs {lib.last_payment.amount} · receipt {lib.last_payment.receipt_number || '—'}</p>
          )}
          {lib.unpaid_months?.length > 0 && (
            <p className="text-[#8C8373]">Unpaid months: {lib.unpaid_months.join(', ')}</p>
          )}
          <p className="text-[#8C8373]">Membership: {lib.membership_status}{lib.joining_date ? ` · joined ${lib.joining_date}` : ''}</p>
        </div>
      ))}
    </div>
  );
};

export default CreditHistory;
