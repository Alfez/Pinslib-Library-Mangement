import React from 'react';

export const localDateValue = (value = new Date()) => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;


export const feePlanPayload = (form) => form.payment_plan === 'EMI'
  ? { payment_plan: 'EMI', total_fee: Number(form.total_fee), installment_count: Number(form.installment_count), first_due_date: form.first_due_date }
  : { payment_plan: 'MONTHLY', monthly_fee: Number(form.monthly_fee) };

export const feePlanError = (form) => {
  if (form.payment_plan === 'EMI') {
    if (!form.total_fee || !Number.isFinite(Number(form.total_fee)) || Number(form.total_fee) <= 0) return 'Enter the agreed total fee';
    if (!Number.isInteger(Number(form.installment_count)) || Number(form.installment_count) < 2 || Number(form.installment_count) > 60) return 'Choose between 2 and 60 weekly installments';
    if (!form.first_due_date || form.first_due_date < form.joining_date) return 'Choose a first due date on or after the joining date';
    if (Math.round(Number(form.total_fee) * 100) < Number(form.installment_count)) return 'Each installment must be at least Rs 0.01';
  } else if (form.monthly_fee === '' || form.monthly_fee == null || !Number.isFinite(Number(form.monthly_fee)) || Number(form.monthly_fee) < 0) {
    return 'Enter the agreed monthly fee (0 for a free membership)';
  }
  return null;
};

export const apiFeeError = (error, fallback) => {
  const detail = error.response?.data?.detail;
  return Array.isArray(detail) ? detail.map((item) => item.msg).join('. ') : typeof detail === 'string' ? detail : fallback;
};

export const FeePlanFields = ({ value, onChange, prefix, feeTestId }) => {
  const emi = value.payment_plan === 'EMI';
  const set = (key) => (event) => onChange({ ...value, [key]: event.target.value });
  const count = Number(value.installment_count);
  const total = Math.round(Number(value.total_fee) * 100);
  const valid = emi && total > 0 && Number.isInteger(count) && count >= 2 && count <= 60 && value.first_due_date && !feePlanError(value);
  const regular = valid ? Math.floor(total / count) : 0;
  const schedule = valid ? Array.from({ length: count }, (_, index) => {
    const [year, month, day] = value.first_due_date.split('-').map(Number);
    const due = new Date(Date.UTC(year, month - 1, day + index * 7)).toISOString().slice(0, 10);
    return { due, amount: (index === count - 1 ? total - regular * index : regular) / 100 };
  }) : [];
  return (
    <div className="space-y-3" data-testid={`${prefix}-fee-plan-fields`}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div><label className="lbl" htmlFor={`${prefix}-plan`}>Payment plan</label>
          <select id={`${prefix}-plan`} data-testid={`${prefix}-plan`} className="field" value={value.payment_plan || 'MONTHLY'} onChange={set('payment_plan')}>
            <option value="MONTHLY">Monthly fee</option><option value="EMI">EMI (equal weekly)</option>
          </select>
        </div>
        <div><label className="lbl" htmlFor={`${prefix}-amount`}>{emi ? 'Agreed total fee (Rs)' : 'Agreed monthly fee (Rs)'}</label>
          <input id={`${prefix}-amount`} data-testid={emi ? `${prefix}-total-fee` : feeTestId || `${prefix}-fee`} type="number" min={emi ? '0.01' : '0'} max="100000000" step="0.01" required className="field" placeholder="Enter agreed amount" value={(emi ? value.total_fee : value.monthly_fee) ?? ''} onChange={set(emi ? 'total_fee' : 'monthly_fee')} />
        </div>
        {emi && <>
          <div><label className="lbl" htmlFor={`${prefix}-count`}>Number of weekly installments</label><input id={`${prefix}-count`} data-testid={`${prefix}-installment-count`} type="number" min="2" max="60" step="1" required className="field" value={value.installment_count ?? ''} onChange={set('installment_count')} placeholder="e.g. 3" /></div>
          <div><label className="lbl" htmlFor={`${prefix}-first-due`}>First weekly EMI due date</label><input id={`${prefix}-first-due`} data-testid={`${prefix}-first-due`} type="date" min={value.joining_date || undefined} required className="field" value={value.first_due_date || ''} onChange={set('first_due_date')} /></div>
        </>}
      </div>
      <p data-testid={`${prefix}-fee-note`} className="text-xs text-[#8C8373]">{emi ? 'The total is split across these weekly payments, with no interest or extra fee. The last installment adjusts for rounding.' : 'Only this owner-agreed fee is billed. Enter 0 for a free membership; no default fee is added.'}</p>
      {valid && <details data-testid={`${prefix}-schedule-preview`} className="rounded-lg border border-[#E7E2D7] bg-[#FBF9F5] p-3">
        <summary data-testid={`${prefix}-schedule-toggle`} className="cursor-pointer text-sm font-semibold">Rs {(regular / 100).toFixed(2)} per week · {count} weekly installments · View schedule</summary>
        <ol className="mt-3 space-y-2 max-h-52 overflow-y-auto">{schedule.map((row, index) => <li data-testid={`${prefix}-preview-${index + 1}`} key={row.due} className="flex justify-between text-xs font-mono"><span>{index + 1}. {row.due}</span><span>Rs {row.amount.toFixed(2)}</span></li>)}</ol>
      </details>}
    </div>
  );
};

export const FeePlanSummary = ({ plan, testId }) => plan?.type === 'EMI' ? (
  <div data-testid={testId} className="rounded-xl border border-[#E7E2D7] bg-[#FBF9F5] p-4 text-sm">
    <p className="font-semibold">Weekly EMI plan · Rs {Number(plan.total_fee).toFixed(2)} total</p>
    <p className="text-[#575146] mt-1">{plan.installment_count} weekly installments from {plan.first_due_date}. No additional fee.</p>
  </div>
) : null;

// payment plan1