import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Armchair, QrCode, IndianRupee, BookOpen, Users, Smartphone, BookKey, MessageSquare } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { PublicFooter } from './PublicFooter';

export const PublicHeader = ({ testId = 'public' }) => (
  <header className="app-header">
    <Link data-testid={`${testId}-home-link`} to="/" className="flex items-center gap-3">
      <BrandLogo />
      <span className="text-xl font-serif font-bold tracking-tight">Pinslib</span>
    </Link>
    <nav className="flex gap-3 items-center">
      <Link to="/study-libraries" className="hidden md:block text-sm font-medium text-[#575146] hover:text-[#C2410C]">Libraries by State</Link>
      <Link to="/library-management-software" className="hidden md:block text-sm font-medium text-[#575146] hover:text-[#C2410C]">For Owners</Link>
      <Link data-testid={`${testId}-signin`} to="/login" className="btn-owner">Sign In</Link>
    </nav>
  </header>
);

export const OWNER_FEATURES = [
  { title: 'Seat & shift management', desc: 'Visual floor map for Morning, Evening and Full Day shifts. See free seats live.', icon: Armchair },
  { title: 'QR attendance', desc: 'One printed QR at the entrance. Students check in and out from their phones.', icon: QrCode },
  { title: 'Fee ledger & PDF receipts', desc: 'Monthly fees, dues, advances and cash payments with printable receipts.', icon: IndianRupee },
  { title: 'Balance sheet', desc: 'Track income and expenses of your library in one financial ledger.', icon: BookKey },
  { title: 'Book lending', desc: 'Issue and return books, with overdue tracking.', icon: BookOpen },
  { title: 'Staff & roles', desc: 'Add managers and staff with limited access and payroll records.', icon: Users },
  { title: 'Student portal', desc: 'Students see their seat, attendance, fees and books, and message you.', icon: MessageSquare },
  { title: 'Works like an app', desc: 'Install Pinslib on any phone home screen in one tap — same account, no download.', icon: Smartphone },
];

export const OwnerFeatureGrid = () => (
  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
    {OWNER_FEATURES.map((f) => (
      <div key={f.title} className="card-pad">
        <f.icon className="w-5 h-5 text-[#C2410C] mb-3" aria-hidden="true" />
        <h3 className="font-semibold mb-1">{f.title}</h3>
        <p className="text-sm text-[#575146] leading-relaxed">{f.desc}</p>
      </div>
    ))}
  </div>
);

export const OwnerCta = ({ place = 'India' }) => (
  <div className="rounded-3xl bg-[#1E1A15] text-white p-8 sm:p-10 flex flex-col md:flex-row md:items-center gap-6 justify-between">
    <div>
      <h2 className="text-2xl sm:text-3xl font-serif font-bold">Own a study library in {place}?</h2>
      <p className="text-sm text-white/70 mt-2 max-w-xl">Create your library account, list it on Pinslib and manage seats, attendance and fees from your phone.</p>
    </div>
    <Link data-testid="owner-cta-register" to="/login?mode=owner" className="btn-owner shrink-0">Create library account <ArrowRight className="w-4 h-4" /></Link>
  </div>
);

export const PublicShell = ({ children, testId }) => (
  <div className="min-h-screen bg-[#FBF9F5] text-[#1E1A15]" data-testid={testId}>
    <PublicHeader testId={testId} />
    <main className="max-w-[1200px] mx-auto px-5 sm:px-8 py-12 sm:py-16 space-y-14">{children}</main>
    <PublicFooter testId={`${testId}-footer`} />
  </div>
);
