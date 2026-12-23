import React, { useEffect } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, ChevronDown } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { PublicFooter, SupportLinks } from '../components/PublicFooter';
import { legalPolicies } from '../content/legalPolicies';

const Contents = ({ policy, type, variant }) => (
  <nav aria-label="On this page" data-testid={`${type}-contents-${variant}`}>
    <ol className="space-y-1">
      {policy.sections.map((section, index) => (
        <li key={section.id}>
          <a href={`#${type}-${section.id}`} data-testid={`${type}-toc-${variant}-${section.id}`}
            className="flex items-baseline gap-3 py-2 text-sm leading-snug text-[#575146] hover:text-[#C2410C] focus-visible:outline-[#C2410C] transition-colors">
            <span aria-hidden="true" className="font-mono text-[10px] text-[#8C8373]">{String(index + 1).padStart(2, '0')}</span>
            {section.title}
          </a>
        </li>
      ))}
    </ol>
  </nav>
);

const PolicySection = ({ section, type, index }) => (
  <section id={`${type}-${section.id}`} data-testid={`${type}-section-${section.id}`} tabIndex={-1}
    aria-labelledby={`${type}-${section.id}-heading`} className="scroll-mt-28 py-7 first:pt-0 last:pb-0">
    <h2 id={`${type}-${section.id}-heading`} className="flex items-baseline gap-3 text-base md:text-lg font-semibold mb-4">
      <span aria-hidden="true" className="text-xs font-mono text-[#C2410C]">{String(index + 1).padStart(2, '0')}</span>
      {section.title}
    </h2>
    <div className="space-y-4 text-sm md:text-base leading-relaxed text-[#575146]">
      {section.paragraphs?.map((paragraph, i) => <p key={i}>{paragraph}</p>)}
      {section.bullets && <ul className="list-disc pl-5 space-y-3 marker:text-[#C2410C]">
        {section.bullets.map((bullet, i) => <li key={i}>{bullet}</li>)}
      </ul>}
      {section.support && <SupportLinks testId={`${type}-contact-support`} />}
      {section.links && <div className="flex flex-wrap gap-x-6 gap-y-3 pt-2">
        {section.links.map((link, i) => (
          <Link key={link.to} to={link.to} data-testid={`${type}-${section.id}-link-${i}`}
            className="inline-flex items-center gap-1 text-sm font-semibold text-[#C2410C] underline underline-offset-4 hover:text-[#9A3412] transition-colors">
            {link.label}<ArrowUpRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        ))}
      </div>}
    </div>
  </section>
);

export default function LegalPage({ type }) {
  const policy = legalPolicies[type];
  const { pathname, hash } = useLocation();

  useEffect(() => {
    const previousTitle = document.title;
    document.title = `${policy.title} | Pinslib`;
    return () => { document.title = previousTitle; };
  }, [policy.title]);

  useEffect(() => {
    const target = hash && document.getElementById(hash.slice(1));
    if (target) {
      target.scrollIntoView({ block: 'start' });
      target.focus({ preventScroll: true });
    } else {
      window.scrollTo(0, 0);
    }
  }, [pathname, hash]);

  return (
    <div data-testid={`${type}-page`} className="min-h-screen bg-[#FBF9F5] text-[#1E1A15]">
      <a href={`#${type}-content`} data-testid={`${type}-skip-content`} className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-white focus:p-3">Skip to content</a>
      <header className="app-header">
        <Link to="/" data-testid={`${type}-brand-home`} className="flex items-center gap-2 sm:gap-3">
          <BrandLogo testId={`${type}-brand-logo`} />
          <span className="text-xl font-serif font-bold tracking-tight">Pinslib</span>
        </Link>
        <Link to="/" data-testid={`${type}-back-home`} className="btn-outline"><ArrowLeft className="w-4 h-4" aria-hidden="true" />Back to home</Link>
      </header>

      <main className="max-w-[1200px] mx-auto px-5 sm:px-8 pt-12 sm:pt-16 pb-16">
        <div className="border-b border-[#E7E2D7] pb-9 mb-8 sm:mb-12">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#C2410C] mb-4">Pinslib / Legal</p>
          <h1 data-testid={`${type}-title`} className="text-4xl sm:text-5xl lg:text-6xl font-serif font-bold leading-tight">{policy.title}</h1>
          <p data-testid={`${type}-summary`} className="mt-5 max-w-2xl text-sm sm:text-base leading-relaxed text-[#575146]">{policy.summary}</p>
          <p data-testid={`${type}-updated`} className="mt-5 text-xs text-[#575146]">Last updated: <time dateTime="2026-09-24">24 September 2026</time></p>
          <nav aria-label="Policy pages" className="flex flex-wrap gap-x-6 gap-y-3 mt-7">
            {[['/privacy-policy', 'Privacy Policy', 'privacy'], ['/terms-and-conditions', 'Terms & Conditions', 'terms']].map(([to, label, key]) => (
              <NavLink key={to} to={to} data-testid={`${type}-switch-${key}`}
                className="text-sm py-1 border-b-2 border-transparent text-[#575146] hover:text-[#C2410C] aria-[current=page]:border-[#C2410C] aria-[current=page]:text-[#C2410C] aria-[current=page]:font-semibold transition-colors">{label}</NavLink>
            ))}
          </nav>
        </div>

        <div className="grid lg:grid-cols-[240px_minmax(0,1fr)] gap-8 lg:gap-12 items-start">
          <aside className="hidden lg:block sticky top-28">
            <p className="font-mono text-[10px] uppercase tracking-widest text-[#8C8373] mb-4">On this page</p>
            <Contents policy={policy} type={type} variant="desktop" />
          </aside>
          <details key={type} data-testid={`${type}-mobile-contents`} className="lg:hidden border border-[#E7E2D7] rounded-xl bg-[#F5F0E6] p-4">
            <summary data-testid={`${type}-mobile-contents-toggle`} className="flex items-center justify-between cursor-pointer text-sm font-semibold">On this page<ChevronDown className="w-4 h-4" aria-hidden="true" /></summary>
            <div className="pt-3"><Contents policy={policy} type={type} variant="mobile" /></div>
          </details>
          <article id={`${type}-content`} data-testid={`${type}-content`} tabIndex={-1} aria-label={policy.title}
            className="min-w-0 scroll-mt-28 bg-white border border-[#E7E2D7] rounded-2xl p-5 sm:p-8 lg:p-10 divide-y divide-[#E7E2D7]">
            {policy.sections.map((section, index) => <PolicySection key={section.id} section={section} index={index} type={type} />)}
          </article>
        </div>
      </main>
      <PublicFooter testId={`${type}-footer`} />
    </div>
  );
}
