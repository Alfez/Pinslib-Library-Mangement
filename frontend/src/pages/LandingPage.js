import React from 'react';
import { ArrowRight, BookOpen, QrCode, Users, IndianRupee, MessageSquare, ShieldCheck, Armchair } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo';
import LibraryDirectory from '../components/LibraryDirectory';
import { PublicFooter } from '../components/PublicFooter';
import { useSeo } from '../lib/seo';

const HERO = 'https://images.unsplash.com/photo-1739918069081-78dddf3240a6?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NDk1NzZ8MHwxfHNlYXJjaHwyfHxwcml2YXRlJTIwbGlicmFyeSUyMHN0dWR5JTIwcm9vbSUyMGJvb2tzJTIwYXJjaGl0ZWN0dXJlJTIwY296eXxlbnwwfHx8fDE3ODg2MjU3NDV8MA&ixlib=rb-4.1.0&q=85';
const READING_ROOM = 'https://images.unsplash.com/photo-1739918075668-fc7844c6d921?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NDk1NzZ8MHwxfHNlYXJjaHwxfHxwcml2YXRlJTIwbGlicmFyeSUyMHN0dWR5JTIwcm9vbSUyMGJvb2tzJTIwYXJjaGl0ZWN0dXJlJTIwY296eXxlbnwwfHx8fDE3ODg2MjU3NDV8MA&ixlib=rb-4.1.0&q=85';

const FEATURES = [
  { title: 'Shift Seat Management', desc: 'Fixed monthly or dynamic shift seats on a visual floor map. Add or remove seats any time.', icon: Armchair },
  { title: 'QR Self Check-in', desc: 'One printed entrance QR. Students scan, land on their own profile and mark attendance.', icon: QrCode },
  { title: 'Cash Fee Ledger', desc: 'Generate monthly invoices, record offline payments and hand out printable PDF receipts.', icon: IndianRupee },
  { title: 'Book Lending Desk', desc: 'Issue books with a return period, track overdues and collect returns at the desk.', icon: BookOpen },
  { title: 'Student Messaging', desc: 'Students raise issues from their portal, you reply and log complaints when needed.', icon: MessageSquare },
  { title: 'Approvals & Access', desc: 'Every joiner needs your library code and your approval before they get a seat.', icon: ShieldCheck },
];

const LandingPage = () => {
  useSeo({
    title: 'Pinslib — Library Management Software for Study Libraries in India',
    description: 'Pinslib is library management software for private study libraries in India: seats, shifts, QR attendance, fees, PDF receipts, books and a student app. Students can find study libraries in every state.',
    path: '/',
  });
  return (
  <div className="min-h-screen bg-[#FBF9F5] text-[#1E1A15]">
    <header className="app-header">
      <div className="flex items-center gap-3">
        <BrandLogo testId="landing-brand-logo" />
        <span data-testid="landing-brand-name" className="text-xl font-serif font-bold tracking-tight">Pinslib</span>
      </div>
      <nav className="flex gap-3 items-center">
        <a href="#directory" className="hidden md:block text-sm font-medium text-[#575146] hover:text-[#C2410C]">Find a Library</a>
        <a href="#features" className="hidden md:block text-sm font-medium text-[#575146] hover:text-[#C2410C]">Features</a>
        <Link to="/library-management-software" className="hidden lg:block text-sm font-medium text-[#575146] hover:text-[#C2410C]">For Owners</Link>
        <Link data-testid="landing-register-btn" to="/login?mode=register" className="btn-outline hidden sm:inline-flex">I have a library code</Link>
        <Link data-testid="landing-login-btn" to="/login" className="btn-owner">Sign In</Link>
      </nav>
    </header>

    <LibraryDirectory />

    <section data-testid="landing-introduction" className="max-w-[1400px] mx-auto px-5 sm:px-8 pt-14 pb-20 grid lg:grid-cols-2 gap-14 items-center">
      <div className="space-y-7">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#ECFDF5] text-emerald-800 text-xs font-semibold border border-emerald-200">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 animate-pulse" />
          Built for private study halls
        </div>
        <h1 className="text-4xl sm:text-5xl lg:text-6xl font-serif font-bold leading-[1.05]">
          Library management software<br />
          <span className="text-[#C2410C]">for study libraries in India</span>
        </h1>
        <p className="text-base md:text-lg text-[#575146] max-w-xl leading-relaxed">
          Seats, shifts, attendance, fees, books and student conversations — one warm, quiet console for the owner and a simple portal for every student.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <Link to="/login" className="btn-owner px-7 py-3.5 text-base">
            Open the Owner Console <ArrowRight className="w-5 h-5" />
          </Link>
          <Link to="/login?mode=register" className="btn-outline px-7 py-3.5 text-base">Join as a Student</Link>
        </div>
        <a href="#directory" data-testid="hero-find-library-link" className="inline-flex items-center gap-2 text-sm font-semibold text-[#C2410C] hover:text-[#9A3412]">
          Browse libraries in your city <ArrowRight className="w-4 h-4" />
        </a>
        <div className="flex flex-wrap gap-6 pt-6 text-sm text-[#575146]">
          <span className="flex items-center gap-2"><Users className="w-4 h-4 text-[#C2410C]" /> Approval-gated joining</span>
          <span className="flex items-center gap-2"><QrCode className="w-4 h-4 text-[#C2410C]" /> One printed entrance QR</span>
        </div>
      </div>

      <div className="relative">
        <div className="rounded-3xl overflow-hidden border border-[#E7E2D7] shadow-[0_24px_60px_rgba(30,26,21,0.12)]">
          <img src={HERO} alt="Private library reading room" className="w-full h-[380px] lg:h-[480px] object-cover" />
        </div>
        <div className="absolute -bottom-6 -left-4 sm:left-6 card p-5 w-[240px]">
          <p className="text-[10px] font-mono uppercase tracking-widest text-[#8C8373]">Live occupancy</p>
          <p className="text-3xl font-serif font-bold mt-1">48%</p>
          <p className="text-xs text-[#8C8373] mt-1">20 of 42 seats in use</p>
        </div>
      </div>
    </section>

    <section id="features" className="bg-[#F5F0E6] border-y border-[#E7E2D7] py-20 px-5 sm:px-8">
      <div className="max-w-[1200px] mx-auto">
        <h2 className="text-3xl sm:text-4xl font-serif font-bold mb-3">Everything the front desk needs</h2>
        <p className="text-[#575146] mb-12 max-w-2xl">No spreadsheets, no register book. Each feature maps to something you already do every day.</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {FEATURES.map((f) => (
            <div key={f.title} className="card-pad hover:-translate-y-0.5 transition-transform">
              <div className="w-11 h-11 rounded-xl bg-[#FFF7ED] border border-[#FFEDD5] flex items-center justify-center mb-4">
                <f.icon className="w-5 h-5 text-[#C2410C]" />
              </div>
              <h3 className="text-lg font-semibold mb-2">{f.title}</h3>
              <p className="text-sm text-[#575146] leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>

    <section className="max-w-[1200px] mx-auto px-5 sm:px-8 py-20 grid lg:grid-cols-2 gap-12 items-center">
      <div className="rounded-3xl overflow-hidden border border-[#E7E2D7] shadow-lg">
        <img src={READING_ROOM} alt="Study hall shelves" className="w-full h-[340px] object-cover" />
      </div>
      <div className="space-y-5">
        <h2 className="text-3xl sm:text-4xl font-serif font-bold">Students join with your code</h2>
        <p className="text-[#575146] leading-relaxed">
          Share your unique library code. Students register, you approve them with a shift and monthly fee, and their profile shows your library name from day one. Leaving is just as clean — only allowed when dues are zero and books are returned.
        </p>
        <Link to="/login?mode=register" className="btn-student">Register with a library code</Link>
      </div>
    </section>

    <PublicFooter testId="landing-footer" />
  </div>
  );
};

export default LandingPage;
