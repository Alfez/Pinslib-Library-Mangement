import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { BookOpen, Plus, Clock, AlertTriangle, Trash2 } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const BookCirculation = () => {
  const [books, setBooks] = useState([]);
  const [issues, setIssues] = useState([]);
  const [students, setStudents] = useState([]);
  const [issueOpen, setIssueOpen] = useState(false);
  const [form, setForm] = useState({ book_id: '', user_id: '', days: '14' });
  const [addOpen, setAddOpen] = useState(false);
  const [bookForm, setBookForm] = useState({ title: '', author: '', total_copies: '1' });

  const load = useCallback(async () => {
    try {
      const [b, i, s] = await Promise.all([
        axios.get(`${BACKEND_URL}/api/books`, { withCredentials: true }),
        axios.get(`${BACKEND_URL}/api/books/issues`, { withCredentials: true }),
        axios.get(`${BACKEND_URL}/api/students`, { withCredentials: true }),
      ]);
      setBooks(b.data);
      setIssues(i.data);
      setStudents(s.data.filter((x) => x.is_active && x.approval_status === 'APPROVED'));
    } catch (err) {
      toast.error('Failed to load book circulation');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const issueBook = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${BACKEND_URL}/api/books/issue`, {
        book_id: form.book_id, user_id: form.user_id, days: parseInt(form.days, 10),
      }, { withCredentials: true });
      toast.success('Book issued with return period set');
      setIssueOpen(false);
      setForm({ book_id: '', user_id: '', days: '14' });
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to issue book');
    }
  };

  const returnBook = async (issue) => {
    try {
      await axios.post(`${BACKEND_URL}/api/books/return/${issue.issue_id}`, {}, { withCredentials: true });
      toast.success('Return recorded');
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to record return');
    }
  };

  const addBook = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${BACKEND_URL}/api/books`, {
        title: bookForm.title.trim(),
        author: bookForm.author.trim(),
        total_copies: parseInt(bookForm.total_copies, 10) || 1,
      }, { withCredentials: true });
      toast.success('Book added to the catalogue');
      setAddOpen(false);
      setBookForm({ title: '', author: '', total_copies: '1' });
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to add book');
    }
  };

  const deleteBook = async (book) => {
    if (!window.confirm(`Remove "${book.title}" from the catalogue?`)) return;
    try {
      await axios.delete(`${BACKEND_URL}/api/books/${book.book_id}`, { withCredentials: true });
      toast.success(`Removed "${book.title}"`);
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to remove book');
    }
  };

  const active = issues.filter((i) => i.status === 'ISSUED');

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <h2 className="text-xl font-serif font-bold">Lending Desk</h2>
        <div className="flex flex-wrap gap-3">
          <button data-testid="add-book-btn" onClick={() => setAddOpen(true)} className="btn-outline">
            <Plus className="w-4 h-4" /> Add Book
          </button>
          <button data-testid="issue-book-btn" onClick={() => setIssueOpen(true)} className="btn-owner">
            <Plus className="w-4 h-4" /> Issue Book to Student
          </button>
        </div>
      </div>

      {addOpen && (
        <div className="modal-backdrop">
          <div className="modal-card max-w-md">
            <div className="modal-head">
              <h3 className="text-xl font-serif font-bold">Add Book</h3>
              <button data-testid="add-book-close" onClick={() => setAddOpen(false)} className="text-[#8C8373] hover:text-[#1E1A15]">✕</button>
            </div>
            <form onSubmit={addBook} className="p-6 space-y-4">
              <div>
                <label className="lbl">Title</label>
                <input data-testid="add-book-title" className="field" value={bookForm.title}
                  onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })} required />
              </div>
              <div>
                <label className="lbl">Author</label>
                <input data-testid="add-book-author" className="field" value={bookForm.author}
                  onChange={(e) => setBookForm({ ...bookForm, author: e.target.value })} required />
              </div>
              <div>
                <label className="lbl">Total Copies</label>
                <input data-testid="add-book-copies" type="number" min="1" className="field" value={bookForm.total_copies}
                  onChange={(e) => setBookForm({ ...bookForm, total_copies: e.target.value })} required />
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-[#E7E2D7]">
                <button type="button" onClick={() => setAddOpen(false)} className="btn-outline">Cancel</button>
                <button data-testid="add-book-submit" type="submit" className="btn-owner">Add Book</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="p-5 border-b border-[#E7E2D7]">
          <h3 className="font-semibold">Currently Issued ({active.length})</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[760px]" data-testid="issued-books-table">
            <thead>
              <tr className="th">
                <th className="p-4">Book</th>
                <th className="p-4">Student</th>
                <th className="p-4">Issued</th>
                <th className="p-4">Return By</th>
                <th className="p-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {active.map((i) => (
                <tr key={i.issue_id} className={`tr ${i.is_overdue ? 'bg-rose-50/60' : ''}`}>
                  <td className="p-4">
                    <div className="font-medium text-sm">{i.book_title}</div>
                    <div className="text-xs text-[#8C8373]">{i.book_author}</div>
                  </td>
                  <td className="p-4">
                    <div className="text-sm">{i.user_name}</div>
                    <div className="text-xs font-mono text-[#8C8373]">{i.student_number}</div>
                  </td>
                  <td className="p-4 text-sm text-[#575146]">{new Date(i.issued_at).toLocaleDateString()}</td>
                  <td className="p-4">
                    <span className={i.is_overdue ? 'badge-overdue' : 'badge-pending'}>
                      {i.is_overdue ? <AlertTriangle className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                      {new Date(i.due_date).toLocaleDateString()}
                      {i.is_overdue ? ` · overdue ${Math.abs(i.days_left)}d` : ` · ${i.days_left}d left`}
                    </span>
                  </td>
                  <td className="p-4 text-right">
                    <button data-testid={`return-book-${i.issue_id}`} onClick={() => returnBook(i)}
                      className="text-emerald-700 hover:text-emerald-800 text-sm font-semibold">Mark Returned</button>
                  </td>
                </tr>
              ))}
              {active.length === 0 && (
                <tr><td colSpan="5" className="p-8 text-center text-sm text-[#8C8373]">No books are out right now.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {books.map((b) => (
          <div key={b.book_id} className="card-pad hover:border-sky-300 transition-colors">
            <div className="flex justify-between items-start mb-4">
              <div className="p-3 bg-sky-50 text-sky-700 rounded-xl border border-sky-100"><BookOpen className="w-5 h-5" /></div>
              <span className="badge-neutral">{b.available_copies}/{b.total_copies} available</span>
            </div>
            <h3 className="text-lg font-serif font-bold mb-1">{b.title}</h3>
            <p className="text-sm text-[#8C8373]">{b.author}</p>
            <div className="mt-5 pt-4 border-t border-[#E7E2D7] flex justify-between items-center">
              <span className="text-xs text-[#8C8373]">{b.category}</span>
              <div className="flex items-center gap-3">
                <button data-testid={`quick-issue-${b.book_id}`}
                  onClick={() => { setForm({ ...form, book_id: b.book_id }); setIssueOpen(true); }}
                  disabled={b.available_copies <= 0}
                  className="text-sky-700 hover:text-sky-800 text-sm font-semibold disabled:text-[#B3AA98]">
                  Issue
                </button>
                <button data-testid={`delete-book-${b.book_id}`} onClick={() => deleteBook(b)}
                  title="Remove book" className="text-[#8C8373] hover:text-rose-600 inline-flex items-center">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {issueOpen && (
        <div className="modal-backdrop">
          <div className="modal-card max-w-md">
            <div className="modal-head">
              <h3 className="text-xl font-serif font-bold">Issue Book</h3>
              <button data-testid="issue-book-close" onClick={() => setIssueOpen(false)} className="text-[#8C8373] hover:text-[#1E1A15]">✕</button>
            </div>
            <form onSubmit={issueBook} className="p-6 space-y-4">
              <div>
                <label className="lbl">Book</label>
                <select data-testid="issue-book-select" className="field" value={form.book_id}
                  onChange={(e) => setForm({ ...form, book_id: e.target.value })} required>
                  <option value="">Select a book</option>
                  {books.filter((b) => b.available_copies > 0).map((b) => (
                    <option key={b.book_id} value={b.book_id}>{b.title} — {b.available_copies} left</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="lbl">Student</label>
                <select data-testid="issue-student-select" className="field" value={form.user_id}
                  onChange={(e) => setForm({ ...form, user_id: e.target.value })} required>
                  <option value="">Select a student</option>
                  {students.map((s) => <option key={s.user_id} value={s.user_id}>{s.name} ({s.student_number})</option>)}
                </select>
              </div>
              <div>
                <label className="lbl">Lending Period</label>
                <select data-testid="issue-days-select" className="field" value={form.days}
                  onChange={(e) => setForm({ ...form, days: e.target.value })}>
                  <option value="7">7 days</option>
                  <option value="14">14 days</option>
                  <option value="30">30 days</option>
                  <option value="60">60 days</option>
                </select>
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-[#E7E2D7]">
                <button type="button" onClick={() => setIssueOpen(false)} className="btn-outline">Cancel</button>
                <button data-testid="issue-book-submit" type="submit" className="btn-owner">Issue Book</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default BookCirculation;
