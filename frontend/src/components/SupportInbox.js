import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { MessageSquare, Send, CheckCircle } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const SupportInbox = ({ role = 'ADMIN' }) => {
  const [threads, setThreads] = useState([]);
  const [active, setActive] = useState(null);
  const [reply, setReply] = useState('');
  const [newThread, setNewThread] = useState({ subject: '', body: '' });

  const load = useCallback(async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/support/threads`, { withCredentials: true });
      setThreads(res.data);
    } catch (err) {
      toast.error('Failed to load messages');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const openThread = async (t) => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/support/threads/${t.thread_id}`, { withCredentials: true });
      setActive(res.data);
    } catch (err) {
      toast.error('Failed to open conversation');
    }
  };

  const sendReply = async (e) => {
    e.preventDefault();
    if (!reply.trim()) return;
    try {
      await axios.post(`${BACKEND_URL}/api/support/threads/${active.thread.thread_id}/reply`, { body: reply }, { withCredentials: true });
      setReply('');
      openThread(active.thread);
      load();
    } catch (err) {
      toast.error('Failed to send');
    }
  };

  const createThread = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${BACKEND_URL}/api/support/threads`, newThread, { withCredentials: true });
      toast.success('Issue sent to the library owner');
      setNewThread({ subject: '', body: '' });
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to send issue');
    }
  };

  const resolve = async () => {
    try {
      await axios.post(`${BACKEND_URL}/api/support/threads/${active.thread.thread_id}/resolve`, {}, { withCredentials: true });
      toast.success('Marked resolved');
      openThread(active.thread);
      load();
    } catch (err) {
      toast.error('Failed to resolve');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
      <div className="lg:col-span-2 space-y-4">
        {role === 'STUDENT' && (
          <form onSubmit={createThread} className="card-pad space-y-3" data-testid="student-new-issue-form">
            <h3 className="font-serif font-bold text-lg">Raise an issue</h3>
            <input data-testid="issue-subject-input" className="field" placeholder="Subject" required
              value={newThread.subject} onChange={(e) => setNewThread({ ...newThread, subject: e.target.value })} />
            <textarea data-testid="issue-body-input" className="field min-h-[90px]" placeholder="Describe your issue for the library owner" required
              value={newThread.body} onChange={(e) => setNewThread({ ...newThread, body: e.target.value })} />
            <button data-testid="issue-submit-btn" type="submit" className="btn-student w-full">
              <Send className="w-4 h-4" /> Send to Owner
            </button>
          </form>
        )}

        <div className="card overflow-hidden" data-testid="support-thread-list">
          <div className="p-4 border-b border-[#E7E2D7] flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#C2410C]" />
            <h3 className="font-semibold text-sm">Conversations ({threads.length})</h3>
          </div>
          <div className="divide-y divide-[#E7E2D7]/70 max-h-[520px] overflow-y-auto">
            {threads.map((t) => (
              <button key={t.thread_id} data-testid={`thread-${t.thread_id}`} onClick={() => openThread(t)}
                className={`w-full text-left p-4 hover:bg-[#FBF9F5] transition-colors ${active?.thread?.thread_id === t.thread_id ? 'bg-[#FFF7ED]' : ''}`}>
                <div className="flex justify-between items-start gap-2">
                  <span className="font-semibold text-sm">{t.subject}</span>
                  <span className={t.status === 'OPEN' ? 'badge-pending' : 'badge-paid'}>{t.status}</span>
                </div>
                {role === 'ADMIN' && <p className="text-xs text-[#8C8373] mt-1">{t.student_name} · {t.student_number}</p>}
                <p className="text-xs text-[#575146] mt-2 line-clamp-2">{t.last_message}</p>
              </button>
            ))}
            {threads.length === 0 && <p className="p-6 text-sm text-center text-[#8C8373]">No conversations yet.</p>}
          </div>
        </div>
      </div>

      <div className="lg:col-span-3">
        {active ? (
          <div className="card overflow-hidden flex flex-col h-full" data-testid="support-thread-view">
            <div className="p-5 border-b border-[#E7E2D7] flex justify-between items-center">
              <div>
                <h3 className="font-serif font-bold text-lg">{active.thread.subject}</h3>
                <p className="text-xs text-[#8C8373]">{active.thread.student_name}</p>
              </div>
              {role === 'ADMIN' && active.thread.status === 'OPEN' && (
                <button data-testid="resolve-thread-btn" onClick={resolve} className="btn-outline">
                  <CheckCircle className="w-4 h-4" /> Resolve
                </button>
              )}
            </div>
            <div className="p-5 space-y-4 flex-1 max-h-[420px] overflow-y-auto">
              {active.messages.map((m) => (
                <div key={m.message_id} className={`flex ${m.sender_role === role ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[75%] rounded-2xl px-4 py-3 text-sm ${m.sender_role === 'ADMIN' ? 'bg-[#FFF7ED] border border-[#FFEDD5]' : 'bg-[#ECFDF5] border border-emerald-100'}`}>
                    <p className="text-[10px] font-mono uppercase tracking-wider text-[#8C8373] mb-1">
                      {m.sender_role === 'ADMIN' ? 'Owner' : 'Student'} · {new Date(m.created_at).toLocaleString()}
                    </p>
                    <p className="text-[#1E1A15] whitespace-pre-wrap">{m.body}</p>
                  </div>
                </div>
              ))}
            </div>
            <form onSubmit={sendReply} className="p-4 border-t border-[#E7E2D7] flex gap-2">
              <input data-testid="reply-input" className="field flex-1" placeholder="Write a reply..."
                value={reply} onChange={(e) => setReply(e.target.value)} />
              <button data-testid="reply-send-btn" type="submit" className={role === 'ADMIN' ? 'btn-owner' : 'btn-student'}>
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        ) : (
          <div className="card-pad h-full flex items-center justify-center text-sm text-[#8C8373]">
            Select a conversation to read and reply.
          </div>
        )}
      </div>
    </div>
  );
};

export default SupportInbox;
