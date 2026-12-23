import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { QRCodeSVG } from 'qrcode.react';
import { Plus, Trash2, Edit2, LogIn, LogOut, X, Printer, ScanLine, CalendarDays, Users, Download, ClipboardCheck } from 'lucide-react';
import { generatePayslip } from '../lib/pdfGenerator';
import { StaffLeavesApproval } from './StaffSelfPanels';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const roleColor = {
  PRESENT: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  CHECKED_OUT: 'text-[#C2410C] bg-[#FFF7ED] border-[#FFEDD5]',
  ABSENT: 'text-rose-700 bg-rose-50 border-rose-200',
  NOT_MARKED: 'text-[#8C8373] bg-[#F5F0E6] border-[#E7E2D7]',
};

const StaffPanel = ({ canCreate = true }) => {
  const [tab, setTab] = useState('team');
  const [staff, setStaff] = useState([]);
  const [addOpen, setAddOpen] = useState(false);
  const [editStaff, setEditStaff] = useState(null);
  const [logStaff, setLogStaff] = useState(null);
  const [qrStaff, setQrStaff] = useState(null);
  const [register, setRegister] = useState(null);
  const [pendingLeaves, setPendingLeaves] = useState(0);

  const loadStaff = useCallback(async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/staff`, { withCredentials: true });
      setStaff(res.data);
    } catch (err) { toast.error('Failed to load staff'); }
  }, []);

  const loadRegister = useCallback(async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/staff/attendance/today`, { withCredentials: true });
      setRegister(res.data);
    } catch (err) { /* ignore */ }
  }, []);

  const loadPendingLeaves = useCallback(async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/staff/leaves`, { withCredentials: true });
      setPendingLeaves(res.data.filter((l) => l.status === 'PENDING').length);
    } catch (err) { /* ignore */ }
  }, []);

  useEffect(() => { loadStaff(); loadRegister(); loadPendingLeaves(); }, [loadStaff, loadRegister, loadPendingLeaves]);

  const removeStaff = async (s) => {
    if (!window.confirm(`Remove ${s.name} from staff?`)) return;
    try {
      await axios.delete(`${BACKEND_URL}/api/staff/${s.staff_id}`, { withCredentials: true });
      toast.success(`${s.name} removed`);
      loadStaff(); loadRegister();
    } catch (err) { toast.error('Failed to remove staff'); }
  };

  const checkIn = async (s) => {
    try {
      await axios.post(`${BACKEND_URL}/api/staff/${s.staff_id}/check-in`, {}, { withCredentials: true });
      toast.success(`${s.name} checked in`);
      loadStaff(); loadRegister();
    } catch (err) { toast.error(err.response?.data?.detail || 'Check-in failed'); }
  };

  const checkOut = async (s) => {
    try {
      await axios.post(`${BACKEND_URL}/api/staff/${s.staff_id}/check-out`, {}, { withCredentials: true });
      toast.success(`${s.name} checked out`);
      loadStaff(); loadRegister();
    } catch (err) { toast.error(err.response?.data?.detail || 'Check-out failed'); }
  };

  const markAbsent = async (s) => {
    try {
      await axios.post(`${BACKEND_URL}/api/staff/${s.staff_id}/mark-absent`, {}, { withCredentials: true });
      toast.success(`${s.name} marked absent`);
      loadRegister();
    } catch (err) { toast.error('Failed'); }
  };

  return (
    <div className="space-y-5" data-testid="staff-panel">
      <div className="flex flex-col sm:flex-row justify-between gap-4">
        <div className="tabbar">
          <button data-testid="staff-tab-team" onClick={() => setTab('team')} className={tab === 'team' ? 'tab-on' : 'tab'}>
            <Users className="w-4 h-4" /> Team ({staff.length})
          </button>
          <button data-testid="staff-tab-register" onClick={() => setTab('register')} className={tab === 'register' ? 'tab-on' : 'tab'}>
            <CalendarDays className="w-4 h-4" /> Today's Register
          </button>
          <button data-testid="staff-tab-leaves" onClick={() => setTab('leaves')} className={tab === 'leaves' ? 'tab-on' : 'tab'}>
            <ClipboardCheck className="w-4 h-4" /> Leaves
            {pendingLeaves > 0 && <span className="ml-1 px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold">{pendingLeaves}</span>}
          </button>
        </div>
        {tab === 'team' && canCreate && (
          <button data-testid="add-staff-btn" onClick={() => setAddOpen(true)} className="btn-owner">
            <Plus className="w-4 h-4" /> Add Staff
          </button>
        )}
      </div>

      {tab === 'team' && (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left min-w-[820px]">
              <thead>
                <tr className="th">
                  <th className="p-4">Staff</th>
                  <th className="p-4">Role</th>
                  <th className="p-4">Phone</th>
                  <th className="p-4">Wage</th>
                  <th className="p-4">Today</th>
                  <th className="p-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((s) => (
                  <tr key={s.staff_id} data-testid={`staff-row-${s.staff_id}`} className={`tr ${s.is_active ? '' : 'opacity-60'}`}>
                    <td className="p-4">
                      <div className="font-semibold text-sm">{s.name}</div>
                      <div className="text-xs text-[#8C8373]">{s.email || '—'}</div>
                    </td>
                    <td className="p-4 text-sm">{s.role}</td>
                    <td className="p-4 text-sm text-[#575146]">{s.phone || '—'}</td>
                    <td className="p-4 text-sm font-mono">Rs {s.wage ?? 0}</td>
                    <td className="p-4">
                      {s.today ? (
                        <span className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] rounded-full border ${roleColor[s.today.status] || roleColor.NOT_MARKED}`}>
                          {s.today.status}
                        </span>
                      ) : (
                        <span className="badge-neutral">NOT_MARKED</span>
                      )}
                    </td>
                    <td className="p-4 text-right whitespace-nowrap">
                      <button data-testid={`staff-qr-${s.staff_id}`} onClick={() => setQrStaff(s)}
                        className="text-[#4338CA] hover:text-[#3730A3] text-sm">QR</button>
                      <button data-testid={`staff-log-${s.staff_id}`} onClick={() => setLogStaff(s)}
                        className="ml-3 text-sky-700 hover:text-sky-800 text-sm">Log</button>
                      {(!s.today || s.today.status === 'ABSENT') && (
                        <button data-testid={`staff-checkin-${s.staff_id}`} onClick={() => checkIn(s)}
                          className="ml-3 text-emerald-700 hover:text-emerald-800 text-sm">Check In</button>
                      )}
                      {s.today && s.today.status === 'PRESENT' && (
                        <button data-testid={`staff-checkout-${s.staff_id}`} onClick={() => checkOut(s)}
                          className="ml-3 text-[#C2410C] hover:text-[#9A3412] text-sm">Check Out</button>
                      )}
                      <button data-testid={`staff-edit-${s.staff_id}`} onClick={() => setEditStaff(s)}
                        className="ml-3 text-[#575146] hover:text-[#1E1A15] text-sm inline-flex items-center gap-1">
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button data-testid={`staff-remove-${s.staff_id}`} onClick={() => removeStaff(s)}
                        className="ml-3 text-rose-600 hover:text-rose-700 text-sm inline-flex items-center gap-1">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {staff.length === 0 && (
                  <tr><td colSpan="6" className="p-8 text-center text-sm text-[#8C8373]">
                    No staff added yet. Click "Add Staff" to build your team.
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'register' && register && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatChip label="Present" value={register.counts.present} color="emerald" />
            <StatChip label="Checked Out" value={register.counts.checked_out} color="amber" />
            <StatChip label="Absent" value={register.counts.absent} color="rose" />
            <StatChip label="Not Marked" value={register.counts.not_marked} color="slate" />
          </div>
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[720px]" data-testid="staff-register-table">
                <thead>
                  <tr className="th">
                    <th className="p-4">Staff</th>
                    <th className="p-4">Role</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Check In</th>
                    <th className="p-4">Check Out</th>
                    <th className="p-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {register.staff.map((s) => (
                    <tr key={s.staff_id} className="tr">
                      <td className="p-4"><div className="font-semibold text-sm">{s.name}</div></td>
                      <td className="p-4 text-sm">{s.role}</td>
                      <td className="p-4">
                        <span className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] rounded-full border ${roleColor[s.status] || roleColor.NOT_MARKED}`}>
                          {s.status}
                        </span>
                      </td>
                      <td className="p-4 text-xs font-mono text-[#575146]">{s.check_in_time ? new Date(s.check_in_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                      <td className="p-4 text-xs font-mono text-[#575146]">{s.check_out_time ? new Date(s.check_out_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                      <td className="p-4 text-right whitespace-nowrap">
                        {(s.status === 'NOT_MARKED' || s.status === 'ABSENT') && (
                          <button data-testid={`reg-checkin-${s.staff_id}`} onClick={() => checkIn(s)}
                            className="text-emerald-700 hover:text-emerald-800 text-sm">
                            <LogIn className="w-3.5 h-3.5 inline mr-1" /> Present
                          </button>
                        )}
                        {s.status === 'PRESENT' && (
                          <button data-testid={`reg-checkout-${s.staff_id}`} onClick={() => checkOut(s)}
                            className="text-[#C2410C] hover:text-[#9A3412] text-sm">
                            <LogOut className="w-3.5 h-3.5 inline mr-1" /> Check Out
                          </button>
                        )}
                        {s.status !== 'ABSENT' && (
                          <button data-testid={`reg-absent-${s.staff_id}`} onClick={() => markAbsent(s)}
                            className="ml-3 text-rose-600 hover:text-rose-700 text-sm">Absent</button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {register.staff.length === 0 && (
                    <tr><td colSpan="6" className="p-8 text-center text-sm text-[#8C8373]">Add staff to see them on the register.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'leaves' && <StaffLeavesApproval onChange={loadPendingLeaves} />}

      {addOpen && <StaffFormModal onClose={() => setAddOpen(false)} onSaved={() => { setAddOpen(false); loadStaff(); loadRegister(); }} />}
      {editStaff && <StaffFormModal staff={editStaff} onClose={() => setEditStaff(null)} onSaved={() => { setEditStaff(null); loadStaff(); }} />}
      {logStaff && <StaffLogModal staff={logStaff} onClose={() => setLogStaff(null)} />}
      {qrStaff && <StaffQrModal staff={qrStaff} onClose={() => setQrStaff(null)} />}
    </div>
  );
};

const StatChip = ({ label, value, color }) => (
  <div className="card-pad">
    <p className="text-[10px] font-mono uppercase tracking-widest text-[#8C8373]">{label}</p>
    <p className={`text-2xl font-serif font-bold mt-1 ${
      color === 'emerald' ? 'text-emerald-700' :
      color === 'amber' ? 'text-[#C2410C]' :
      color === 'rose' ? 'text-rose-700' : 'text-[#575146]'}`}>{value}</p>
  </div>
);

const PayRow = ({ label, value, color, bold }) => (
  <div>
    <p className="text-[10px] font-mono uppercase tracking-widest text-[#8C8373]">{label}</p>
    <p className={`mt-1 font-serif ${bold ? 'text-xl font-bold' : 'text-base font-semibold'} ${
      color === 'emerald' ? 'text-emerald-700' :
      color === 'rose' ? 'text-rose-700' : 'text-[#1E1A15]'}`}>{value}</p>
  </div>
);

const StaffFormModal = ({ staff, onClose, onSaved }) => {
  const [name, setName] = useState(staff?.name || '');
  const [phone, setPhone] = useState(staff?.phone || '');
  const [email, setEmail] = useState(staff?.email || '');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState(staff?.role || 'Staff');
  const [wage, setWage] = useState(staff?.wage || '');
  const isEdit = !!staff;

  const save = async () => {
    if (!name.trim()) { toast.error('Name is required'); return; }
    if (!isEdit && (!email.trim() || !password)) {
      toast.error('Email and password are required to create a staff login'); return;
    }
    const payload = { name: name.trim(), phone: phone.trim() || null, email: email.trim() || null, role, wage: wage ? Number(wage) : null };
    if (password) payload.password = password;
    try {
      if (isEdit) {
        await axios.put(`${BACKEND_URL}/api/staff/${staff.staff_id}`, payload, { withCredentials: true });
        toast.success('Staff updated');
      } else {
        await axios.post(`${BACKEND_URL}/api/staff`, payload, { withCredentials: true });
        toast.success('Staff added — they can sign in with the email and password you just set');
      }
      onSaved();
    } catch (err) { toast.error(err.response?.data?.detail || 'Failed to save'); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="card p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()} data-testid="staff-form-modal">
        <div className="flex justify-between items-center mb-5">
          <h3 className="text-lg font-serif font-bold">{isEdit ? 'Edit Staff' : 'Add Staff'}</h3>
          <button onClick={onClose} className="text-[#8C8373] hover:text-[#1E1A15]"><X className="w-5 h-5" /></button>
        </div>
        <div className="space-y-3">
          <Field label="Name *"><input data-testid="staff-name-input" value={name} onChange={(e) => setName(e.target.value)} className="field" /></Field>
          <Field label={isEdit ? 'Email' : 'Login Email *'}><input data-testid="staff-email-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field" disabled={isEdit} /></Field>
          <Field label={isEdit ? 'Reset Password (leave blank to keep)' : 'Login Password *'}>
            <input data-testid="staff-password-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder={isEdit ? '••••••••' : 'Min 6 characters'} className="field" />
          </Field>
          <Field label="Phone"><input data-testid="staff-phone-input" value={phone} onChange={(e) => setPhone(e.target.value)} className="field" /></Field>
          <Field label="Role / Alias">
            <select data-testid="staff-role-input" value={role} onChange={(e) => setRole(e.target.value)} className="field">
              {['Staff', 'Manager', 'Librarian', 'Guard', 'Cleaner', 'Attendant'].map((r) => <option key={r}>{r}</option>)}
            </select>
          </Field>
          <p className="text-[11px] text-[#8C8373] leading-relaxed bg-[#F5F0E6] p-2 rounded-lg">
            <strong>Manager</strong> role can manage other staff and see all sections. Any other role only sees attendance, students, books, fees, messages and their own leaves.
          </p>
          <Field label="Monthly Wage (Rs)"><input data-testid="staff-wage-input" type="number" value={wage} onChange={(e) => setWage(e.target.value)} className="field" /></Field>
        </div>
        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="btn-outline flex-1">Cancel</button>
          <button data-testid="staff-save-btn" onClick={save} className="btn-owner flex-1">{isEdit ? 'Save' : 'Add'}</button>
        </div>
      </div>
    </div>
  );
};

const Field = ({ label, children }) => (
  <label className="block">
    <span className="text-xs font-mono uppercase tracking-widest text-[#8C8373]">{label}</span>
    <div className="mt-1">{children}</div>
  </label>
);

const StaffQrModal = ({ staff, onClose }) => {
  const attendUrl = `${window.location.origin}/staff-attend/${staff.staff_code}`;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="card p-6 w-full max-w-md text-center" onClick={(e) => e.stopPropagation()} data-testid="staff-qr-modal">
        <div className="flex justify-between items-center mb-5">
          <h3 className="text-lg font-serif font-bold">{staff.name} — Attendance QR</h3>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        <div className="inline-block bg-white p-5 rounded-2xl border border-[#E7E2D7]">
          <QRCodeSVG value={attendUrl} size={200} level="M" />
        </div>
        <p className="mt-4 text-xs font-mono text-[#C2410C] break-all">{attendUrl}</p>
        <p className="mt-3 text-xs text-[#575146]">Print this and give to {staff.name}. They can scan to self check-in/out.</p>
        <button onClick={() => window.print()} className="btn-outline mt-4">
          <Printer className="w-4 h-4" /> Print
        </button>
      </div>
    </div>
  );
};

const StaffLogModal = ({ staff, onClose }) => {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [log, setLog] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await axios.get(`${BACKEND_URL}/api/staff/${staff.staff_id}/log?month=${month}`, { withCredentials: true });
        setLog(res.data);
      } catch (err) { toast.error('Failed to load log'); }
    })();
  }, [staff.staff_id, month]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="card p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()} data-testid="staff-log-modal">
        <div className="flex justify-between items-center mb-5">
          <div>
            <h3 className="text-lg font-serif font-bold">{staff.name} — Attendance Log</h3>
            <p className="text-xs text-[#8C8373]">{staff.role}</p>
          </div>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        <input data-testid="staff-log-month" type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="field w-auto mb-5" />
        {log && (
          <>
            <div className="grid grid-cols-3 gap-3 mb-5">
              <StatChip label="Present" value={log.summary.present} color="emerald" />
              <StatChip label="Absent" value={log.summary.absent} color="rose" />
              <StatChip label="Days" value={log.summary.days_in_month} color="slate" />
            </div>

            {log.payroll && log.payroll.gross_wage > 0 && (
              <div className="card-pad mb-5 border-l-4 border-l-emerald-500" data-testid="staff-payslip-card">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                  <div>
                    <p className="text-[10px] font-mono uppercase tracking-widest text-[#8C8373]">Payslip · {log.payroll.month_label}</p>
                    <p className="text-lg font-serif font-bold">{log.payroll.payslip_number}</p>
                  </div>
                  <button data-testid="download-payslip-btn" onClick={() => generatePayslip(log.payroll, staff)}
                    className="btn-owner">
                    <Download className="w-4 h-4" /> Download Payslip
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                  <PayRow label="Gross Wage" value={`Rs ${log.payroll.gross_wage.toFixed(2)}`} />
                  <PayRow label="Per-Day Rate" value={`Rs ${log.payroll.per_day_rate.toFixed(2)}`} />
                  <PayRow label={`Absent Days (× ${log.payroll.absent_days})`} value={`- Rs ${log.payroll.deduction.toFixed(2)}`} color="rose" />
                  <PayRow label="Net Pay" value={`Rs ${log.payroll.net_pay.toFixed(2)}`} color="emerald" bold />
                </div>
              </div>
            )}
            {log.payroll && log.payroll.gross_wage === 0 && (
              <p className="text-xs text-[#8C8373] bg-[#F5F0E6] p-3 rounded-lg mb-5" data-testid="staff-no-wage">
                Set a monthly wage on this staff member to generate a payslip.
              </p>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="th">
                    <th className="p-3 text-left">Date</th>
                    <th className="p-3 text-left">Status</th>
                    <th className="p-3 text-left">In</th>
                    <th className="p-3 text-left">Out</th>
                    <th className="p-3 text-left">Method</th>
                  </tr>
                </thead>
                <tbody>
                  {log.records.map((r) => (
                    <tr key={r.attendance_id} className="tr">
                      <td className="p-3 font-mono text-xs">{r.date}</td>
                      <td className="p-3">
                        <span className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] rounded-full border ${roleColor[r.status] || roleColor.NOT_MARKED}`}>
                          {r.status}
                        </span>
                      </td>
                      <td className="p-3 font-mono text-xs">{r.check_in_time ? new Date(r.check_in_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                      <td className="p-3 font-mono text-xs">{r.check_out_time ? new Date(r.check_out_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                      <td className="p-3 text-xs">{r.method}</td>
                    </tr>
                  ))}
                  {log.records.length === 0 && (
                    <tr><td colSpan="5" className="p-6 text-center text-sm text-[#8C8373]">No attendance recorded this month.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default StaffPanel;
