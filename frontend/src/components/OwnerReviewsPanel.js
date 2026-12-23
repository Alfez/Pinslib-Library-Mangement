import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { Stars } from './Stars';
import { Reply } from 'lucide-react';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const OwnerReviewsPanel = () => {
  const [reviews, setReviews] = useState([]);
  const [replyFor, setReplyFor] = useState(null);
  const [replyText, setReplyText] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/reviews/library`, { withCredentials: true });
      setReviews(res.data);
    } catch (err) {
      toast.error('Failed to load reviews');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const sendReply = async (review) => {
    try {
      await axios.post(`${BACKEND_URL}/api/reviews/${review.review_id}/reply`, { reply: replyText }, { withCredentials: true });
      toast.success('Reply posted');
      setReplyFor(null);
      setReplyText('');
      load();
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not post reply');
    }
  };

  const avg = reviews.length
    ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
    : null;

  return (
    <div className="card-pad space-y-5" data-testid="owner-reviews-panel">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h3 className="font-semibold">Student Reviews</h3>
        {avg && (
          <span className="flex items-center gap-2 text-sm" data-testid="owner-reviews-average">
            <Stars value={avg} /> <strong>{avg}</strong> <span className="text-[#8C8373]">({reviews.length})</span>
          </span>
        )}
      </div>

      {reviews.length === 0 ? (
        <p className="text-sm text-[#8C8373]">No reviews yet. Approved students can rate your library from their portal.</p>
      ) : (
        <div className="space-y-4">
          {reviews.map((r) => (
            <div key={r.review_id} className="pb-4 border-b border-[#E7E2D7] last:border-0 space-y-2">
              <div className="flex flex-wrap justify-between gap-2 items-center">
                <div className="flex items-center gap-3">
                  <Stars value={r.rating} />
                  <span className="text-sm font-medium">{r.user_name}</span>
                </div>
                <span className="text-xs text-[#8C8373]">{new Date(r.created_at).toLocaleDateString()}</span>
              </div>
              {r.comment && <p className="text-sm text-[#575146]">{r.comment}</p>}
              {r.owner_reply ? (
                <p className="text-sm text-[#575146] bg-[#FFF7ED] border border-[#FFEDD5] rounded-lg p-3">
                  <strong className="text-[#C2410C]">Your reply: </strong>{r.owner_reply}
                </p>
              ) : replyFor === r.review_id ? (
                <div className="space-y-2">
                  <textarea data-testid={`reply-input-${r.review_id}`} rows="2" className="field" value={replyText}
                    onChange={(e) => setReplyText(e.target.value)} placeholder="Thanks for the feedback..." />
                  <div className="flex gap-2">
                    <button data-testid={`reply-send-${r.review_id}`} onClick={() => sendReply(r)} className="btn-owner">Post Reply</button>
                    <button onClick={() => { setReplyFor(null); setReplyText(''); }} className="btn-outline">Cancel</button>
                  </div>
                </div>
              ) : (
                <button data-testid={`reply-btn-${r.review_id}`} onClick={() => setReplyFor(r.review_id)}
                  className="text-sm font-semibold text-[#C2410C] inline-flex items-center gap-1">
                  <Reply className="w-4 h-4" /> Reply
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default OwnerReviewsPanel;
