import { apiFeeError, localDateValue } from '../components/FeePlanFields';
import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { Toaster, toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { Building2, Users, ShieldAlert, LogOut, Search, BadgeCheck, IndianRupee, MessageSquare, X, Send, Wallet, KeyRound, Pencil, Clock, Trash2, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from '../components/BrandLogo';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const fmtDateTime = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const isNew = (iso) => iso && Date.now() - new Date(iso).getTime() < 7 * 24 * 3600 * 1000;
const ROLE_LABEL = { ADMIN: 'Owner', STAFF: 'Staff', STUDENT: 'Student' };

const DeleteForeverModal = ({ target, onClose, onDone }) => {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const isLib = target.kind === 'library';
  const ok = text.trim().toUpperCase() === target.word.toUpperCase();
  const run = async () => {
    setBusy(true);
    try {
      await axios.post(`${BACKEND_URL}/api/platform/${isLib ? 'libraries' : 'students'}/${target.id}/delete`, { confirm: text }, { withCredentials: true });
      toast.success(`${target.name} deleted permanently`);
      onDone();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Delete failed');
      setBusy(false);
    }
  };
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div data-testid="delete-forever-modal" className="modal-card max-w-md" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2 className="text-xl font-serif font-bold text-rose-700 flex items-center gap-2"><AlertTriangle className="w-5 h-5" /> Delete {isLib ? 'library' : 'student'} forever</h2>
          <button data-testid="delete-forever-close" onClick={onClose} className="text-[#8C8373]"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-6 space-y-4">
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-900">
            <p className="font-semibold">{target.name}</p>
            <p className="text-xs mt-0.5">{target.sub}</p>
            <p className="mt-3">{isLib
              ? 'This permanently removes the library, its owner, staff and ALL students, with their seats, fees, receipts, attendance, books, messages, reviews and ledger. This cannot be undone.'
              : 'This permanently removes the student account with their fees, attendance, book records, messages, complaints and reviews. Their seat is freed. This cannot be undone.'}</p>
          </div>
          <label className="block text-sm">Type <span className="font-mono font-bold">{target.word}</span> to confirm
            <input data-testid="delete-forever-input" value={text} onChange={(e) => setText(e.target.value)} className="field mt-1" autoFocus />
          </label>
          <button data-testid="delete-forever-confirm" onClick={run} disabled={!ok || busy} className="btn-danger w-full py-3 disabled:opacity-40">
            {busy ? 'Deleting…' : 'Delete permanently'}
          </button>
        </div>
      </div>
    </div>
  );
};

const LoginActivity = ({ events, onRefresh }) => {
  const [role, setRole] = useState('ADMIN');
  const shown = events.filter((e) => !role || e.role === role);
  return (
    <div className="card overflow-hidden" data-testid="platform-logins">
      <div className="p-4 border-b border-[#E7E2D7] flex flex-wrap gap-2">
        {[['ADMIN', 'Owners'], ['STAFF', 'Staff'], ['STUDENT', 'Students'], ['', 'All']].map(([r, label]) => (
          <button key={label} data-testid={`logins-filter-${label.toLowerCase()}`} onClick={() => setRole(r)} className={role === r ? 'tab-on' : 'tab'}>{label}</button>
        ))}
        <button data-testid="logins-refresh" onClick={onRefresh} className="btn-outline ml-auto text-xs">Refresh</button>
      </div>
      <div className="overflow-x-auto">
        <table className="mobile-cards w-full text-left min-w-[900px]">
          <thead><tr className="th"><th className="p-4">Time</th><th className="p-4">Person</th><th className="p-4">Mobile</th><th className="p-4">Library</th><th className="p-4">Method</th><th className="p-4">Device</th></tr></thead>
          <tbody>
            {shown.map((e, i) => (
              <tr key={`${e.user_id}-${e.at}-${i}`} className="tr" data-testid="login-event-row">
                <td data-label="Time" className="p-4 text-xs whitespace-nowrap">{fmtDateTime(e.at)}</td>
                <td data-label="Person" className="p-4 text-sm"><div className="font-medium">{e.name} <span className="badge-neutral ml-1">{ROLE_LABEL[e.role] || e.role}</span></div><div className="text-xs text-[#8C8373]">{e.email}</div></td>
                <td data-label="Mobile" className="p-4 text-xs font-mono">{e.phone || '—'}</td>
                <td data-label="Library" className="p-4 text-sm">{e.library_name || '—'}{e.library_code && <div className="text-xs font-mono text-[#8C8373]">{e.library_code}</div>}</td>
                <td data-label="Method" className="p-4 text-xs">{e.method}</td>
                <td data-label="Device" className="p-4 text-xs text-[#8C8373] max-w-[260px] truncate" title={e.user_agent}>{/Android/i.test(e.user_agent) ? 'Android' : /iPhone|iPad/i.test(e.user_agent) ? 'iPhone' : /Windows/i.test(e.user_agent) ? 'Windows' : /Mac/i.test(e.user_agent) ? 'Mac' : 'Other'}{e.ip ? ` · ${e.ip}` : ''}</td>
              </tr>
            ))}
            {shown.length === 0 && <tr><td colSpan="6" className="p-8 text-center text-sm text-[#8C8373]">No logins recorded yet. Logins are tracked from now on.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const PlatformConsole = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [students, setStudents] = useState([]);
  const [subscriptions, setSubscriptions] = useState(null);
  const [queries, setQueries] = useState([]);
  const [tab, setTab] = useState('libraries');
  const [query, setQuery] = useState('');
  const [payFor, setPayFor] = useState(null);
  const [rateFor, setRateFor] = useState(null);
  const [openQuery, setOpenQuery] = useState(null);
  const [verifyFor, setVerifyFor] = useState(null);
  const [resetPwFor, setResetPwFor] = useState(null);
  const [libDetailFor, setLibDetailFor] = useState(null);
  const [studentDetailFor, setStudentDetailFor] = useState(null);
  const [logins, setLogins] = useState([]);
  const [deleteFor, setDeleteFor] = useState(null);

  const load = useCallback(async () => {
    try {
      const [o, s, sub, q, lg] = await Promise.all([
        axios.get(`${BACKEND_URL}/api/platform/overview`, { withCredentials: true }),
        axios.get(`${BACKEND_URL}/api/platform/students`, { withCredentials: true }),
        axios.get(`${BACKEND_URL}/api/platform/subscriptions`, { withCredentials: true }),
        axios.get(`${BACKEND_URL}/api/platform/queries`, { withCredentials: true }),
        axios.get(`${BACKEND_URL}/api/platform/logins?limit=300`, { withCredentials: true }),
      ]);
      setData(o.data);
      setStudents(s.data);
      setSubscriptions(sub.data);
      setQueries(q.data);
      setLogins(lg.data);
    } catch (err) { toast.error('Failed to load platform data'); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const toggleLibrary = async (lib) => {
    const action = lib.status === 'ACTIVE' ? 'suspend' : 'activate';
    try {
      await axios.post(`${BACKEND_URL}/api/platform/libraries/${lib.library_id}/${action}`, {}, { withCredentials: true });
      toast.success(`${lib.name} ${action}d`);
      load();
    } catch (err) { toast.error('Action failed'); }
  };

  const toggleUser = async (s) => {
    const action = (s.status || 'ACTIVE') === 'ACTIVE' ? 'suspend' : 'activate';
    try {
      await axios.post(`${BACKEND_URL}/api/platform/users/${s.user_id}/${action}`, {}, { withCredentials: true });
      toast.success(`${s.name} ${action}d`);
      load();
    } catch (err) { toast.error('Action failed'); }
  };

  const verify = async (libraryId, action, note = '') => {
    try {
      await axios.post(`${BACKEND_URL}/api/platform/libraries/${libraryId}/verify`,
        { action, note }, { withCredentials: true });
      toast.success(`Library ${action}${action.endsWith('e') ? 'd' : 'ed'}`);
      setVerifyFor(null);
      load();
    } catch (err) { toast.error('Action failed'); }
  };

  const filteredStudents = students.filter((s) =>
    `${s.name} ${s.email} ${s.student_number || ''} ${s.library_name}`.toLowerCase().includes(query.toLowerCase())
  );

  const pendingVerification = (data?.libraries || []).filter((l) =>
    (l.verification_status || 'UNVERIFIED') !== 'VERIFIED');
  const openQueryCount = queries.filter((q) => q.status !== 'CLOSED').length;

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <BrandLogo testId="platform-brand-logo" className="w-9 h-9 sm:w-10 sm:h-10" />
          <div className="min-w-0 flex-1">
            <h1 className="text-base sm:text-lg font-serif font-bold leading-tight truncate">Platform CRM</h1>
            <span className="text-[9px] sm:text-[10px] font-mono uppercase tracking-[0.15em] sm:tracking-[0.18em] text-[#8C8373]">Master Console</span>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:gap-4 shrink-0">
          <span className="hidden md:block text-sm text-[#575146] truncate max-w-[180px]">{user?.email}</span>
          <button data-testid="platform-logout-btn" onClick={async () => { await logout(); navigate('/login'); }}
            className="p-2 text-[#8C8373] hover:text-rose-600">
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[1400px] w-full mx-auto p-3 sm:p-6 lg:p-8 space-y-4 sm:space-y-6">
        <div data-testid="platform-stats" className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <Stat label="Libraries" value={data?.total_libraries ?? '—'} icon={<Building2 className="w-5 h-5 text-[#4338CA]" />} />
          <Stat label="Pending Verify" value={pendingVerification.length} icon={<BadgeCheck className="w-5 h-5 text-amber-600" />} />
          <Stat label="Suspended" value={data?.suspended_libraries ?? '—'} icon={<ShieldAlert className="w-5 h-5 text-rose-600" />} />
          <Stat label="Collected" value={subscriptions ? `Rs ${subscriptions.total_collected.toLocaleString()}` : '—'} icon={<Wallet className="w-5 h-5 text-emerald-700" />} />
          <Stat label="Open Queries" value={openQueryCount} icon={<MessageSquare className="w-5 h-5 text-sky-700" />} />
        </div>

        <div className="tabbar flex-wrap">
          <button data-testid="platform-tab-libraries" onClick={() => setTab('libraries')} className={tab === 'libraries' ? 'tab-on' : 'tab'}>
            <Building2 className="w-4 h-4" /> Libraries
          </button>
          <button data-testid="platform-tab-verification" onClick={() => setTab('verification')} className={tab === 'verification' ? 'tab-on' : 'tab'}>
            <BadgeCheck className="w-4 h-4" /> Verification
            {pendingVerification.length > 0 && <span className="ml-1 px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">{pendingVerification.length}</span>}
          </button>
          <button data-testid="platform-tab-subscriptions" onClick={() => setTab('subscriptions')} className={tab === 'subscriptions' ? 'tab-on' : 'tab'}>
            <IndianRupee className="w-4 h-4" /> Subscriptions
          </button>
          <button data-testid="platform-tab-queries" onClick={() => setTab('queries')} className={tab === 'queries' ? 'tab-on' : 'tab'}>
            <MessageSquare className="w-4 h-4" /> Queries
            {openQueryCount > 0 && <span className="ml-1 px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-bold">{openQueryCount}</span>}
          </button>
          <button data-testid="platform-tab-students" onClick={() => setTab('students')} className={tab === 'students' ? 'tab-on' : 'tab'}>
            <Users className="w-4 h-4" /> Students
          </button>
          <button data-testid="platform-tab-logins" onClick={() => setTab('logins')} className={tab === 'logins' ? 'tab-on' : 'tab'}>
            <Clock className="w-4 h-4" /> Login Activity
          </button>
        </div>

        {tab === 'logins' && <LoginActivity events={logins} onRefresh={load} />}

        {tab === 'libraries' && (
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[1100px]" data-testid="platform-libraries-table">
                <thead>
                  <tr className="th">
                    <th className="p-4">Library</th>
                    <th className="p-4">Owner</th>
                    <th className="p-4">Registered</th>
                    <th className="p-4">Owner Last Login</th>
                    <th className="p-4">Students</th>
                    <th className="p-4">Seats</th>
                    <th className="p-4">Verified</th>
                    <th className="p-4">Status</th>
                    <th className="p-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.libraries || []).map((lib) => (
                    <tr key={lib.library_id} className="tr" data-testid={`platform-library-${lib.library_id}`}>
                      <td className="p-4">
                        <div className="font-semibold">{lib.name}</div>
                        <span className="code-chip">{lib.code}</span>
                      </td>
                      <td className="p-4 text-sm">
                        <div>{lib.owner?.name}</div>
                        <div className="text-xs text-[#8C8373]">{lib.owner?.email}</div>
                        <div data-testid={`platform-owner-phone-${lib.library_id}`} className={`text-xs font-mono ${lib.owner?.phone ? 'text-[#575146]' : 'text-rose-600'}`}>{lib.owner?.phone || 'No mobile'}</div>
                      </td>
                      <td data-testid={`platform-registered-${lib.library_id}`} className="p-4 text-xs text-[#575146] whitespace-nowrap">
                        {fmtDateTime(lib.created_at)}
                        {isNew(lib.created_at) && <span className="ml-2 badge-info">NEW</span>}
                      </td>
                      <td data-testid={`platform-last-login-${lib.library_id}`} className="p-4 text-xs text-[#575146] whitespace-nowrap">
                        {lib.owner?.last_login_at ? fmtDateTime(lib.owner.last_login_at) : <span className="text-[#B3AA98]">Not since tracking began</span>}
                        {lib.owner?.login_count > 0 && <div className="text-[10px] font-mono text-[#8C8373]">{lib.owner.login_count} logins</div>}
                      </td>
                      <td className="p-4 text-sm font-mono">{lib.student_count}</td>
                      <td className="p-4 text-sm font-mono">{lib.seat_count}</td>
                      <td className="p-4"><VerifBadge status={lib.verification_status} /></td>
                      <td className="p-4">
                        <span className={lib.status === 'ACTIVE' ? 'badge-paid' : 'badge-overdue'}>{lib.status}</span>
                      </td>
                      <td className="p-4 text-right">
                        <button data-testid={`view-library-${lib.library_id}`}
                          onClick={() => setLibDetailFor(lib.library_id)}
                          className="mr-3 text-sky-700 hover:text-sky-800 text-sm font-semibold inline-flex items-center gap-1">
                          <Pencil className="w-3.5 h-3.5" /> Details
                        </button>
                        <button data-testid={`reset-owner-pw-${lib.library_id}`}
                          onClick={() => setResetPwFor({ user_id: lib.owner?.user_id, name: lib.owner?.name, email: lib.owner?.email, role: 'Owner' })}
                          className="mr-3 text-[#575146] hover:text-[#1E1A15] text-sm font-semibold inline-flex items-center gap-1">
                          <KeyRound className="w-3.5 h-3.5" /> Reset Password
                        </button>
                        <button data-testid={`toggle-library-${lib.library_id}`} onClick={() => toggleLibrary(lib)}
                          className={lib.status === 'ACTIVE' ? 'btn-danger' : 'btn-platform'}>
                          {lib.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                        </button>
                        <button data-testid={`delete-library-${lib.library_id}`} title="Delete permanently"
                          onClick={() => setDeleteFor({ kind: 'library', id: lib.library_id, name: lib.name, sub: `${lib.student_count} active students · owner ${lib.owner?.email || '—'}`, word: lib.code })}
                          className="ml-2 p-2 rounded-lg text-rose-600 hover:bg-rose-50 align-middle"><Trash2 className="w-4 h-4" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'verification' && (
          <div className="card overflow-hidden">
            <div className="p-5 border-b border-[#E7E2D7]">
              <h2 className="text-lg font-serif font-bold">Verification Requests</h2>
              <p className="text-xs text-[#8C8373] mt-1">Unverified libraries are hidden from public search until you approve.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[820px]" data-testid="platform-verification-table">
                <thead>
                  <tr className="th">
                    <th className="p-4">Library</th>
                    <th className="p-4">Owner</th>
                    <th className="p-4">Location</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Note</th>
                    <th className="p-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.libraries || []).map((lib) => (
                    <tr key={lib.library_id} className="tr" data-testid={`verify-row-${lib.library_id}`}>
                      <td className="p-4">
                        <div className="font-semibold">{lib.name}</div>
                        <span className="code-chip">{lib.code}</span>
                      </td>
                      <td className="p-4 text-sm">{lib.owner?.name}<br /><span className="text-xs text-[#8C8373]">{lib.owner?.email}</span></td>
                      <td className="p-4 text-xs text-[#575146]">{lib.city || '—'}{lib.state ? `, ${lib.state}` : ''}</td>
                      <td className="p-4"><VerifBadge status={lib.verification_status} /></td>
                      <td className="p-4 text-xs text-[#575146] max-w-[240px]">{lib.verification_note || '—'}</td>
                      <td className="p-4 text-right whitespace-nowrap">
                        {lib.verification_status !== 'VERIFIED' && (
                          <button data-testid={`verify-approve-${lib.library_id}`} onClick={() => verify(lib.library_id, 'verify')}
                            className="text-emerald-700 hover:text-emerald-800 text-sm font-semibold">Verify</button>
                        )}
                        {lib.verification_status !== 'REJECTED' && (
                          <button data-testid={`verify-reject-${lib.library_id}`} onClick={() => setVerifyFor({ ...lib, mode: 'reject' })}
                            className="ml-3 text-rose-600 hover:text-rose-700 text-sm">Reject</button>
                        )}
                        {lib.verification_status !== 'UNVERIFIED' && (
                          <button data-testid={`verify-reset-${lib.library_id}`} onClick={() => verify(lib.library_id, 'reset')}
                            className="ml-3 text-[#575146] hover:text-[#1E1A15] text-sm">Reset</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'subscriptions' && subscriptions && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
              <Stat label="Collected" value={`Rs ${subscriptions.total_collected.toLocaleString()}`} icon={<IndianRupee className="w-5 h-5 text-emerald-700" />} />
              <Stat label="Total Due" value={`Rs ${subscriptions.total_due.toLocaleString()}`} icon={<IndianRupee className="w-5 h-5 text-rose-600" />} />
              <Stat label="Default Plan" value={`Rs ${subscriptions.default_monthly_fee}`} icon={<Wallet className="w-5 h-5 text-[#4338CA]" />} />
            </div>
            <div className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left min-w-[900px]" data-testid="platform-subscriptions-table">
                  <thead>
                    <tr className="th">
                      <th className="p-4">Library</th>
                      <th className="p-4">Owner</th>
                      <th className="p-4">Monthly</th>
                      <th className="p-4">Status</th>
                      <th className="p-4">Next Due</th>
                      <th className="p-4">Last Paid</th>
                      <th className="p-4">Collected</th>
                      <th className="p-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subscriptions.libraries.map((row) => (
                      <tr key={row.library_id} className="tr" data-testid={`sub-row-${row.library_id}`}>
                        <td className="p-4"><div className="font-semibold">{row.library_name}</div><span className="code-chip">{row.library_code}</span></td>
                        <td className="p-4 text-sm">{row.owner_name}<br /><span className="text-xs text-[#8C8373]">{row.owner_email}</span></td>
                        <td className="p-4 font-mono text-sm">Rs {row.subscription.monthly_amount}</td>
                        <td className="p-4">
                          <span className={
                            row.subscription.status === 'ACTIVE' ? 'badge-paid' :
                            row.subscription.status === 'OVERDUE' ? 'badge-overdue' : 'badge-pending'}>
                            {row.subscription.status}
                          </span>
                        </td>
                        <td className="p-4 text-xs text-[#575146]">{row.subscription.next_due_date || '—'}</td>
                        <td className="p-4 text-xs text-[#575146]">{row.subscription.last_paid_at ? new Date(row.subscription.last_paid_at).toLocaleDateString() : '—'}</td>
                        <td className="p-4 font-mono text-sm text-emerald-700">Rs {row.total_collected}</td>
                        <td className="p-4 text-right whitespace-nowrap">
                          <button data-testid={`record-pay-${row.library_id}`} onClick={() => setPayFor(row)}
                            className="text-emerald-700 hover:text-emerald-800 text-sm font-semibold">Record Pay</button>
                          <button data-testid={`edit-rate-${row.library_id}`} onClick={() => setRateFor(row)}
                            className="ml-3 text-[#575146] hover:text-[#1E1A15] text-sm">Change Plan</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {tab === 'queries' && (
          <div className="card overflow-hidden" data-testid="platform-queries-list">
            <div className="p-5 border-b border-[#E7E2D7]">
              <h2 className="text-lg font-serif font-bold">Owner Support Queries</h2>
            </div>
            <div className="divide-y divide-[#E7E2D7]">
              {queries.map((q) => (
                <button key={q.query_id} data-testid={`platform-query-${q.query_id}`}
                  onClick={() => setOpenQuery(q.query_id)} className="w-full text-left p-4 hover:bg-[#FBF9F5]">
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <p className="font-semibold text-sm">{q.subject}</p>
                      <p className="text-xs text-[#8C8373] mt-1">{q.library_name} · {q.owner_name}</p>
                      <p className="text-xs text-[#575146] mt-1 line-clamp-1">
                        <span className="font-mono">{q.last_sender_role === 'SUPER_ADMIN' ? 'You: ' : 'Owner: '}</span>{q.last_message}
                      </p>
                    </div>
                    <span className={q.status === 'CLOSED' ? 'badge-neutral' : q.status === 'ANSWERED' ? 'badge-paid' : 'badge-pending'}>{q.status}</span>
                  </div>
                </button>
              ))}
              {queries.length === 0 && <p className="p-6 text-center text-sm text-[#8C8373]">No queries yet.</p>}
            </div>
          </div>
        )}

        {tab === 'students' && (
          <div className="card overflow-hidden">
            <div className="p-5 border-b border-[#E7E2D7]">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#8C8373]" />
                <input data-testid="platform-student-search" value={query} onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search students or libraries..." className="field pl-9" />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[760px]" data-testid="platform-students-table">
                <thead>
                  <tr className="th">
                    <th className="p-4">Student</th>
                    <th className="p-4">Library</th>
                    <th className="p-4">Shift</th>
                    <th className="p-4">Approval</th>
                    <th className="p-4">Status</th>
                    <th className="p-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.slice(0, 200).map((s) => (
                    <tr key={s.user_id} className="tr">
                      <td className="p-4"><div className="font-medium">{s.name}</div><div className="text-xs text-[#8C8373]">{s.email}</div></td>
                      <td className="p-4 text-sm">{s.library_name}</td>
                      <td className="p-4 text-sm">{s.shift || '—'}</td>
                      <td className="p-4"><span className="badge-neutral">{s.approval_status}</span></td>
                      <td className="p-4"><span className={(s.status || 'ACTIVE') === 'ACTIVE' ? 'badge-paid' : 'badge-overdue'}>{s.status || 'ACTIVE'}</span></td>
                      <td className="p-4 text-right">
                        <button data-testid={`view-student-${s.user_id}`}
                          onClick={() => setStudentDetailFor(s.user_id)}
                          className="mr-3 text-sky-700 hover:text-sky-800 text-sm font-semibold inline-flex items-center gap-1">
                          <Pencil className="w-3.5 h-3.5" /> Details
                        </button>
                        <button data-testid={`reset-student-pw-${s.user_id}`}
                          onClick={() => setResetPwFor({ user_id: s.user_id, name: s.name, email: s.email, role: 'Student' })}
                          className="mr-3 text-[#575146] hover:text-[#1E1A15] text-sm font-semibold inline-flex items-center gap-1">
                          <KeyRound className="w-3.5 h-3.5" /> Reset Password
                        </button>
                        <button data-testid={`toggle-user-${s.user_id}`} onClick={() => toggleUser(s)}
                          className={(s.status || 'ACTIVE') === 'ACTIVE' ? 'btn-danger' : 'btn-platform'}>
                          {(s.status || 'ACTIVE') === 'ACTIVE' ? 'Suspend' : 'Activate'}
                        </button>
                        <button data-testid={`delete-student-${s.user_id}`} title="Delete permanently"
                          onClick={() => setDeleteFor({ kind: 'student', id: s.user_id, name: s.name, sub: `${s.email} · ${s.library_name}`, word: 'DELETE' })}
                          className="ml-2 p-2 rounded-lg text-rose-600 hover:bg-rose-50 align-middle"><Trash2 className="w-4 h-4" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {deleteFor && <DeleteForeverModal target={deleteFor} onClose={() => setDeleteFor(null)} onDone={() => { setDeleteFor(null); load(); }} />}
      {payFor && <RecordPaymentModal row={payFor} onClose={() => setPayFor(null)} onDone={() => { setPayFor(null); load(); }} />}
      {rateFor && <ChangePlanModal row={rateFor} onClose={() => setRateFor(null)} onDone={() => { setRateFor(null); load(); }} />}
      {verifyFor && <RejectModal row={verifyFor} onClose={() => setVerifyFor(null)} onDone={(note) => verify(verifyFor.library_id, 'reject', note)} />}
      {openQuery && <PlatformQueryModal queryId={openQuery} onClose={() => { setOpenQuery(null); load(); }} />}
      {resetPwFor && <ResetPasswordModal target={resetPwFor} onClose={() => setResetPwFor(null)} onDone={() => setResetPwFor(null)} />}
      {libDetailFor && <LibraryDetailModal libraryId={libDetailFor} onClose={() => setLibDetailFor(null)} onDone={() => { setLibDetailFor(null); load(); }} />}
      {studentDetailFor && <StudentDetailModal userId={studentDetailFor} onClose={() => setStudentDetailFor(null)} onDone={() => { setStudentDetailFor(null); load(); }} />}

      <Toaster theme="light" position="bottom-right" />
    </div>
  );
};

const Stat = ({ label, value, icon }) => (
  <div className="card-pad flex items-start justify-between">
    <div>
      <p className="text-[10px] font-mono uppercase tracking-widest text-[#8C8373] mb-2">{label}</p>
      <p className="text-2xl font-serif font-bold">{value}</p>
    </div>
    <div className="p-2 bg-[#F5F0E6] rounded-lg">{icon}</div>
  </div>
);

const VerifBadge = ({ status }) => {
  const s = status || 'UNVERIFIED';
  const cls = s === 'VERIFIED' ? 'badge-paid' : s === 'REJECTED' ? 'badge-overdue' : 'badge-pending';
  return <span className={cls}>{s}</span>;
};

const RecordPaymentModal = ({ row, onClose, onDone }) => {
  const [amount, setAmount] = useState(row.subscription.monthly_amount);
  const [period, setPeriod] = useState(localDateValue().slice(0, 7));
  const [note, setNote] = useState('');
  const save = async () => {
    try {
      await axios.post(`${BACKEND_URL}/api/platform/libraries/${row.library_id}/subscription/record-payment`,
        { amount: Number(amount), period_month: period, method: 'MANUAL', note }, { withCredentials: true });
      toast.success('Payment recorded');
      onDone();
    } catch (err) { toast.error(err.response?.data?.detail || 'Failed'); }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="card p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()} data-testid="record-payment-modal">
        <div className="flex justify-between items-center mb-5">
          <h3 className="text-lg font-serif font-bold">Record Payment · {row.library_name}</h3>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        <div className="space-y-3">
          <label className="block"><span className="text-xs font-mono uppercase text-[#8C8373]">Amount (Rs)</span>
            <input data-testid="pay-amount" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="field mt-1" /></label>
          <label className="block"><span className="text-xs font-mono uppercase text-[#8C8373]">Period Month</span>
            <input data-testid="pay-period" type="month" value={period} onChange={(e) => setPeriod(e.target.value)} className="field mt-1" /></label>
          <label className="block"><span className="text-xs font-mono uppercase text-[#8C8373]">Note</span>
            <input data-testid="pay-note" value={note} onChange={(e) => setNote(e.target.value)} className="field mt-1" /></label>
        </div>
        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="btn-outline flex-1">Cancel</button>
          <button data-testid="pay-save" onClick={save} className="btn-platform flex-1">Record</button>
        </div>
      </div>
    </div>
  );
};

const ChangePlanModal = ({ row, onClose, onDone }) => {
  const [amount, setAmount] = useState(row.subscription.monthly_amount);
  const [status, setStatus] = useState(row.subscription.status);
  const [next, setNext] = useState(row.subscription.next_due_date || '');
  const save = async () => {
    try {
      await axios.put(`${BACKEND_URL}/api/platform/libraries/${row.library_id}/subscription`,
        { monthly_amount: Number(amount), status, next_due_date: next || null }, { withCredentials: true });
      toast.success('Subscription updated');
      onDone();
    } catch (err) { toast.error('Failed'); }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="card p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()} data-testid="change-plan-modal">
        <div className="flex justify-between items-center mb-5">
          <h3 className="text-lg font-serif font-bold">Change Plan · {row.library_name}</h3>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        <div className="space-y-3">
          <label className="block"><span className="text-xs font-mono uppercase text-[#8C8373]">Monthly Amount (Rs)</span>
            <input data-testid="plan-amount" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="field mt-1" /></label>
          <label className="block"><span className="text-xs font-mono uppercase text-[#8C8373]">Status</span>
            <select data-testid="plan-status" value={status} onChange={(e) => setStatus(e.target.value)} className="field mt-1">
              {['TRIAL', 'ACTIVE', 'DUE', 'OVERDUE', 'CANCELLED'].map((s) => <option key={s}>{s}</option>)}
            </select></label>
          <label className="block"><span className="text-xs font-mono uppercase text-[#8C8373]">Next Due Date</span>
            <input data-testid="plan-next" type="date" value={next} onChange={(e) => setNext(e.target.value)} className="field mt-1" /></label>
        </div>
        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="btn-outline flex-1">Cancel</button>
          <button data-testid="plan-save" onClick={save} className="btn-platform flex-1">Save</button>
        </div>
      </div>
    </div>
  );
};

const RejectModal = ({ row, onClose, onDone }) => {
  const [note, setNote] = useState('');
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="card p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()} data-testid="reject-modal">
        <div className="flex justify-between items-center mb-5">
          <h3 className="text-lg font-serif font-bold">Reject Verification · {row.name}</h3>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        <label className="block"><span className="text-xs font-mono uppercase text-[#8C8373]">Reason (visible to owner)</span>
          <textarea data-testid="reject-note" value={note} onChange={(e) => setNote(e.target.value)} rows={4} className="field mt-1 resize-none" /></label>
        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="btn-outline flex-1">Cancel</button>
          <button data-testid="reject-save" onClick={() => onDone(note)} className="btn-danger flex-1">Reject</button>
        </div>
      </div>
    </div>
  );
};

const PlatformQueryModal = ({ queryId, onClose }) => {
  const [thread, setThread] = useState(null);
  const [messages, setMessages] = useState([]);
  const [reply, setReply] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/platform/queries/${queryId}`, { withCredentials: true });
      setThread(res.data.thread);
      setMessages(res.data.messages);
    } catch (err) { toast.error('Failed to load'); onClose(); }
  }, [queryId, onClose]);

  useEffect(() => { load(); }, [load]);

  const send = async () => {
    if (!reply.trim()) return;
    try {
      await axios.post(`${BACKEND_URL}/api/platform/queries/${queryId}/reply`, { body: reply.trim() }, { withCredentials: true });
      setReply(''); load();
    } catch (err) { toast.error('Failed'); }
  };

  const close = async () => {
    try {
      await axios.post(`${BACKEND_URL}/api/platform/queries/${queryId}/close`, {}, { withCredentials: true });
      toast.success('Query closed'); onClose();
    } catch (err) { toast.error('Failed'); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="card p-6 w-full max-w-2xl max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()} data-testid="platform-query-modal">
        <div className="flex justify-between items-center mb-4">
          <div>
            <h3 className="text-lg font-serif font-bold">{thread?.subject}</h3>
            <p className="text-xs text-[#8C8373]">{thread?.library_name} · {thread?.owner_name} · {thread?.status}</p>
          </div>
          <div className="flex items-center gap-2">
            {thread?.status !== 'CLOSED' && (
              <button data-testid="close-query-btn" onClick={close} className="text-xs text-rose-600 hover:text-rose-700 font-semibold">Close</button>
            )}
            <button onClick={onClose}><X className="w-5 h-5" /></button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto space-y-3 py-4 border-y border-[#E7E2D7]">
          {messages.map((m) => (
            <div key={m.message_id} className={`p-3 rounded-xl max-w-[80%] ${m.sender_role === 'SUPER_ADMIN' ? 'ml-auto bg-indigo-50 border border-indigo-100' : 'bg-[#F5F0E6] border border-[#E7E2D7]'}`}>
              <p className="text-[10px] font-mono uppercase tracking-widest text-[#8C8373] mb-1">
                {m.sender_role === 'SUPER_ADMIN' ? 'You (Platform)' : 'Owner'} · {new Date(m.created_at).toLocaleString()}
              </p>
              <p className="text-sm whitespace-pre-wrap">{m.body}</p>
            </div>
          ))}
        </div>
        <div className="flex gap-2 mt-4">
          <textarea data-testid="platform-reply-input" value={reply} onChange={(e) => setReply(e.target.value)} rows={2} placeholder="Reply..." className="field flex-1 resize-none" />
          <button data-testid="platform-reply-send" onClick={send} className="btn-platform"><Send className="w-4 h-4" /></button>
        </div>
      </div>
    </div>
  );
};

const ResetPasswordModal = ({ target, onClose, onDone }) => {
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (pw.length < 4) { toast.error('Password must be at least 4 characters'); return; }
    if (pw !== confirm) { toast.error('Passwords do not match'); return; }
    if (!target.user_id) { toast.error('Missing user'); return; }
    setSaving(true);
    try {
      await axios.post(`${BACKEND_URL}/api/platform/users/${target.user_id}/reset-password`,
        { new_password: pw }, { withCredentials: true });
      toast.success(`Password updated for ${target.name}`);
      onDone();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to reset password');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="card p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()} data-testid="reset-password-modal">
        <div className="flex justify-between items-center mb-5">
          <div>
            <h3 className="text-lg font-serif font-bold flex items-center gap-2"><KeyRound className="w-4 h-4" /> Reset Password</h3>
            <p className="text-xs text-[#8C8373] mt-1">{target.role}: {target.name} · {target.email}</p>
          </div>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        <div className="space-y-3">
          <label className="block"><span className="text-xs font-mono uppercase text-[#8C8373]">New Password</span>
            <input data-testid="reset-pw-input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} className="field mt-1" autoFocus /></label>
          <label className="block"><span className="text-xs font-mono uppercase text-[#8C8373]">Confirm Password</span>
            <input data-testid="reset-pw-confirm" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="field mt-1" /></label>
        </div>
        <p className="text-xs text-[#8C8373] mt-3">This immediately signs the user out of all devices. Share the new password with them securely.</p>
        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="btn-outline flex-1">Cancel</button>
          <button data-testid="reset-pw-save" onClick={save} disabled={saving} className="btn-platform flex-1">
            {saving ? 'Saving...' : 'Update Password'}
          </button>
        </div>
      </div>
    </div>
  );
};

const LibraryDetailModal = ({ libraryId, onClose, onDone }) => {
  const [lib, setLib] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await axios.get(`${BACKEND_URL}/api/platform/libraries/${libraryId}/detail`, { withCredentials: true });
        setLib(res.data);
        setForm({
          name: res.data.name || '', address: res.data.address || '', city: res.data.city || '',
          state: res.data.state || '', country: res.data.country || '', pincode: res.data.pincode || '',
          phone: res.data.phone || '', contact_email: res.data.contact_email || '',
          opens_at: res.data.opens_at || '', closes_at: res.data.closes_at || '',
          maps_link: res.data.maps_link || '', description: res.data.description || '',
          is_listed: !!res.data.is_listed,
        });
      } catch (err) { toast.error('Failed to load library'); onClose(); }
    })();
  }, [libraryId, onClose]);

  const save = async () => {
    setSaving(true);
    try {
      await axios.put(`${BACKEND_URL}/api/platform/libraries/${libraryId}/details`, form, { withCredentials: true });
      toast.success('Library updated');
      onDone();
    } catch (err) { toast.error(err.response?.data?.detail || 'Failed'); } finally { setSaving(false); }
  };

  const F = (label, key, type = 'text') => (
    <label className="block"><span className="text-xs font-mono uppercase text-[#8C8373]">{label}</span>
      <input data-testid={`lib-field-${key}`} type={type} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="field mt-1" /></label>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="card p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()} data-testid="library-detail-modal">
        <div className="flex justify-between items-start mb-5">
          <div>
            <h3 className="text-lg font-serif font-bold flex items-center gap-2"><Building2 className="w-4 h-4" /> {lib?.name}</h3>
            <p className="text-xs text-[#8C8373] mt-1">
              <span className="code-chip">{lib?.code}</span> · Owner: {lib?.owner?.name} ({lib?.owner?.email}) · {lib?.student_count} students · {lib?.seat_count} seats
            </p>
          </div>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        {form && (
          <div className="space-y-3">
            {F('Library Name', 'name')}
            <div className="grid grid-cols-2 gap-3">{F('Phone', 'phone')}{F('Contact Email', 'contact_email', 'email')}</div>
            {F('Address', 'address')}
            <div className="grid grid-cols-2 gap-3">{F('City', 'city')}{F('State', 'state')}</div>
            <div className="grid grid-cols-2 gap-3">{F('Country', 'country')}{F('Pincode', 'pincode')}</div>
            <div className="grid grid-cols-2 gap-3">{F('Opens At', 'opens_at')}{F('Closes At', 'closes_at')}</div>
            {F('Google Maps Link', 'maps_link')}
            <label className="block"><span className="text-xs font-mono uppercase text-[#8C8373]">Description</span>
              <textarea data-testid="lib-field-description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} className="field mt-1 resize-none" /></label>
            <label className="flex items-center gap-2 text-sm">
              <input data-testid="lib-field-is_listed" type="checkbox" checked={form.is_listed} onChange={(e) => setForm({ ...form, is_listed: e.target.checked })} />
              Listed in public directory
            </label>
          </div>
        )}
        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="btn-outline flex-1">Cancel</button>
          <button data-testid="lib-detail-save" onClick={save} disabled={saving} className="btn-platform flex-1">{saving ? 'Saving...' : 'Save Changes'}</button>
        </div>
      </div>
    </div>
  );
};

const StudentDetailModal = ({ userId, onClose, onDone }) => {
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await axios.get(`${BACKEND_URL}/api/platform/students/${userId}/detail`, { withCredentials: true });
        setData(res.data);
        const s = res.data.student;
        setForm({
          name: s.name || '', phone: s.phone || '', shift: s.shift || 'Morning',
          monthly_fee: s.monthly_fee ?? '', joining_date: s.joining_date || '',
        });
      } catch (err) { toast.error('Failed to load student'); onClose(); }
    })();
  }, [userId, onClose]);

  const save = async () => {
    setSaving(true);
    try {
      await axios.put(`${BACKEND_URL}/api/platform/students/${userId}/details`, {
        name: form.name, phone: form.phone, shift: form.shift,
        ...(data?.student?.fee_plan?.type !== 'EMI' && form.monthly_fee !== '' && String(form.monthly_fee) !== String(data?.student?.monthly_fee ?? '') ? { monthly_fee: Number(form.monthly_fee) } : {}), joining_date: form.joining_date || null,
      }, { withCredentials: true });
      toast.success('Student updated');
      onDone();
    } catch (err) { toast.error(apiFeeError(err, 'Failed to update student')); } finally { setSaving(false); }
  };

  const s = data?.student;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="card p-6 w-full max-w-xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()} data-testid="platform-student-detail-modal">
        <div className="flex justify-between items-start mb-5">
          <div>
            <h3 className="text-lg font-serif font-bold flex items-center gap-2"><Users className="w-4 h-4" /> {s?.name}</h3>
            <p className="text-xs text-[#8C8373] mt-1">{s?.email} · {data?.library_name} · {s?.student_number || '—'}</p>
          </div>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        {data && form && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-[#FBF9F5] rounded-lg p-3 border border-[#E7E2D7]"><p className="text-[10px] font-mono uppercase text-[#8C8373]">Paid</p><p className="text-sm font-bold text-emerald-700">Rs {data.total_paid}</p></div>
              <div className="bg-[#FBF9F5] rounded-lg p-3 border border-[#E7E2D7]"><p className="text-[10px] font-mono uppercase text-[#8C8373]">Outstanding</p><p className="text-sm font-bold text-rose-700">Rs {data.total_pending}</p></div>
              <div className="bg-[#FBF9F5] rounded-lg p-3 border border-[#E7E2D7]"><p className="text-[10px] font-mono uppercase text-[#8C8373]">Days</p><p className="text-sm font-bold">{data.attendance_days}</p></div>
            </div>
            <label className="block"><span className="text-xs font-mono uppercase text-[#8C8373]">Name</span>
              <input data-testid="stu-field-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="field mt-1" /></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block"><span className="text-xs font-mono uppercase text-[#8C8373]">Phone</span>
                <input data-testid="stu-field-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="field mt-1" /></label>
              <label className="block"><span className="text-xs font-mono uppercase text-[#8C8373]">Shift</span>
                <select data-testid="stu-field-shift" value={form.shift} onChange={(e) => setForm({ ...form, shift: e.target.value })} className="field mt-1">
                  <option>Morning</option><option>Evening</option><option>Full Day</option>
                </select></label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {s.fee_plan?.type === 'EMI' ? <p data-testid="platform-student-emi" className="text-sm">Owner-set EMI: Rs {s.fee_plan.total_fee} total in {s.fee_plan.installment_count} installments</p> : <label className="block"><span className="text-xs font-mono uppercase text-[#8C8373]">Monthly Fee</span>
                <input data-testid="stu-field-fee" type="number" min="0" step="0.01" value={form.monthly_fee} onChange={(e) => setForm({ ...form, monthly_fee: e.target.value })} className="field mt-1" /></label>}
              <label className="block"><span className="text-xs font-mono uppercase text-[#8C8373]">Joining Date</span>
                <input data-testid="stu-field-joining" type="date" value={form.joining_date || ''} onChange={(e) => setForm({ ...form, joining_date: e.target.value })} className="field mt-1" /></label>
            </div>
          </div>
        )}
        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="btn-outline flex-1">Cancel</button>
          <button data-testid="stu-detail-save" onClick={save} disabled={saving} className="btn-platform flex-1">{saving ? 'Saving...' : 'Save Changes'}</button>
        </div>
      </div>
    </div>
  );
};

export default PlatformConsole;
