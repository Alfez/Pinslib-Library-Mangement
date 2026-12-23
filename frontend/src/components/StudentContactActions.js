import React, { useState } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { Phone, MessageCircle, Loader2 } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './ui/dropdown-menu';
import { useAuth } from '../context/AuthContext';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

export const waNumber = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '').replace(/^0+/, '');
  if (digits.length === 10) return `91${digits}`;
  return digits.length >= 11 ? digits : '';
};

const monthLabel = (m) => {
  const d = new Date(`${m}-01T00:00:00`);
  return Number.isNaN(d.getTime()) ? m : d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
};

export const buildMessage = (type, student, library, fees) => {
  const libName = library?.name || 'your library';
  const contact = library?.phone ? `\nContact: ${library.phone}` : '';
  const pending = (fees || []).filter((f) => f.status !== 'PAID').sort((a, b) => String(a.month).localeCompare(String(b.month)));
  const total = pending.reduce((sum, f) => sum + Number(f.amount || 0), 0) || Number(student.pending_dues || 0);
  if (total <= 0) {
    return `Hello ${student.name},\n\nThank you! Your fees at ${libName} are fully paid. No dues are pending.\n\n— ${libName} (via Pinslib)`;
  }
  if (type === 'short') {
    return `Hello ${student.name},\n\nThis is a gentle reminder from ${libName}. Your pending library fee is Rs ${total}. Please pay at the earliest.\n\nThank you!\n— ${libName}${contact}`;
  }
  const lines = pending.map((f) => `• ${monthLabel(f.month)}: Rs ${f.amount}${f.due_date ? ` (due ${f.due_date})` : ''}`).join('\n');
  return `Hello ${student.name},\n\nFee reminder from ${libName}\nStudent ID: ${student.student_number || '—'}\n\nPending fees:\n${lines}\n\nTotal pending: Rs ${total}\n\nPlease pay at the library desk at the earliest and collect your receipt. Ignore if already paid.\n\nThank you!\n— ${libName}${contact}\n(Sent via Pinslib)`;
};

export const StudentContactActions = ({ student, fees }) => {
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const wa = waNumber(student.phone);

  const send = async (type) => {
    setBusy(true);
    try {
      let list = fees;
      if (!list && type === 'full') {
        const res = await axios.get(`${BACKEND_URL}/api/students/${student.user_id}/detail`, { withCredentials: true });
        list = res.data.fees;
      }
      const text = buildMessage(type, student, user?.library, list);
      window.open(`https://wa.me/${wa}?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error('Could not prepare the fee message');
    } finally {
      setBusy(false);
    }
  };

  if (!wa) return <span data-testid={`contact-no-phone-${student.user_id}`} className="text-xs text-[#B3AA98]">No mobile</span>;

  return (
    <span className="inline-flex items-center gap-1.5">
      <a data-testid={`call-student-${student.user_id}`} href={`tel:+${wa}`} title={`Call ${student.name}`}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E7E2D7] text-sky-700 hover:bg-sky-50 transition-colors">
        <Phone className="h-4 w-4" />
      </a>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button data-testid={`whatsapp-student-${student.user_id}`} title={`WhatsApp ${student.name}`} disabled={busy}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E7E2D7] text-[#047857] hover:bg-emerald-50 transition-colors">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-4 w-4" />}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem data-testid={`whatsapp-short-${student.user_id}`} onSelect={() => send('short')}>Short fee reminder</DropdownMenuItem>
          <DropdownMenuItem data-testid={`whatsapp-full-${student.user_id}`} onSelect={() => send('full')}>Full fee details</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  );
};
