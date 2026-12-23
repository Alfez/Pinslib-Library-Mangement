import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, ProtectedRoute } from './context/AuthContext';
import LandingPage from './pages/LandingPage';
import Login from './pages/Login';
import AttendPage from './pages/AttendPage';
import StaffAttendPage from './pages/StaffAttendPage';
import AdminDashboard from './pages/admin/AdminDashboard';
import StudentDashboard from './pages/student/StudentDashboard';
import MockTestPaymentPage from './pages/student/MockTestPaymentPage';
import PlatformConsole from './pages/PlatformConsole';
import PublicLibraryPage from './pages/PublicLibraryPage';
import LegalPage from './pages/LegalPage';
import SoftwarePage from './pages/SoftwarePage';
import { StatesIndexPage, StateLibrariesPage } from './pages/StatePages';
import InstallPrompt from './components/InstallPrompt';
import UpdatePrompt from './components/UpdatePrompt';
import { PhoneRequiredGate } from './components/PhoneRequiredGate';

function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<Login />} />
      <Route path="/attend/:code" element={<AttendPage />} />
      <Route path="/staff-attend/:code" element={<StaffAttendPage />} />
      <Route path="/library/:code" element={<PublicLibraryPage />} />
      <Route path="/privacy-policy" element={<LegalPage type="privacy" />} />
      <Route path="/terms-and-conditions" element={<LegalPage type="terms" />} />
      <Route path="/library-management-software" element={<SoftwarePage />} />
      <Route path="/study-libraries" element={<StatesIndexPage />} />
      <Route path="/study-libraries/:state" element={<StateLibrariesPage />} />
      
      {/* Protected Admin Routes */}
      <Route path="/admin" element={
        <ProtectedRoute requireAdmin={true}>
          <AdminDashboard />
        </ProtectedRoute>
      } />
      
      {/* Protected Student Routes */}
      <Route path="/student" element={
        <ProtectedRoute>
          <StudentDashboard />
        </ProtectedRoute>
      } />
      <Route path="/student/mocktest-payment" element={<MockTestPaymentPage />} />

      {/* Platform Super Admin */}
      <Route path="/platform" element={
        <ProtectedRoute requireSuperAdmin={true}>
          <PlatformConsole />
        </ProtectedRoute>
      } />

      {/* Catch all */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function App() {
  return (
    <div className="App antialiased">
      <BrowserRouter>
        <AuthProvider>
           <AppRouter />
           <InstallPrompt />
           <UpdatePrompt />
           <PhoneRequiredGate />
        </AuthProvider>
      </BrowserRouter>
    </div>
  );
}

export default App;
