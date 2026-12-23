import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { Stars } from './Stars';
import { MessageSquare } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const StudentReviewCard = ({ libraryName }) => {
  const [review, setReview] = useState(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/reviews/my`, { withCredentials: true });
      if (res.data?.review_id) {
        setReview(res.data);
        setRating(res.data.rating);
        setComment(res.data.comment || '');
      }
    } catch (err) { /* no review yet */ }
  }, []);

  useEffect(() => { load(); }, [load]);

  const submit = async (e) => {
    e.preventDefault();
    if (!rating) return toast.error('Pick a star rating first');
    setSaving(true);
    try {
      const res = await axios.post(`${BACKEND_URL}/api/reviews`, { rating, comment }, { withCredentials: true });
      setReview(res.data);
      toast.success(review ? 'Your review is updated' : 'Thanks for reviewing your library');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not save your review');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card-pad space-y-4" data-testid="student-review-card">
      <div>
        <h3 className="font-semibold">Rate {libraryName || 'your library'}</h3>
        <p className="text-sm text-[#8C8373] mt-1">
          Your review appears on the public library page and helps new students decide.
        </p>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <Stars value={rating} size="w-7 h-7" onSelect={setRating} />
        <textarea data-testid="review-comment-input" rows="3" className="field" value={comment}
          onChange={(e) => setComment(e.target.value)} placeholder="What is good about this library? Anything to improve?" />
        <button data-testid="review-submit-btn" type="submit" disabled={saving} className="btn-student">
          {saving ? 'Saving...' : review ? 'Update My Review' : 'Post Review'}
        </button>
      </form>
      {review?.owner_reply && (
        <div className="p-4 rounded-xl bg-[#FFF7ED] border border-[#FFEDD5] text-sm">
          <p className="font-semibold text-[#C2410C] flex items-center gap-2 mb-1">
            <MessageSquare className="w-4 h-4" /> Owner replied
          </p>
          <p className="text-[#575146]">{review.owner_reply}</p>
        </div>
      )}
    </div>
  );
};

export default StudentReviewCard;
