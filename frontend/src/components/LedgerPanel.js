import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { Plus, TrendingUp, TrendingDown, Wallet, Check, Undo2, Trash2, X, Edit2, IndianRupee, Download, Receipt, Bell, Phone, Mail, Eye } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { generateBalanceSheet } from '../lib/pdfGenerator';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const PERIOD_LABELS = { monthly: 'Monthly', quarterly: 'Quarterly', yearly: 'Yearly' };

const LedgerPanel = ({ isOwner }) => {
  const { user } = useAuth();
  const [tab, setTab] = useState('sheet');
  const [period, setPeriod] = useState('monthly');
  const [year, setYear] = useState(new Date().getFullYear());
  const [monthFilter, setMonthFilter] = useState('');  // YYYY-MM, empty = all
  const [sheet, setSheet] = useState(null);
  const [entries, setEntries] = useState([]);
  const [cats, setCats] = useState({ income: [], expense: [] });
  const [showAdd, setShowAdd] = useState(false);
  const [edit, setEdit] = useState(null);
  const [showDebtors, setShowDebtors] = useState(false);
  const [monthDetail, setMonthDetail] = useState(null);  // period key like "2026-09"

  const load = useCallback(async () => {
    try {
      const [s, e, c] = await Promise.all([
        axios.get(`${BACKEND_URL}/api/ledger/balance-sheet?period=${period}&year=${year}`, { withCredentials: true }),
        axios.get(`${BACKEND_URL}/api/ledger?date_from=${year}-01-01&date_to=${year}-12-31`, { withCredentials: true }),
        axios.get(`${BACKEND_URL}/api/ledger/categories`, { withCredentials: true }),
      ]);
      setSheet(s.data); setEntries(e.data); setCats(c.data);
    } catch (err) { toast.error(err.response?.data?.detail || 'Failed to load ledger'); }
  }, [period, year]);

  useEffect(() => { load(); }, [load]);

  const approve = async (e) => {
    try { await axios.post(`${BACKEND_URL}/api/ledger/${e.entry_id}/approve`, {}, { withCredentials: true }); toast.success('Entry approved'); load(); }
    catch (err) { toast.error(err.response?.data?.detail || 'Failed'); }
  };
  const undo = async (e) => {
    if (!window.confirm('Undo this pending entry?')) return;
    try { await axios.post(`${BACKEND_URL}/api/ledger/${e.entry_id}/undo`, {}, { withCredentials: true }); toast.success('Entry undone'); load(); }
    catch (err) { toast.error(err.response?.data?.detail || 'Failed'); }
  };
  const remove = async (e) => {
    if (!window.confirm('Delete this entry?')) return;
    try { await axios.delete(`${BACKEND_URL}/api/ledger/${e.entry_id}`, { withCredentials: true }); toast.success('Deleted'); load(); }
    catch (err) { toast.error(err.response?.data?.detail || 'Failed'); }
  };

  const pending = entries.filter((e) => e.status === 'PENDING');
  const filteredEntries = monthFilter ? entries.filter((e) => e.entry_date.startsWith(monthFilter)) : entries;

  // When a month filter is active, recompute headline KPIs for that month only.
  const focusStats = React.useMemo(() => {
    if (!monthFilter) return null;
    const income = filteredEntries.filter((e) => e.status === 'ACTIVE' && e.kind === 'INCOME').reduce((s, e) => s + e.amount, 0);
    const expense = filteredEntries.filter((e) => e.status === 'ACTIVE' && e.kind === 'EXPENSE').reduce((s, e) => s + e.amount, 0);
    return {
      income: Math.round(income * 100) / 100,
      expense: Math.round(expense * 100) / 100,
      net: Math.round((income - expense) * 100) / 100,
    };
  }, [filteredEntries, monthFilter]);
  const focusLabel = monthFilter ? new Date(monthFilter + '-01').toLocaleString('default', { month: 'long', year: 'numeric' }) : null;

  // Build 12-month bar chart data for the current year (always monthly regardless of period tab)
  const chartData = React.useMemo(() => {
    const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
    const acc = Object.fromEntries(months.map((m) => [m, { income: 0, expense: 0 }]));
    entries.filter((e) => e.status === 'ACTIVE').forEach((e) => {
      const m = e.entry_date.slice(0, 7);
      if (acc[m]) {
        if (e.kind === 'INCOME') acc[m].income += e.amount;
        else acc[m].expense += e.amount;
      }
    });
    const max = Math.max(1, ...months.map((m) => Math.max(acc[m].income, acc[m].expense)));
    return { months, acc, max };
  }, [entries, year]);

  return (
    <div className="space-y-6" data-testid="ledger-panel">
      <div className="flex flex-col sm:flex-row justify-between gap-4">
        <div className="flex flex-wrap gap-3 items-center">
          <div className="tabbar">
            {['monthly', 'quarterly', 'yearly'].map((p) => (
              <button key={p} data-testid={`period-${p}`} onClick={() => setPeriod(p)} className={period === p ? 'tab-on' : 'tab'}>
                {PERIOD_LABELS[p]}
              </button>
            ))}
          </div>
          <input data-testid="ledger-year-input" type="number" value={year} onChange={(e) => setYear(parseInt(e.target.value) || new Date().getFullYear())}
            className="field w-28" />
          <input data-testid="ledger-month-input" type="month" value={monthFilter}
            onChange={(e) => {
              setMonthFilter(e.target.value);
              if (e.target.value) setYear(parseInt(e.target.value.slice(0, 4)));
            }}
            className="field w-40" placeholder="Any month" />
          {monthFilter && (
            <button data-testid="clear-month-btn" onClick={() => setMonthFilter('')} className="text-xs text-[#C2410C] hover:text-[#9A3412]">
              Show full year
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button data-testid="export-sheet-btn" onClick={() => sheet && generateBalanceSheet(sheet, user?.library)} className="btn-outline">
            <Download className="w-4 h-4" /> Export PDF
          </button>
          <button data-testid="add-entry-btn" onClick={() => setShowAdd(true)} className="btn-owner">
            <Plus className="w-4 h-4" /> Add Entry
          </button>
        </div>
      </div>

      {sheet && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatBig label={focusStats ? `Income · ${focusLabel}` : 'Total Income'}
            value={`Rs ${(focusStats ? focusStats.income : sheet.totals.income).toLocaleString()}`}
            icon={<TrendingUp className="w-5 h-5 text-emerald-700" />} color="emerald" />
          <StatBig label={focusStats ? `Expense · ${focusLabel}` : 'Total Expense'}
            value={`Rs ${(focusStats ? focusStats.expense : sheet.totals.expense).toLocaleString()}`}
            icon={<TrendingDown className="w-5 h-5 text-rose-600" />} color="rose" />
          <StatBig label={(focusStats ? focusStats.net : sheet.totals.net) >= 0 ? 'Net Profit' : 'Net Loss'}
            value={`Rs ${Math.abs(focusStats ? focusStats.net : sheet.totals.net).toLocaleString()}`}
            icon={<Wallet className={`w-5 h-5 ${(focusStats ? focusStats.net : sheet.totals.net) >= 0 ? 'text-emerald-700' : 'text-rose-600'}`} />}
            color={(focusStats ? focusStats.net : sheet.totals.net) >= 0 ? 'emerald' : 'rose'} />
          <StatBig label="Accounts Receivable"
            value={`Rs ${(sheet.accounts_receivable?.amount || 0).toLocaleString()}`}
            icon={<Receipt className="w-5 h-5 text-[#C2410C]" />} color="amber"
            note={`${sheet.accounts_receivable?.students || 0} students with pending dues`}
            onClick={() => setShowDebtors(true)} />
        </div>
      )}

      {/* Monthly Income vs Expense chart */}
      {sheet && (
        <div className="card overflow-hidden" data-testid="ledger-chart">
          <div className="p-5 border-b border-[#E7E2D7]">
            <h3 className="text-lg font-serif font-bold">Income vs Expense · {year}</h3>
            <div className="flex items-center gap-4 text-xs mt-2 text-[#575146]">
              <span className="flex items-center gap-1.5"><span className="inline-block w-3 h-3 rounded bg-emerald-500"></span> Income</span>
              <span className="flex items-center gap-1.5"><span className="inline-block w-3 h-3 rounded bg-rose-500"></span> Expense</span>
            </div>
          </div>
          <div className="p-5 overflow-x-auto">
            <div className="sm:min-w-[720px] flex items-end gap-1 sm:gap-3 h-48">
              {chartData.months.map((m) => {
                const d = chartData.acc[m];
                const inH = Math.round((d.income / chartData.max) * 160) || (d.income > 0 ? 4 : 0);
                const exH = Math.round((d.expense / chartData.max) * 160) || (d.expense > 0 ? 4 : 0);
                const mLabel = new Date(m + '-01').toLocaleString('default', { month: 'short' });
                return (
                  <button key={m} data-testid={`chart-bar-${m}`}
                    onClick={() => { setMonthFilter(m); setMonthDetail(m); }}
                    className={`flex-1 flex flex-col items-center gap-2 hover:opacity-90 transition-opacity ${monthFilter === m ? 'ring-2 ring-[#C2410C] ring-offset-2 rounded' : ''}`}>
                    <div className="flex items-end gap-1 h-40 w-full justify-center">
                      <div className="w-1/2 max-w-[16px] bg-emerald-500 rounded-t" style={{ height: `${inH}px` }} title={`Income: Rs ${d.income.toLocaleString()}`} />
                      <div className="w-1/2 max-w-[16px] bg-rose-500 rounded-t" style={{ height: `${exH}px` }} title={`Expense: Rs ${d.expense.toLocaleString()}`} />
                    </div>
                    <span className="text-[10px] font-mono text-[#575146]">{mLabel}</span>
                  </button>
                );
              })}
            </div>
            {monthFilter && (
              <div className="mt-4 text-xs flex items-center gap-3">
                <span className="text-[#8C8373]">Filtered by:</span>
                <span className="badge-neutral">{monthFilter}</span>
                <button data-testid="clear-month-filter" onClick={() => setMonthFilter('')} className="text-[#C2410C] hover:text-[#9A3412]">Clear filter</button>
              </div>
            )}
          </div>
        </div>
      )}

      {isOwner && pending.length > 0 && (
        <div className="card overflow-hidden border-l-4 border-l-amber-500" data-testid="pending-entries">
          <div className="p-5 border-b border-[#E7E2D7]">
            <h3 className="text-lg font-serif font-bold">Pending Approvals ({pending.length})</h3>
            <p className="text-xs text-[#8C8373] mt-1">Entries added by your manager waiting for your OK. Click Okay to approve or Undo to remove.</p>
          </div>
          <div className="divide-y divide-[#E7E2D7]">
            {pending.map((e) => (
              <div key={e.entry_id} data-testid={`pending-${e.entry_id}`} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1">
                  <p className="font-semibold text-sm">
                    <span className={e.kind === 'INCOME' ? 'text-emerald-700' : 'text-rose-700'}>
                      {e.kind === 'INCOME' ? '+' : '-'} Rs {e.amount.toFixed(2)}
                    </span> · {e.category}
                  </p>
                  <p className="text-xs text-[#8C8373] mt-1">{e.entry_date} · {e.created_by_name} · {e.note || '—'}</p>
                </div>
                <div className="flex gap-2">
                  <button data-testid={`ok-${e.entry_id}`} onClick={() => approve(e)} className="btn-owner">
                    <Check className="w-4 h-4" /> Okay
                  </button>
                  <button data-testid={`undo-${e.entry_id}`} onClick={() => undo(e)} className="btn-outline">
                    <Undo2 className="w-4 h-4" /> Undo
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {sheet && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="card overflow-hidden">
            <div className="p-5 border-b border-[#E7E2D7]">
              <h3 className="text-lg font-serif font-bold">{PERIOD_LABELS[period]} Breakdown · {year}</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[420px]" data-testid="period-breakdown-table">
                <thead>
                  <tr className="th">
                    <th className="p-3">Period</th>
                    <th className="p-3">Income</th>
                    <th className="p-3">Expense</th>
                    <th className="p-3">Net</th>
                  </tr>
                </thead>
                <tbody>
                  {sheet.periods.map((p) => (
                    <tr key={p.period} className="tr">
                      <td className="p-3 font-mono text-xs">{p.period}</td>
                      <td className="p-3 text-sm text-emerald-700 font-mono">Rs {p.income.toLocaleString()}</td>
                      <td className="p-3 text-sm text-rose-700 font-mono">Rs {p.expense.toLocaleString()}</td>
                      <td className={`p-3 text-sm font-mono ${p.net >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>Rs {p.net.toLocaleString()}</td>
                    </tr>
                  ))}
                  {sheet.periods.length === 0 && (
                    <tr><td colSpan="4" className="p-6 text-center text-sm text-[#8C8373]">No entries yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <div className="card overflow-hidden">
            <div className="p-5 border-b border-[#E7E2D7]">
              <h3 className="text-lg font-serif font-bold">Category Breakdown</h3>
            </div>
            <div className="p-4 space-y-3">
              <CategoryList title="Income" data={sheet.income_categories} color="emerald" total={sheet.totals.income} />
              <CategoryList title="Expense" data={sheet.expense_categories} color="rose" total={sheet.totals.expense} />
            </div>
          </div>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="p-5 border-b border-[#E7E2D7]">
          <h3 className="text-lg font-serif font-bold">
            {monthFilter ? `Entries · ${monthFilter}` : `All Entries · ${year}`}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[820px]" data-testid="entries-table">
            <thead>
              <tr className="th">
                <th className="p-4">Date</th>
                <th className="p-4">Type</th>
                <th className="p-4">Category</th>
                <th className="p-4">Amount</th>
                <th className="p-4">Note</th>
                <th className="p-4">Added by</th>
                <th className="p-4">Status</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredEntries.map((e) => (
                <tr key={e.entry_id} className="tr" data-testid={`entry-row-${e.entry_id}`}>
                  <td className="p-4 text-xs font-mono">{e.entry_date}</td>
                  <td className="p-4">
                    <span className={e.kind === 'INCOME' ? 'text-emerald-700 text-sm font-semibold' : 'text-rose-700 text-sm font-semibold'}>
                      {e.kind}
                    </span>
                  </td>
                  <td className="p-4 text-sm">{e.category}</td>
                  <td className={`p-4 text-sm font-mono ${e.kind === 'INCOME' ? 'text-emerald-700' : 'text-rose-700'}`}>Rs {e.amount.toFixed(2)}</td>
                  <td className="p-4 text-xs text-[#575146] max-w-[220px]">{e.note || '—'}</td>
                  <td className="p-4 text-xs text-[#575146]">{e.created_by_name} <span className="text-[10px] font-mono text-[#8C8373]">({e.created_by_role})</span></td>
                  <td className="p-4"><span className={e.status === 'ACTIVE' ? 'badge-paid' : 'badge-pending'}>{e.status}</span></td>
                  <td className="p-4 text-right whitespace-nowrap">
                    {e.status === 'PENDING' && isOwner && (
                      <>
                        <button data-testid={`row-ok-${e.entry_id}`} onClick={() => approve(e)} className="text-emerald-700 hover:text-emerald-800 text-sm font-semibold">Okay</button>
                        <button data-testid={`row-undo-${e.entry_id}`} onClick={() => undo(e)} className="ml-3 text-rose-600 hover:text-rose-700 text-sm">Undo</button>
                      </>
                    )}
                    {e.status === 'ACTIVE' && isOwner && (
                      <>
                        <button data-testid={`row-edit-${e.entry_id}`} onClick={() => setEdit(e)} className="text-[#575146] hover:text-[#1E1A15] text-sm"><Edit2 className="w-3.5 h-3.5 inline" /></button>
                        <button data-testid={`row-del-${e.entry_id}`} onClick={() => remove(e)} className="ml-3 text-rose-600 hover:text-rose-700 text-sm"><Trash2 className="w-3.5 h-3.5 inline" /></button>
                      </>
                    )}
                    {e.status === 'PENDING' && !isOwner && (
                      <button data-testid={`row-selfdel-${e.entry_id}`} onClick={() => remove(e)} className="text-rose-600 hover:text-rose-700 text-sm">Withdraw</button>
                    )}
                  </td>
                </tr>
              ))}
              {filteredEntries.length === 0 && (
                <tr><td colSpan="8" className="p-8 text-center text-sm text-[#8C8373]">No entries {monthFilter ? `for ${monthFilter}` : 'yet'}.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showAdd && <EntryModal cats={cats} defaultMonth={monthFilter}
        onClose={() => setShowAdd(false)} onSaved={() => { setShowAdd(false); load(); }} />}
      {edit && <EntryModal cats={cats} entry={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); load(); }} />}
      {showDebtors && <DebtorsModal onClose={() => setShowDebtors(false)} />}
      {monthDetail && <MonthDetailModal month={monthDetail} entries={entries.filter((e) => e.entry_date.startsWith(monthDetail))}
        onClose={() => setMonthDetail(null)} />}
    </div>
  );
};

const StatBig = ({ label, value, icon, color, note, onClick }) => (
  <div className={`card-pad ${onClick ? 'cursor-pointer hover:shadow-md transition-shadow' : ''}`}
    onClick={onClick} data-testid={onClick ? 'stat-receivable-card' : undefined}>
    <div className="flex justify-between items-start">
      <p className="text-[10px] font-mono uppercase tracking-widest text-[#8C8373]">{label}</p>
      <div className="p-2 bg-[#F5F0E6] rounded-lg">{icon}</div>
    </div>
    <p className={`text-2xl font-serif font-bold mt-2 ${
      color === 'emerald' ? 'text-emerald-700' :
      color === 'amber' ? 'text-[#C2410C]' : 'text-rose-700'}`}>{value}</p>
    {note && <p className="text-xs text-[#8C8373] mt-1">{note}</p>}
    {onClick && <p className="text-[10px] text-[#C2410C] mt-1 flex items-center gap-1"><Eye className="w-3 h-3" /> tap to view debtors</p>}
  </div>
);

const DebtorsModal = ({ onClose }) => {
  const [data, setData] = useState(null);
  const [sending, setSending] = useState(null);

  const load = useCallback(async () => {
    try {
      const r = await axios.get(`${BACKEND_URL}/api/ledger/receivables`, { withCredentials: true });
      setData(r.data);
    } catch (err) { toast.error('Failed to load debtors'); onClose(); }
  }, [onClose]);
  useEffect(() => { load(); }, [load]);

  const remind = async (row) => {
    setSending(row.user_id);
    try {
      await axios.post(`${BACKEND_URL}/api/ledger/receivables/${row.user_id}/remind`, {}, { withCredentials: true });
      toast.success(`Reminder sent to ${row.name}`);
    } catch (err) { toast.error(err.response?.data?.detail || 'Failed'); }
    setSending(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="card p-6 w-full max-w-3xl max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()} data-testid="debtors-modal">
        <div className="flex justify-between items-start mb-5">
          <div>
            <h3 className="text-lg font-serif font-bold">Accounts Receivable</h3>
            {data && <p className="text-xs text-[#8C8373] mt-1">{data.count} students · Rs {data.total.toLocaleString()} outstanding</p>}
          </div>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        <div className="flex-1 overflow-y-auto">
          <table className="w-full text-left min-w-[600px]">
            <thead>
              <tr className="th">
                <th className="p-3">Student</th>
                <th className="p-3">Months</th>
                <th className="p-3">Oldest Due</th>
                <th className="p-3">Amount</th>
                <th className="p-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {(data?.debtors || []).map((row) => (
                <tr key={row.user_id} className="tr" data-testid={`debtor-${row.user_id}`}>
                  <td className="p-3">
                    <div className="font-semibold text-sm">{row.name}</div>
                    <div className="text-xs text-[#8C8373] flex flex-wrap gap-2 mt-0.5">
                      {row.email && <span className="inline-flex items-center gap-1"><Mail className="w-3 h-3" />{row.email}</span>}
                      {row.phone && <span className="inline-flex items-center gap-1"><Phone className="w-3 h-3" />{row.phone}</span>}
                    </div>
                  </td>
                  <td className="p-3 text-xs">{row.months.map((m) => m.month).join(', ')}</td>
                  <td className="p-3 text-xs font-mono">{row.oldest_due || '—'}</td>
                  <td className="p-3 text-sm font-mono text-rose-700">Rs {row.amount.toFixed(2)}</td>
                  <td className="p-3 text-right">
                    <button data-testid={`remind-${row.user_id}`} onClick={() => remind(row)} disabled={sending === row.user_id}
                      className="btn-owner">
                      <Bell className="w-4 h-4" /> {sending === row.user_id ? 'Sending...' : 'Send Reminder'}
                    </button>
                  </td>
                </tr>
              ))}
              {(data?.debtors || []).length === 0 && data && (
                <tr><td colSpan="5" className="p-8 text-center text-sm text-[#8C8373]">🎉 No pending dues right now.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const MonthDetailModal = ({ month, entries, onClose }) => {
  const income = entries.filter((e) => e.status === 'ACTIVE' && e.kind === 'INCOME').reduce((s, e) => s + e.amount, 0);
  const expense = entries.filter((e) => e.status === 'ACTIVE' && e.kind === 'EXPENSE').reduce((s, e) => s + e.amount, 0);
  const monthLabel = new Date(month + '-01').toLocaleString('default', { month: 'long', year: 'numeric' });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="card p-6 w-full max-w-3xl max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()} data-testid="month-detail-modal">
        <div className="flex justify-between items-start mb-5">
          <div>
            <h3 className="text-lg font-serif font-bold">Balance Sheet · {monthLabel}</h3>
            <p className="text-xs text-[#8C8373] mt-1">{entries.length} entries · {entries.filter((e) => e.status === 'PENDING').length} pending</p>
          </div>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        <div className="grid grid-cols-3 gap-3 mb-4">
          <div className="card-pad"><p className="text-[10px] font-mono uppercase text-[#8C8373]">Income</p><p className="text-xl font-serif font-bold text-emerald-700 mt-1">Rs {income.toLocaleString()}</p></div>
          <div className="card-pad"><p className="text-[10px] font-mono uppercase text-[#8C8373]">Expense</p><p className="text-xl font-serif font-bold text-rose-700 mt-1">Rs {expense.toLocaleString()}</p></div>
          <div className="card-pad"><p className="text-[10px] font-mono uppercase text-[#8C8373]">{income - expense >= 0 ? 'Profit' : 'Loss'}</p><p className={`text-xl font-serif font-bold mt-1 ${income - expense >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>Rs {Math.abs(income - expense).toLocaleString()}</p></div>
        </div>
        <div className="flex-1 overflow-y-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="th"><th className="p-3">Date</th><th className="p-3">Type</th><th className="p-3">Category</th><th className="p-3">Amount</th><th className="p-3">Note</th></tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.entry_id} className="tr">
                  <td className="p-3 text-xs font-mono">{e.entry_date}</td>
                  <td className={`p-3 text-xs font-semibold ${e.kind === 'INCOME' ? 'text-emerald-700' : 'text-rose-700'}`}>{e.kind}{e.status === 'PENDING' ? ' (pending)' : ''}</td>
                  <td className="p-3 text-sm">{e.category}</td>
                  <td className={`p-3 text-sm font-mono ${e.kind === 'INCOME' ? 'text-emerald-700' : 'text-rose-700'}`}>Rs {e.amount.toFixed(2)}</td>
                  <td className="p-3 text-xs text-[#575146] max-w-[240px]">{e.note || '—'}</td>
                </tr>
              ))}
              {entries.length === 0 && (
                <tr><td colSpan="5" className="p-6 text-center text-sm text-[#8C8373]">No entries for this month.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const CategoryList = ({ title, data, color, total }) => (
  <div>
    <p className="text-xs font-mono uppercase tracking-widest text-[#8C8373] mb-2">{title}</p>
    {data.length === 0 && <p className="text-xs text-[#8C8373]">No entries.</p>}
    {data.map((c) => {
      const pct = total > 0 ? Math.round((c.amount / total) * 100) : 0;
      return (
        <div key={c.category} className="mb-2">
          <div className="flex justify-between text-xs">
            <span>{c.category}</span>
            <span className={`font-mono ${color === 'emerald' ? 'text-emerald-700' : 'text-rose-700'}`}>Rs {c.amount.toLocaleString()} · {pct}%</span>
          </div>
          <div className="h-1.5 bg-[#F5F0E6] rounded mt-1 overflow-hidden">
            <div className={color === 'emerald' ? 'h-full bg-emerald-500' : 'h-full bg-rose-500'} style={{ width: `${pct}%` }} />
          </div>
        </div>
      );
    })}
  </div>
);

const EntryModal = ({ cats, entry, defaultMonth, onClose, onSaved }) => {
  const today = new Date().toISOString().slice(0, 10);
  // If a past-month filter is active, default to the 1st of that month so back-dated entries land in the right period.
  const initDate = entry?.entry_date
    || (defaultMonth && !today.startsWith(defaultMonth) ? `${defaultMonth}-01` : today);
  const [kind, setKind] = useState(entry?.kind || 'EXPENSE');
  const [amount, setAmount] = useState(entry?.amount ?? '');
  const [category, setCategory] = useState(entry?.category || 'Miscellaneous');
  const [note, setNote] = useState(entry?.note || '');
  const [entryDate, setEntryDate] = useState(initDate);

  useEffect(() => {
    const list = kind === 'INCOME' ? cats.income : cats.expense;
    if (!list.includes(category) && list.length) setCategory(list[0]);
  }, [kind, cats]);  // eslint-disable-line

  const save = async () => {
    if (!amount || Number(amount) <= 0) { toast.error('Enter a valid amount'); return; }
    const payload = { kind, amount: Number(amount), category, note: note.trim() || null, entry_date: entryDate };
    try {
      if (entry) {
        await axios.put(`${BACKEND_URL}/api/ledger/${entry.entry_id}`, payload, { withCredentials: true });
        toast.success('Entry updated');
      } else {
        await axios.post(`${BACKEND_URL}/api/ledger`, payload, { withCredentials: true });
        toast.success('Entry saved');
      }
      onSaved();
    } catch (err) { toast.error(err.response?.data?.detail || 'Failed'); }
  };

  const categoryList = kind === 'INCOME' ? cats.income : cats.expense;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="card p-6 w-full max-w-md" onClick={(e) => e.stopPropagation()} data-testid="entry-modal">
        <div className="flex justify-between items-center mb-5">
          <h3 className="text-lg font-serif font-bold">{entry ? 'Edit Entry' : 'New Ledger Entry'}</h3>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        <div className="space-y-3">
          <div className="tabbar w-full">
            <button data-testid="kind-expense" onClick={() => setKind('EXPENSE')} className={`flex-1 ${kind === 'EXPENSE' ? 'tab-on' : 'tab'}`}>
              <TrendingDown className="w-4 h-4" /> Expense
            </button>
            <button data-testid="kind-income" onClick={() => setKind('INCOME')} className={`flex-1 ${kind === 'INCOME' ? 'tab-on' : 'tab'}`}>
              <TrendingUp className="w-4 h-4" /> Income
            </button>
          </div>
          <label className="block">
            <span className="text-xs font-mono uppercase text-[#8C8373]">Amount (Rs)</span>
            <div className="relative mt-1">
              <IndianRupee className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#8C8373]" />
              <input data-testid="entry-amount" type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="field pl-9" />
            </div>
          </label>
          <label className="block">
            <span className="text-xs font-mono uppercase text-[#8C8373]">Category (pick or type your own)</span>
            <input data-testid="entry-category" list="ledger-cat-list" value={category} onChange={(e) => setCategory(e.target.value)} className="field mt-1" placeholder="e.g. Fees, Rent, Repairs..." />
            <datalist id="ledger-cat-list">
              {categoryList.map((c) => <option key={c} value={c} />)}
            </datalist>
          </label>
          <label className="block">
            <span className="text-xs font-mono uppercase text-[#8C8373]">Date {defaultMonth && !entry ? '(back-dated to selected month)' : ''}</span>
            <input data-testid="entry-date" type="date" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} className="field mt-1" />
          </label>
          <label className="block">
            <span className="text-xs font-mono uppercase text-[#8C8373]">Note</span>
            <textarea data-testid="entry-note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="field mt-1 resize-none" />
          </label>
        </div>
        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="btn-outline flex-1">Cancel</button>
          <button data-testid="entry-save" onClick={save} className="btn-owner flex-1">{entry ? 'Save' : 'Add Entry'}</button>
        </div>
      </div>
    </div>
  );
};

export default LedgerPanel;
