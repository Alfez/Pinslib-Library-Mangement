import React from 'react';
import { Link, useParams, Navigate } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import LibraryDirectory from '../components/LibraryDirectory';
import { PublicShell, OwnerFeatureGrid, OwnerCta } from '../components/PublicSeoBlocks';
import { useSeo, INDIAN_STATES, stateSlug, stateFromSlug } from '../lib/seo';

export const StatesIndexPage = () => {
  useSeo({
    title: 'Study Libraries in India by State | Pinslib',
    description: 'Find self-study libraries and reading rooms in every state of India. Compare fees, timings, facilities and live seat availability on Pinslib.',
    path: '/study-libraries',
  });
  return (
    <PublicShell testId="states-page">
      <section className="space-y-4 max-w-3xl">
        <h1 data-testid="states-title" className="text-4xl sm:text-5xl lg:text-6xl font-serif font-bold leading-[1.05]">Study libraries in India, state by state</h1>
        <p className="text-base md:text-lg text-[#575146]">Pick your state to see self-study libraries and reading rooms with fees, timings and free seats.</p>
      </section>
      <nav aria-label="States" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {INDIAN_STATES.map((s) => (
          <Link key={s} data-testid={`state-link-${stateSlug(s)}`} to={`/study-libraries/${stateSlug(s)}`}
            className="card-pad !p-4 flex items-center gap-2 text-sm font-semibold hover:border-[#C2410C] hover:text-[#C2410C] transition-colors">
            <MapPin className="w-4 h-4 shrink-0 text-[#C2410C]" aria-hidden="true" /> {s}
          </Link>
        ))}
      </nav>
      <OwnerCta />
    </PublicShell>
  );
};

export const StateLibrariesPage = () => {
  const { state: slug } = useParams();
  const state = stateFromSlug(slug);
  useSeo({
    title: state ? `Study Libraries in ${state} — Fees, Seats & Timings | Pinslib` : '',
    description: state ? `Find self-study libraries and reading rooms in ${state}. See monthly fees, timings, facilities and live seat availability. Library owners in ${state} can manage seats, attendance and fees with Pinslib.` : '',
    path: `/study-libraries/${slug}`,
    jsonLd: state ? {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://pinslib.in/' },
        { '@type': 'ListItem', position: 2, name: 'Study libraries', item: 'https://pinslib.in/study-libraries' },
        { '@type': 'ListItem', position: 3, name: state, item: `https://pinslib.in/study-libraries/${slug}` },
      ],
    } : null,
  });
  if (!state) return <Navigate to="/study-libraries" replace />;

  return (
    <PublicShell testId="state-page">
      <section className="space-y-4 max-w-3xl">
        <Link to="/study-libraries" className="text-sm text-[#575146] hover:text-[#C2410C]">← All states</Link>
        <h1 data-testid="state-title" className="text-4xl sm:text-5xl lg:text-6xl font-serif font-bold leading-[1.05]">Study libraries in {state}</h1>
        <p className="text-base md:text-lg text-[#575146]">Self-study libraries and reading rooms in {state} on Pinslib — compare monthly fees, timings, facilities and free seats, then apply online.</p>
      </section>
      <div className="-mx-5 sm:-mx-8">
        <LibraryDirectory key={state} initialState={state} title={`Libraries in ${state}`} />
      </div>
      <section className="space-y-6">
        <h2 className="text-2xl sm:text-3xl font-serif font-bold">Library management software in {state}</h2>
        <p className="text-[#575146] max-w-3xl">Run your study library in {state} without a register book. Pinslib handles seats, shifts, QR attendance, fees and receipts for owners, and gives every student their own portal.</p>
        <OwnerFeatureGrid />
      </section>
      <OwnerCta place={state} />
    </PublicShell>
  );
};
