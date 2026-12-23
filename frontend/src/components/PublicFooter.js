import React from 'react';
import { NavLink } from 'react-router-dom';
import { Mail, MessageCircle, Phone } from 'lucide-react';

export const SupportLinks = ({ testId }) => (
  <div data-testid={testId} className="flex flex-wrap gap-x-6 gap-y-4 text-sm">
    <a data-testid={`${testId}-phone`} href="tel:+917067895118"
      className="inline-flex items-center gap-2 text-[#575146] hover:text-[#C2410C] underline underline-offset-4 decoration-[#D6CEBF] transition-colors">
      <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />+91 70678 95118
    </a>
    <a data-testid={`${testId}-whatsapp`} href="https://wa.me/917067895118" target="_blank" rel="noopener noreferrer"
      aria-label="WhatsApp support at +91 70678 95118 (opens in a new tab)"
      className="inline-flex items-center gap-2 text-[#575146] hover:text-[#047857] underline underline-offset-4 decoration-[#D6CEBF] transition-colors">
      <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />WhatsApp
    </a>
    <a data-testid={`${testId}-email`} href="mailto:support@pinsecacademy.com"
      className="inline-flex items-center gap-2 text-[#575146] hover:text-[#C2410C] underline underline-offset-4 decoration-[#D6CEBF] transition-colors">
      <Mail className="w-4 h-4 shrink-0" aria-hidden="true" /><span className="break-all">support@pinsecacademy.com</span>
    </a>
  </div>
);

export const PublicFooter = ({ testId }) => (
  <footer data-testid={testId} className="border-t border-[#E7E2D7] px-5 py-8 sm:px-8 text-sm text-[#575146]">
    <div className="max-w-[1200px] mx-auto pb-6 mb-6 border-b border-[#E7E2D7] flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
      <p data-testid={`${testId}-support-label`} className="font-semibold text-[#1E1A15]">Contact support</p>
      <SupportLinks testId={`${testId}-support`} />
    </div>
    <div className="max-w-[1200px] mx-auto flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
      <p data-testid={`${testId}-copyright`}>© 2026 Pinslib · The quiet operating system for private libraries</p>
      <nav aria-label="Legal information" className="flex flex-wrap gap-x-6 gap-y-3">
        <NavLink data-testid={`${testId}-software-link`} to="/library-management-software"
          className="py-1 underline underline-offset-4 decoration-[#D6CEBF] hover:text-[#C2410C] transition-colors aria-[current=page]:text-[#C2410C]">
          Library Management Software
        </NavLink>
        <NavLink data-testid={`${testId}-states-link`} to="/study-libraries"
          className="py-1 underline underline-offset-4 decoration-[#D6CEBF] hover:text-[#C2410C] transition-colors aria-[current=page]:text-[#C2410C]">
          Study Libraries by State
        </NavLink>
        <NavLink data-testid={`${testId}-privacy-link`} to="/privacy-policy"
          className="py-1 underline underline-offset-4 decoration-[#D6CEBF] hover:text-[#C2410C] focus-visible:outline-[#C2410C] transition-colors aria-[current=page]:text-[#C2410C]">
          Privacy Policy
        </NavLink>
        <NavLink data-testid={`${testId}-terms-link`} to="/terms-and-conditions"
          className="py-1 underline underline-offset-4 decoration-[#D6CEBF] hover:text-[#C2410C] focus-visible:outline-[#C2410C] transition-colors aria-[current=page]:text-[#C2410C]">
          Terms & Conditions
        </NavLink>
      </nav>
    </div>
  </footer>
);
