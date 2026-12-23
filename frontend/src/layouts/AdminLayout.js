import React from 'react';
import { useAuth } from '../context/AuthContext';
import { LogOut } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useNavigate } from 'react-router-dom';
import NotificationsBell from '../components/NotificationsBell';
import { OnboardingTour } from '../components/OnboardingTour';
import { InstallAppButton } from '../components/InstallAppButton';

const AdminLayout = ({ children, onEditProfile }) => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const library = user?.library;

  const roleLabel = user?.role === 'STAFF'
    ? (user?.is_manager ? 'Manager Console' : 'Staff Console')
    : 'Owner Console';

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <BrandLogo testId="admin-brand-logo" className="w-9 h-9 sm:w-10 sm:h-10" />
          <div className="min-w-0 flex-1">
            <h1 data-testid="admin-library-name" className="text-base sm:text-lg font-serif font-bold leading-tight truncate">
              {library?.name || 'Pinslib'}
            </h1>
            <div className="flex items-center gap-2">
              <span className="text-[9px] sm:text-[10px] font-mono uppercase tracking-[0.1em] sm:tracking-[0.18em] text-[#8C8373] whitespace-nowrap">{roleLabel}</span>
              {library?.code && <span data-testid="admin-library-code" className="code-chip hidden sm:inline-flex">{library.code}</span>}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-4 shrink-0">
          <NotificationsBell accent="owner" />
          <InstallAppButton />
          <OnboardingTour />

          <div className="flex items-center gap-2 sm:gap-3 border-l border-[#E7E2D7] pl-2 sm:pl-4">
            <div className="text-right hidden md:block">
              <p className="text-sm font-semibold">{user?.name}</p>
              <p className="text-xs text-[#8C8373]">{user?.email}</p>
            </div>
            <button
              data-testid="admin-avatar-edit"
              onClick={onEditProfile}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full overflow-hidden border border-[#E7E2D7] relative group shrink-0"
              title="Edit profile"
            >
              {user?.picture ? (
                <img src={user.picture} alt="Profile" className="w-full h-full object-cover" />
              ) : (
                <span className="w-full h-full flex items-center justify-center text-sm sm:text-base font-bold bg-[#FFF7ED] text-[#C2410C]">
                  {user?.name?.charAt(0) || 'A'}
                </span>
              )}
              <span className="absolute inset-0 bg-[#1E1A15]/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-[9px] text-white font-bold">
                EDIT
              </span>
            </button>
            <button
              data-testid="admin-logout-btn"
              onClick={handleLogout}
              className="p-2 text-[#8C8373] hover:text-rose-600 transition-colors"
              title="Logout"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1600px] w-full mx-auto p-3 sm:p-6 lg:p-8 pb-24 lg:pb-8">{children}</main>
    </div>
  );
};

export default AdminLayout;
