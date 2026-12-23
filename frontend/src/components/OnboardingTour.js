import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { HelpCircle, X, ArrowRight, ArrowLeft, Library, Users, UserCheck, IndianRupee, QrCode, MessageCircle, Smartphone, BookOpen, CalendarCheck, Globe, MessageSquare, Star, ScanLine, Receipt, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const OWNER_STEPS = [
  { icon: Sparkles, title: 'Welcome to Pinslib', text: 'This short tour shows how to run your study library here. You can open it again anytime from the ? button at the top.' },
  { icon: Globe, title: '1. Complete your library profile', text: 'Open More → Library Profile. Add address, city, state, timings, fees, facilities and photos. This creates your public page so students can find you on Google.' },
  { icon: Library, title: '2. Create your seats', text: 'In Seats, enter how many seats you have and tap Add Seats. Seats work for Morning, Evening and Full Day shifts.' },
  { icon: Users, title: '3. Add students', text: 'In Students, tap Add Student — or share your library code so students register themselves. A mobile number is required for every student.' },
  { icon: UserCheck, title: '4. Approve new students', text: 'Self-registered students appear in Approvals. Set their shift, monthly fee and joining date, then approve.' },
  { icon: QrCode, title: '5. QR attendance', text: 'Open More → QR Attendance and print the QR. Students scan it at the door to check in and out. See who is inside in Day Register.' },
  { icon: IndianRupee, title: '6. Fees and receipts', text: 'In Fees, generate monthly invoices, mark payments as paid or record cash/advance with Manual Receipt, and download PDF receipts.' },
  { icon: MessageCircle, title: '7. WhatsApp reminders', text: 'Each student has Call and WhatsApp buttons. Use Students → Fee Reminders to send the ready-made fee message to everyone with dues, one by one.' },
  { icon: BookOpen, title: '8. Books, staff and more', text: 'Under More you will find Books, Staff (add managers with limited access), Balance Sheet, Messages, Complaints and Billing & Support.' },
  { icon: Smartphone, title: 'Add Pinslib to your home screen', text: 'Tap "Install the app now" in the popup, or the phone icon at the top, to put Pinslib on your home screen and open it like an app.' },
];

const STUDENT_STEPS = [
  { icon: Sparkles, title: 'Welcome to Pinslib', text: 'This short tour shows what you can do in your student portal. Open it again anytime from the ? button at the top.' },
  { icon: UserCheck, title: '1. Wait for approval', text: 'After you register with your library code, the owner approves you and assigns your shift and fee. You get a notification when it is done.' },
  { icon: ScanLine, title: '2. Check in with QR', text: 'At the library door, scan the QR code with your phone camera to check in, and scan again when you leave.' },
  { icon: CalendarCheck, title: '3. Your seat and attendance', text: 'Home shows your seat, shift and a calendar of every day you studied.' },
  { icon: Receipt, title: '4. Fees and receipts', text: 'See your pending fees and months paid. Download PDF receipts for paid months.' },
  { icon: BookOpen, title: '5. Books', text: 'Books you borrowed from the library are listed with their due dates.' },
  { icon: MessageSquare, title: '6. Messages and complaints', text: 'Use Messages to talk to your library. Complaints shows any complaints logged by the library.' },
  { icon: Star, title: '7. Rate your library', text: 'Use Rate to give your library a rating and review — it helps other students choose.' },
  { icon: Smartphone, title: 'Add Pinslib to your home screen', text: 'Tap "Install the app now" in the popup, or the phone icon at the top, to check in and see fees faster from your home screen.' },
];

const seenKey = (user) => `pinslib_tour_done_${user.user_id}`;

export const OnboardingTour = ({ accent = '#C2410C' }) => {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const isOwner = ['ADMIN', 'STAFF'].includes(user?.role);
  const steps = isOwner ? OWNER_STEPS : STUDENT_STEPS;

  useEffect(() => {
    if (user && user.phone && !localStorage.getItem(seenKey(user))) setOpen(true);
  }, [user]);

  const close = () => {
    if (user) localStorage.setItem(seenKey(user), '1');
    setOpen(false);
    setStep(0);
  };

  const s = steps[step];
  const last = step === steps.length - 1;

  return (
    <>
      <button data-testid="tour-open-btn" onClick={() => { setStep(0); setOpen(true); }} title="How to use Pinslib"
        className="p-2 text-[#8C8373] hover:text-[#1E1A15] transition-colors" aria-label="Help tour">
        <HelpCircle className="w-5 h-5" />
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-[150] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#1E1A15]/50 backdrop-blur-sm">
          <div data-testid="tour-modal" className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-[#E7E2D7] shadow-2xl p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
            <div className="flex items-center justify-between mb-5">
              <span data-testid="tour-progress" className="text-[10px] font-mono uppercase tracking-widest text-[#8C8373]">Step {step + 1} of {steps.length}</span>
              <button data-testid="tour-skip" onClick={close} className="text-xs text-[#8C8373] hover:text-[#1E1A15] inline-flex items-center gap-1">Skip <X className="w-3.5 h-3.5" /></button>
            </div>
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4" style={{ background: `${accent}14` }}>
              <s.icon className="w-7 h-7" style={{ color: accent }} />
            </div>
            <h2 data-testid="tour-title" className="text-2xl font-serif font-bold">{s.title}</h2>
            <p data-testid="tour-text" className="mt-2 text-sm text-[#575146] leading-relaxed min-h-[84px]">{s.text}</p>
            <div className="flex gap-1.5 my-5">
              {steps.map((_, i) => (
                <span key={i} className="h-1.5 rounded-full transition-all" style={{ width: i === step ? 24 : 8, background: i <= step ? accent : '#E7E2D7' }} />
              ))}
            </div>
            <div className="flex gap-3">
              {step > 0 && (
                <button data-testid="tour-back" onClick={() => setStep(step - 1)} className="btn-outline flex-1 py-3"><ArrowLeft className="w-4 h-4" /> Back</button>
              )}
              <button data-testid={last ? 'tour-finish' : 'tour-next'} onClick={() => (last ? close() : setStep(step + 1))}
                className="flex-1 py-3 rounded-xl text-white font-semibold inline-flex items-center justify-center gap-2" style={{ background: accent }}>
                {last ? 'Get started' : <>Next <ArrowRight className="w-4 h-4" /></>}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
};
