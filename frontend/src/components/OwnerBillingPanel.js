import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { BadgeCheck, ShieldAlert, Clock, IndianRupee, MessageSquare, X, Send, Plus } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

export const OwnerBillingBanner = () => {
  const [data, setData] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/owner/subscription`, { withCredentials: true });
      setData(res.data);
    } catch (err) { /* ignore */ }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (!data) return null;

  const items = [];
  if (data.verification_status !== 'VERIFIED') {
    items.push({
      key: 'verify',
      icon: <ShieldAlert className="w-5 h-5 text-amber-600" />,
      title: data.verification_status === 'REJECTED' ? 'Verification declined' : 'Awaiting platform verification',
      body: data.verification_status === 'REJECTED'
        ? (data.verification_note || 'Contact platform support to correct and re-submit.')
        : 'Your library is hidden from public search until the platform verifies it.',
      pill: data.verification_status,
      color: 'amber',
    });
  }
  if (data.library_status === 'SUSPENDED') {
    items.push({
      key: 'suspended',
      icon: <ShieldAlert className="w-5 h-5 text-rose-600" />,
      title: 'Account is read-only',
      body: 'Your subscription is inactive. Add/edit features are locked. Raise a support query to reactivate.',
      pill: 'SUSPENDED',
      color: 'rose',
    });
  }
  if (data.subscription?.status === 'OVERDUE') {
    items.push({
      key: 'overdue',
      icon: <IndianRupee className="w-5 h-5 text-rose-600" />,
      title: 'Subscription overdue',
      body: `Rs ${data.subscription.monthly_amount} due. Please pay to keep the console active.`,
      pill: 'OVERDUE',
      color: 'rose',
    });
  }

  if (items.length === 0) return null;

  return (
    <div className="space-y-3" data-testid="owner-billing-banner">
      {items.map((it) => (
        <div key={it.key} className={`card-pad flex gap-4 items-start border-l-4 ${
          it.color === 'rose' ? 'border-l-rose-500' : 'border-l-amber-500'}`}>
          <div className="mt-0.5">{it.icon}</div>
          <div className="flex-1">
            <p className="font-semibold text-sm">{it.title}</p>
            <p className="text-xs text-[#575146] mt-1">{it.body}</p>
          </div>
          <span className={it.color === 'rose' ? 'badge-overdue' : 'badge-pending'}>{it.pill}</span>
        </div>
      ))}
    </div>
  );
};

const OwnerBillingPanel = () => {
  const [data, setData] = useState(null);
  const [queries, setQueries] = useState([]);
  const [openQuery, setOpenQuery] = useState(null);
  const [newOpen, setNewOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const [subRes, qRes] = await Promise.all([
        axios.get(`${BACKEND_URL}/api/owner/subscription`, { withCredentials: true }),
        axios.get(`${BACKEND_URL}/api/owner/queries`, { withCredentials: true }),
      ]);
      setData(subRes.data);
      setQueries(qRes.data);
    } catch (err) { toast.error('Failed to load subscription'); }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-6" data-testid="owner-billing-panel">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <StatBig label="Verification" value={data?.verification_status || '—'}
          icon={<BadgeCheck className={`w-5 h-5 ${data?.verification_status === 'VERIFIED' ? 'text-emerald-700' : 'text-amber-600'}`} />}
          note={data?.verification_status === 'VERIFIED' ? 'Listed on public directory' : 'Not published to public search'} />
        <StatBig label="Subscription" value={data?.subscription?.status || '—'}
          icon={<IndianRupee className="w-5 h-5 text-[#C2410C]" />}
          note={data ? `Rs ${data.subscription.monthly_amount}/month · Next due ${data.subscription.next_due_date || '—'}` : ''} />
        <StatBig label="Account" value={data?.library_status || '—'}
          icon={<ShieldAlert className={`w-5 h-5 ${data?.library_status === 'ACTIVE' ? 'text-emerald-700' : 'text-rose-600'}`} />}
          note={data?.library_status === 'ACTIVE' ? 'All features unlocked' : 'Read-only until reactivation'} />
      </div>

      <div className="card overflow-hidden">
        <div className="p-5 border-b border-[#E7E2D7]">
          <h3 className="text-lg font-serif font-bold">Payment History</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[600px]" data-testid="owner-payments-table">
            <thead>
              <tr className="th">
                <th className="p-4">Date</th>
                <th className="p-4">Period</th>
                <th className="p-4">Amount</th>
                <th className="p-4">Method</th>
                <th className="p-4">Note</th>
              </tr>
            </thead>
            <tbody>
              {(data?.payments || []).map((p) => (
                <tr key={p.payment_id} className="tr">
                  <td className="p-4 text-xs font-mono">{new Date(p.created_at).toLocaleDateString()}</td>
                  <td className="p-4 text-sm">{p.period_month}</td>
                  <td className="p-4 font-mono text-sm text-emerald-700">Rs {p.amount}</td>
                  <td className="p-4 text-xs">{p.method}</td>
                  <td className="p-4 text-xs text-[#575146]">{p.note || '—'}</td>
                </tr>
              ))}
              {(data?.payments || []).length === 0 && (
                <tr><td colSpan="5" className="p-6 text-center text-sm text-[#8C8373]">No payments recorded yet. Platform admin will record them once received.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="p-5 border-b border-[#E7E2D7] flex justify-between items-center">
          <div>
            <h3 className="text-lg font-serif font-bold">Platform Support Queries</h3>
            <p className="text-xs text-[#8C8373] mt-1">Raise questions or issues for the platform admin.</p>
          </div>
          <button data-testid="new-query-btn" onClick={() => setNewOpen(true)} className="btn-owner">
            <Plus className="w-4 h-4" /> New Query
          </button>
        </div>
        <div className="divide-y divide-[#E7E2D7]">
          {queries.map((q) => (
            <button data-testid={`query-row-${q.query_id}`} key={q.query_id} onClick={() => setOpenQuery(q.query_id)}
              className="w-full text-left p-4 hover:bg-[#FBF9F5] transition-colors">
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <p className="font-semibold text-sm">{q.subject}</p>
                  <p className="text-xs text-[#8C8373] mt-1 line-clamp-1">
                    <span className="font-mono">{q.last_sender_role === 'SUPER_ADMIN' ? 'Platform: ' : 'You: '}</span>
                    {q.last_message}
                  </p>
                </div>
                <span className={q.status === 'CLOSED' ? 'badge-neutral' : q.status === 'ANSWERED' ? 'badge-paid' : 'badge-pending'}>
                  {q.status}
                </span>
              </div>
            </button>
          ))}
          {queries.length === 0 && (
            <p className="p-6 text-center text-sm text-[#8C8373]">No queries yet.</p>
          )}
        </div>
      </div>

      {newOpen && <NewQueryModal onClose={() => setNewOpen(false)} onCreated={() => { setNewOpen(false); load(); }} />}
      {openQuery && <QueryThreadModal queryId={openQuery} onClose={() => { setOpenQuery(null); load(); }} />}
    </div>
  );
};

const StatBig = ({ label, value, icon, note }) => (
  <div className="card-pad">
    <div className="flex justify-between items-start">
      <p className="text-[10px] font-mono uppercase tracking-widest text-[#8C8373]">{label}</p>
      <div className="p-2 bg-[#F5F0E6] rounded-lg">{icon}</div>
    </div>
    <p className="text-2xl font-serif font-bold mt-2">{value}</p>
    <p className="text-xs text-[#8C8373] mt-1">{note}</p>
  </div>
);

const NewQueryModal = ({ onClose, onCreated }) => {
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const send = async () => {
    if (!subject.trim() || !body.trim()) { toast.error('Subject and message required'); return; }
    try {
      await axios.post(`${BACKEND_URL}/api/owner/queries`, { subject: subject.trim(), body: body.trim() }, { withCredentials: true });
      toast.success('Query sent to platform admin');
      onCreated();
    } catch (err) { toast.error(err.response?.data?.detail || 'Failed to send'); }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="card p-6 w-full max-w-lg" onClick={(e) => e.stopPropagation()} data-testid="new-query-modal">
        <div className="flex justify-between items-center mb-5">
          <h3 className="text-lg font-serif font-bold">Raise a query</h3>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        <div className="space-y-3">
          <input data-testid="query-subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" className="field" />
          <textarea data-testid="query-body" value={body} onChange={(e) => setBody(e.target.value)} rows={5} placeholder="Describe your issue or question..." className="field resize-none" />
        </div>
        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="btn-outline flex-1">Cancel</button>
          <button data-testid="send-query-btn" onClick={send} className="btn-owner flex-1"><Send className="w-4 h-4" /> Send</button>
        </div>
      </div>
    </div>
  );
};

const QueryThreadModal = ({ queryId, onClose }) => {
  const [thread, setThread] = useState(null);
  const [messages, setMessages] = useState([]);
  const [reply, setReply] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/owner/queries/${queryId}`, { withCredentials: true });
      setThread(res.data.thread);
      setMessages(res.data.messages);
    } catch (err) { toast.error('Failed to load thread'); onClose(); }
  }, [queryId, onClose]);

  useEffect(() => { load(); }, [load]);

  const send = async () => {
    if (!reply.trim()) return;
    try {
      await axios.post(`${BACKEND_URL}/api/owner/queries/${queryId}/reply`, { body: reply.trim() }, { withCredentials: true });
      setReply('');
      load();
    } catch (err) { toast.error(err.response?.data?.detail || 'Failed to send'); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="card p-6 w-full max-w-2xl max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()} data-testid="query-thread-modal">
        <div className="flex justify-between items-center mb-4">
          <div>
            <h3 className="text-lg font-serif font-bold">{thread?.subject}</h3>
            <p className="text-xs text-[#8C8373]">Status: {thread?.status}</p>
          </div>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        <div className="flex-1 overflow-y-auto space-y-3 py-4 border-y border-[#E7E2D7]">
          {messages.map((m) => (
            <div key={m.message_id} className={`p-3 rounded-xl max-w-[80%] ${m.sender_role === 'OWNER' ? 'ml-auto bg-[#FFF7ED] border border-[#FFEDD5]' : 'bg-[#F5F0E6] border border-[#E7E2D7]'}`}>
              <p className="text-[10px] font-mono uppercase tracking-widest text-[#8C8373] mb-1">
                {m.sender_role === 'OWNER' ? 'You' : 'Platform'} · {new Date(m.created_at).toLocaleString()}
              </p>
              <p className="text-sm whitespace-pre-wrap">{m.body}</p>
            </div>
          ))}
        </div>
        <div className="flex gap-2 mt-4">
          <textarea data-testid="query-reply-input" value={reply} onChange={(e) => setReply(e.target.value)} rows={2} placeholder="Reply..." className="field flex-1 resize-none" />
          <button data-testid="query-reply-send" onClick={send} className="btn-owner"><Send className="w-4 h-4" /></button>
        </div>
      </div>
    </div>
  );
};

export default OwnerBillingPanel;
