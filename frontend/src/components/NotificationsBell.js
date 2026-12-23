import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { toast } from 'sonner';
import { Bell } from 'lucide-react';
import { useLiveTick } from '../hooks/useLiveTick';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const NotificationsBell = ({ accent = 'owner' }) => {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const tick = useLiveTick();

  const load = async () => {
    try {
      const res = await axios.get(`${BACKEND_URL}/api/notifications`, { withCredentials: true });
      setItems(res.data.notifications);
      setUnread(res.data.unread_count);
    } catch (err) {
      /* silent - bell is non critical */
    }
  };

  useEffect(() => { load(); }, [tick]);

  const markAllRead = async () => {
    try {
      await axios.post(`${BACKEND_URL}/api/notifications/read-all`, {}, { withCredentials: true });
      setUnread(0);
      setItems(items.map((i) => ({ ...i, is_read: true })));
      toast.success('All notifications marked as read');
    } catch (err) {
      toast.error('Failed to update notifications');
    }
  };

  const dot = accent === 'student' ? 'bg-emerald-600' : 'bg-[#C2410C]';

  return (
    <div className="relative">
      <button data-testid="notifications-bell" onClick={() => { setOpen(!open); if (!open) load(); }}
        className="relative p-2 hover:bg-[#F5F0E6] rounded-full transition-colors">
        <Bell className="w-5 h-5 text-[#575146]" />
        {unread > 0 && (
          <span data-testid="notifications-unread-count"
            className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 bg-rose-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
            {unread}
          </span>
        )}
      </button>

      {open && (
        <div data-testid="notifications-panel"
          className="fixed left-3 right-3 top-full mt-2 sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:w-80 max-h-[70vh] sm:max-h-96 overflow-y-auto bg-white border border-[#E7E2D7] rounded-xl shadow-xl z-50 break-words">
          <div className="p-4 border-b border-[#E7E2D7] flex justify-between items-center sticky top-0 bg-white">
            <span className="text-sm font-semibold">Notifications</span>
            {unread > 0 && (
              <button data-testid="notifications-mark-all" onClick={markAllRead} className="text-xs text-sky-700 hover:text-sky-800">
                Mark all read
              </button>
            )}
          </div>
          {items.length === 0 && <p className="p-6 text-center text-sm text-[#8C8373]">You are all caught up.</p>}
          {items.map((n) => (
            <div key={n.notification_id} className="p-4 border-b border-[#E7E2D7]/70 last:border-0 hover:bg-[#FBF9F5]">
              <div className="flex items-start gap-2">
                {!n.is_read && <span className={`w-2 h-2 rounded-full mt-1.5 ${dot}`} />}
                <div className="flex-1">
                  <p className="text-sm font-semibold">{n.title}</p>
                  <p className="text-xs text-[#575146] mt-1">{n.message}</p>
                  <p className="text-[10px] text-[#B3AA98] mt-1 font-mono">{new Date(n.created_at).toLocaleString()}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default NotificationsBell;
