import React from 'react';
import { Check, ClipboardCheck, Clock, ExternalLink, Gift, ListChecks, ShieldCheck } from 'lucide-react';

const MOCKTEST_SITE = 'https://mocktest.pinslib.in/';
const features = [
  { id: 'free-trial', Icon: Gift, text: '2-day free trial' },
  { id: 'daily', Icon: Clock, text: 'One timed mock test every day' },
  { id: 'ad-free', Icon: ShieldCheck, text: 'Ad-free practice' },
  { id: 'scoring', Icon: Check, text: 'Instant scoring' },
  { id: 'review', Icon: ListChecks, text: 'Full answer review' },
];

export const MockTestOffer = () => (
  <section data-testid="mocktest-promo-card" aria-labelledby="mocktest-promo-heading"
    className="lg:col-span-3 rounded-2xl border border-[#047857]/20 bg-gradient-to-br from-[#ECFDF5] via-white to-[#FFF7ED] p-5 sm:p-6 shadow-[0_2px_12px_rgba(4,120,87,0.06)]">
    <div className="flex flex-col md:flex-row md:items-center gap-6 md:gap-10">
      <div className="flex-1 min-w-0">
        <span data-testid="mocktest-promo-badge" className="inline-flex items-center gap-1.5 rounded-full bg-[#047857] px-3 py-1 text-[10px] font-mono font-bold uppercase tracking-wider text-white"><ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" /> Pinslib Mock Tests</span>
        <h2 id="mocktest-promo-heading" data-testid="mocktest-promo-title" className="mt-3 font-serif text-base md:text-lg font-bold text-[#1E1A15]">One mock test a day. A step closer to exam day.</h2>
        <p data-testid="mocktest-promo-description" className="mt-1 text-sm text-[#575146]">Turn your study time into exam-ready practice.</p>
        <ul data-testid="mocktest-promo-features" className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-sm text-[#575146]">
          {features.map(({ id, Icon, text }) => <li key={id} data-testid={`mocktest-feature-${id}`} className="flex items-center gap-2"><Icon className="h-4 w-4 shrink-0 text-[#047857]" aria-hidden="true" /> {text}</li>)}
        </ul>
      </div>
      <div className="md:w-72 md:shrink-0 border-t md:border-t-0 md:border-l border-[#047857]/15 pt-5 md:pt-0 md:pl-6">
        <p data-testid="mocktest-promo-price" className="text-[#047857]"><span className="font-serif text-4xl font-bold">₹500</span><span className="ml-1 text-sm">/ year</span></p>
        <p data-testid="mocktest-promo-trial" className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#FFF7ED] border border-[#C2410C]/30 px-3 py-1 text-xs font-semibold text-[#C2410C]"><Gift className="h-3.5 w-3.5" aria-hidden="true" /> First 2 days free</p>
        <p data-testid="mocktest-promo-billing-note" className="mt-1 text-xs leading-relaxed text-[#575146]">Full year of daily mock tests. Separate from your library fees.</p>
        <a data-testid="mocktest-promo-cta" href={MOCKTEST_SITE} target="_blank" rel="noopener noreferrer" aria-describedby="mocktest-promo-external-note"
          className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#047857] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#065F46] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#047857] focus-visible:ring-offset-2">
          Go to Mock Tests <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
        </a>
        <p id="mocktest-promo-external-note" data-testid="mocktest-promo-external-note" className="mt-2 text-xs leading-relaxed text-[#575146]">Opens the mock-test website in a new tab. Sign up and subscribe there.</p>
      </div>
    </div>
  </section>
);
