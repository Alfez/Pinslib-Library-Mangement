import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { PublicShell, OwnerFeatureGrid, OwnerCta } from '../components/PublicSeoBlocks';
import { useSeo, INDIAN_STATES, stateSlug } from '../lib/seo';

const FAQ = [
  { q: 'What is Pinslib?', a: 'Pinslib is library management software for private study libraries and reading rooms in India. It handles seats, shifts, QR attendance, monthly fees, receipts, books, staff and a student portal.' },
  { q: 'Does Pinslib work on mobile?', a: 'Yes. Pinslib works in any phone browser, and you can install it on your home screen with one tap ("Install the app now") so it opens like an app.' },
  { q: 'How do students join my library?', a: 'Every library gets a unique library code. Students register with the code and you approve them with a shift and monthly fee.' },
  { q: 'Can I record cash fee payments?', a: 'Yes. Record cash or offline payments and advances in the fee ledger and give students printable PDF receipts.' },
  { q: 'Can students find my library on Pinslib?', a: 'Yes. Listed libraries get a public page with fees, timings, facilities, photos, ratings and live seat availability, and appear in the directory for their city and state.' },
];

const faqLd = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
};

export default function SoftwarePage() {
  useSeo({
    title: 'Library Management Software for Study Libraries in India | Pinslib',
    description: 'Run your study library with Pinslib: seat & shift management, QR attendance, fee ledger with PDF receipts, books, staff and a student app. Built for library owners across India.',
    path: '/library-management-software',
    jsonLd: faqLd,
  });

  return (
    <PublicShell testId="software-page">
      <section className="space-y-6 max-w-3xl">
        <p className="text-xs font-mono uppercase tracking-wider text-[#C2410C]">For library owners</p>
        <h1 data-testid="software-title" className="text-4xl sm:text-5xl lg:text-6xl font-serif font-bold leading-[1.05]">Library management software for study libraries in India</h1>
        <p className="text-base md:text-lg text-[#575146] leading-relaxed">Pinslib replaces the register book and spreadsheets in your self-study library or reading room. Manage seats, shifts, attendance, fees and students from one simple console — on your computer or phone.</p>
        <div className="flex flex-col sm:flex-row gap-3">
          <Link data-testid="software-start-btn" to="/login?mode=owner" className="btn-owner px-7 py-3.5">Create your library account <ArrowRight className="w-4 h-4" /></Link>
          <Link to="/study-libraries" className="btn-outline px-7 py-3.5">See libraries by state</Link>
        </div>
      </section>

      <section className="space-y-6">
        <h2 className="text-2xl sm:text-3xl font-serif font-bold">Everything your study library needs</h2>
        <OwnerFeatureGrid />
      </section>

      <section className="space-y-4" data-testid="software-faq">
        <h2 className="text-2xl sm:text-3xl font-serif font-bold">Frequently asked questions</h2>
        {FAQ.map((f) => (
          <details key={f.q} className="card-pad group">
            <summary className="cursor-pointer font-semibold">{f.q}</summary>
            <p className="mt-3 text-sm text-[#575146] leading-relaxed">{f.a}</p>
          </details>
        ))}
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-serif font-bold">Library software in every state</h2>
        <div className="flex flex-wrap gap-2">
          {INDIAN_STATES.map((s) => (
            <Link key={s} to={`/study-libraries/${stateSlug(s)}`} className="badge-neutral hover:border-[#C2410C] hover:text-[#C2410C]">{s}</Link>
          ))}
        </div>
      </section>

      <OwnerCta />
    </PublicShell>
  );
}
