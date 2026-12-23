import React from 'react';
import { ShieldAlert, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';

const SuspendedOverlay = () => {
  const { logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div data-testid="suspended-overlay" className="card-pad border-l-4 border-l-rose-500 flex flex-col sm:flex-row gap-4 items-start">
      <div className="p-3 bg-rose-100 text-rose-600 rounded-xl">
        <ShieldAlert className="w-6 h-6" />
      </div>
      <div className="flex-1">
        <h2 className="text-lg font-serif font-bold text-[#1E1A15]">Account is read-only</h2>
        <p className="mt-2 text-sm text-[#575146] leading-relaxed">
          Your subscription is inactive. You can still browse your data, but adding, editing and messaging are locked. Pay your subscription or raise a support query below to reactivate.
        </p>
      </div>
      <button
        data-testid="suspended-logout-btn"
        onClick={async () => { await logout(); navigate('/login'); }}
        className="btn-outline"
      >
        <LogOut className="w-4 h-4" /> Sign Out
      </button>
    </div>
  );
};

export default SuspendedOverlay;
