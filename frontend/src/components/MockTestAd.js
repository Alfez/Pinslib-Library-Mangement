import React from 'react';
import { ClipboardCheck, ExternalLink, Gift } from 'lucide-react';

const MOCKTEST_SITE = 'https://mocktest.pinslib.in/';

// Compact mock-test promo without any pricing — used on the attendance
// check-in screen so every student who scans sees it.
export const MockTestAd = () => (
  <a data-testid="mocktest-ad" href={MOCKTEST_SITE} target="_blank" rel="noopener noreferrer"
    className="block rounded-2xl border border-[#047857]/20 bg-gradient-to-br from-[#ECFDF5] via-white to-[#FFF7ED] p-4 shadow-[0_2px_12px_rgba(4,120,87,0.06)] transition-shadow hover:shadow-[0_4px_18px_rgba(4,120,87,0.12)]">
    <div className="flex items-center gap-3">
      <div className="h-11 w-11 rounded-xl bg-[#047857] text-white flex items-center justify-center shrink-0">
        <ClipboardCheck className="h-5 w-5" />
      </div>
      <div className="flex-1 min-w-0">
        <p data-testid="mocktest-ad-title" className="font-serif text-base font-bold text-[#1E1A15] leading-tight">Pinslib Mock Tests</p>
        <p className="text-xs text-[#575146] mt-0.5">One timed mock test a day — practise like exam day.</p>
      </div>
      <ExternalLink className="h-4 w-4 text-[#047857] shrink-0" aria-hidden="true" />
    </div>
    <p data-testid="mocktest-ad-trial" className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#FFF7ED] border border-[#C2410C]/30 px-2.5 py-1 text-[11px] font-semibold text-[#C2410C]">
      <Gift className="h-3.5 w-3.5" aria-hidden="true" /> 2 days free trial
    </p>
  </a>
);

export default MockTestAd;
