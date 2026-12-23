import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { UserCheck, X } from 'lucide-react';
import CreditHistory from './CreditHistory';
import { useLiveTick } from '../hooks/useLiveTick';
import { FeePlanFields, feePlanPayload, feePlanError, apiFeeError, localDateValue } from './FeePlanFields';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const PendingApprovals = ({ onChange, onCount, showEmpty = false }) => {
  const [pending, setPending] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [saving, setSaving] = useState({});
  const tick = useLiveTick();

  const load = useCallback(async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/students/pending`, { withCredentials: true });
      setPending(res.data);
      onCount?.(res.data.length);
      setDrafts((current) => Object.fromEntries(res.data.map((s) => [s.user_id, current[s.user_id] || {
        shift: s.shift || 'Morning',
        monthly_fee: '', payment_plan: 'MONTHLY', total_fee: '', installment_count: '', first_due_date: '',
        joining_date: localDateValue(),
      }])));
    } catch (err) {
      /* suspended owners get 402 here, overlay handles it */
    }
  }, [onCount]);

  useEffect(() => { load(); }, [load, tick]);

  const approve = async (s) => {
    const draft = drafts[s.user_id];
    if (!draft?.joining_date) {
      toast.error('Set a joining date before approving');
      return;
    }
    const error = feePlanError(draft);
    if (error) { toast.error(error); return; }
    setSaving((current) => ({ ...current, [s.user_id]: true }));
    try {
      await axios.post(`${BACKEND_URL}/api/students/${s.user_id}/approve`, {
        shift: draft.shift, joining_date: draft.joining_date, ...feePlanPayload(draft),
      }, { withCredentials: true });
      toast.success(`${s.name} approved — fee ledger updated`);
      load();
      onChange?.();
    } catch (err) {
      toast.error(apiFeeError(err, 'Approval failed'));
    } finally {
      setSaving((current) => ({ ...current, [s.user_id]: false }));
    }
  };

  const reject = async (s) => {
    try {
      await axios.post(`${BACKEND_URL}/api/students/${s.user_id}/reject`, {}, { withCredentials: true });
      toast.success(`${s.name} rejected`);
      load();
      onChange?.();
    } catch (err) {
      toast.error('Rejection failed');
    }
  };

  if (pending.length === 0) {
    return showEmpty ? <div data-testid="approvals-empty" className="card-pad text-center text-sm text-[#8C8373]">No students are waiting for approval.</div> : null;
  }

  return (
    <div data-testid="pending-approvals" className="bg-[#FFF7ED] border border-[#FFEDD5] rounded-2xl p-6">
      <h3 className="text-lg font-serif font-bold text-[#9A3412] mb-1 flex items-center gap-2">
        <UserCheck className="w-5 h-5" /> Pending Approvals ({pending.length})
      </h3>
      <p className="text-sm text-[#575146] mb-5">Set each student's agreed fee or EMI plan before approving. Their actual charges will appear in the fee ledger.</p>
      <div className="space-y-3">
        {pending.map((s) => (
          <div key={s.user_id} data-testid={`pending-row-${s.user_id}`} className="card p-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center gap-3">
              <div className="flex-1">
                <p className="font-semibold text-sm">{s.name}</p>
                <p className="text-xs text-[#8C8373]">{s.email} · {s.phone || 'no mobile'}</p>
              </div>
              <div>
                <label className="text-[10px] font-mono uppercase text-[#8C8373]">Shift</label>
                <select data-testid={`pending-shift-${s.user_id}`} className="field sm:w-36"
                  value={drafts[s.user_id]?.shift || 'Morning'}
                  onChange={(e) => setDrafts({ ...drafts, [s.user_id]: { ...drafts[s.user_id], shift: e.target.value } })}>
                  <option>Morning</option><option>Evening</option><option>Full Day</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] font-mono uppercase text-[#8C8373]">Joining Date</label>
                <input data-testid={`pending-joining-${s.user_id}`} type="date" className="field sm:w-40"
                  value={drafts[s.user_id]?.joining_date || ''}
                  onChange={(e) => setDrafts({ ...drafts, [s.user_id]: { ...drafts[s.user_id], joining_date: e.target.value } })} />
              </div>
            </div>
            <FeePlanFields prefix={`pending-${s.user_id}`} feeTestId={`pending-fee-${s.user_id}`} value={drafts[s.user_id] || {}}
              onChange={(value) => setDrafts((current) => ({ ...current, [s.user_id]: value }))} />
            <div className="flex gap-2">
              <button data-testid={`approve-btn-${s.user_id}`} disabled={saving[s.user_id]} onClick={() => approve(s)} className="btn-student">{saving[s.user_id] ? 'Approving...' : 'Approve & set fees'}</button>
              <button data-testid={`reject-btn-${s.user_id}`} disabled={saving[s.user_id]} onClick={() => reject(s)} className="btn-outline px-3" aria-label={`Reject ${s.name}`}><X className="w-4 h-4" /> Reject</button>
            </div>
            <CreditHistory userId={s.user_id} />
          </div>
        ))}
      </div>
    </div>
  );
};

export default PendingApprovals;
