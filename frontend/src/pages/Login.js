import React, { useState } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useNavigate, Navigate, useSearchParams } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { Toaster, toast } from 'sonner';
import { useSeo } from '../lib/seo';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

const Login = () => {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next');
  const [mode, setMode] = useState(['register', 'owner'].includes(params.get('mode')) ? params.get('mode') : 'login');
  useSeo({ title: 'Sign in or register | Pinslib', description: 'Sign in to your Pinslib library console or student portal, or create your study library account.', path: '/login' });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [shift, setShift] = useState('Morning');
  const [purpose, setPurpose] = useState('');
  const [libraryCode, setLibraryCode] = useState(params.get('code') || '');
  const [libraryName, setLibraryName] = useState('');
  const [ownerLibraryName, setOwnerLibraryName] = useState('');
  const [ownerResult, setOwnerResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [registered, setRegistered] = useState(false);

  if (user && !registered) {    if (next) return <Navigate to={next} replace />;
    if (user.role === 'SUPER_ADMIN') return <Navigate to="/platform" replace />;
    if (user.role === 'ADMIN' || user.role === 'STAFF') return <Navigate to="/admin" replace />;
    return <Navigate to="/student" replace />;
  }

  const checkCode = async (code) => {
    setLibraryCode(code);
    setLibraryName('');
    if (code.trim().length < 4) return;
    try {
      const res = await axios.get(`${BACKEND_URL}/api/libraries/public/${code.trim().toUpperCase()}`);
      if (res.data.valid) setLibraryName(res.data.name);
    } catch (err) {
      /* silent, validated again on submit */
    }
  };

  const handleStandardLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await login(email, password);
      toast.success('Welcome back');
      if (next) navigate(next);
      else if (data.user.role === 'SUPER_ADMIN') navigate('/platform');
      else if (data.user.role === 'ADMIN' || data.user.role === 'STAFF') navigate('/admin');
      else navigate('/student');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await axios.post(`${BACKEND_URL}/api/auth/register`, {
        name, email, phone, password, shift, purpose, library_code: libraryCode.trim().toUpperCase(), role: 'STUDENT',
      });
      setRegistered(true);
      toast.success('Registration submitted for owner approval');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const handleOwnerRegister = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await axios.post(`${BACKEND_URL}/api/auth/register-owner`, {
        name, email, password, phone, library_name: ownerLibraryName,
      });
      setOwnerResult(res.data);
      toast.success('Your library is ready');
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Could not create your library');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FBF9F5] flex items-center justify-center p-5 relative overflow-hidden">
      <div className="absolute -top-[15%] -left-[8%] w-[420px] h-[420px] bg-[#C2410C]/[0.07] blur-[110px] rounded-full pointer-events-none" />
      <div className="absolute -bottom-[15%] -right-[8%] w-[420px] h-[420px] bg-[#047857]/[0.07] blur-[110px] rounded-full pointer-events-none" />

      <div className="w-full max-w-md card p-8 relative z-10">
        <div className="flex flex-col items-center mb-7">
          <BrandLogo testId="login-brand-logo" className="w-16 h-16 mb-4" />
          <h2 className="text-3xl font-serif font-bold">
            {ownerResult ? 'Your library is live' : registered ? 'Almost there' : mode === 'login' ? 'Welcome Back' : mode === 'owner' ? 'Start Your Library' : 'Join a Library'}
          </h2>
          <p className="text-[#575146] mt-2 text-sm text-center">
            {ownerResult
              ? 'Share the code below with your students so they can register.'
              : registered
                ? 'Your registration is submitted. The library owner will approve your membership shortly.'
                : mode === 'login' ? 'Sign in to your library portal'
                  : mode === 'owner' ? 'We generate your library code automatically — nothing to type'
                    : 'Enter your library code to request a membership'}
          </p>
        </div>

        {ownerResult ? (
          <div className="space-y-4">
            <div data-testid="owner-register-success" className="p-5 bg-[#FFF7ED] border border-[#FFEDD5] rounded-xl text-center">
              <p className="text-sm text-[#575146]">{ownerResult.library_name}</p>
              <p data-testid="owner-library-code" className="text-2xl font-mono font-bold text-[#C2410C] mt-2 tracking-wider">
                {ownerResult.library_code}
              </p>
              <p className="text-xs text-[#8C8373] mt-2">System-generated library code</p>
            </div>
            <button data-testid="owner-goto-login" onClick={() => { setOwnerResult(null); setMode('login'); }} className="btn-owner w-full">
              Sign In to My Console
            </button>
          </div>
        ) : registered ? (
          <div className="space-y-4">
            <div data-testid="register-success" className="p-4 bg-[#ECFDF5] border border-emerald-200 rounded-xl text-sm text-emerald-800">
              You can sign in now — attendance unlocks once the owner approves you.
            </div>
            <button data-testid="register-goto-login" onClick={() => { setRegistered(false); setMode('login'); }} className="btn-owner w-full">
              Go to Sign In
            </button>
          </div>
        ) : mode === 'login' ? (
          <form onSubmit={handleStandardLogin} className="space-y-4">
            <div>
              <label className="lbl">Email</label>
              <input data-testid="login-email-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field" required />
            </div>
            <div>
              <label className="lbl">Password</label>
              <input data-testid="login-password-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="field" required />
            </div>
            <button data-testid="login-submit-button" type="submit" disabled={loading} className="btn-owner w-full py-3">
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        ) : mode === 'owner' ? (
          <form onSubmit={handleOwnerRegister} className="space-y-4">
            <div>
              <label className="lbl">Library Name</label>
              <input data-testid="owner-library-name-input" value={ownerLibraryName} onChange={(e) => setOwnerLibraryName(e.target.value)}
                className="field" placeholder="Pinsec Academy Library" required />
            </div>
            <div>
              <label className="lbl">Your Name</label>
              <input data-testid="owner-name-input" value={name} onChange={(e) => setName(e.target.value)} className="field" required />
            </div>
            <div>
              <label className="lbl">Mobile Number *</label>
              <input data-testid="owner-phone-input" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="field" placeholder="+91 98xxxxxxxx" required pattern="[+0-9 \-]{10,16}" title="Enter a valid 10-digit mobile number" />
            </div>
            <div>
              <label className="lbl">Email</label>
              <input data-testid="owner-email-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field" required />
            </div>
            <div>
              <label className="lbl">Password</label>
              <input data-testid="owner-password-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="field" required />
            </div>
            <button data-testid="owner-register-submit" type="submit" disabled={loading} className="btn-owner w-full py-3">
              {loading ? 'Creating...' : 'Create My Library'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-4">
            <div>
              <label className="lbl">Library Code</label>
              <div className="relative">
                <KeyRound className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#8C8373]" />
                <input data-testid="register-library-code-input" value={libraryCode} onChange={(e) => checkCode(e.target.value)}
                  className="field pl-9 uppercase" placeholder="PINSEC-4821" required />
              </div>
              {libraryName && (
                <p data-testid="register-library-name" className="mt-2 text-xs text-emerald-800 bg-[#ECFDF5] border border-emerald-200 rounded-lg px-3 py-2">
                  Joining: {libraryName}
                </p>
              )}
            </div>
            <div>
              <label className="lbl">Full Name</label>
              <input data-testid="register-name-input" value={name} onChange={(e) => setName(e.target.value)} className="field" required />
            </div>
            <div>
              <label className="lbl">Mobile Number</label>
              <input data-testid="register-phone-input" value={phone} onChange={(e) => setPhone(e.target.value)} className="field" placeholder="+91 98xxxxxxxx" required />
            </div>
            <div>
              <label className="lbl">Email</label>
              <input data-testid="register-email-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="field" required />
            </div>
            <div>
              <label className="lbl">Password</label>
              <input data-testid="register-password-input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="field" required />
            </div>
            <div>
              <label className="lbl">Preferred Shift</label>
              <select data-testid="register-shift-select" value={shift} onChange={(e) => setShift(e.target.value)} className="field">
                <option>Morning</option><option>Evening</option><option>Full Day</option>
              </select>
            </div>
            <div>
              <label className="lbl">Purpose of joining <span className="text-[#8C8373] font-normal">(exam preparing for)</span></label>
              <input data-testid="register-purpose-input" value={purpose} onChange={(e) => setPurpose(e.target.value)}
                className="field" placeholder="e.g. UPSC, SSC CGL, NEET, Banking" required />
            </div>
            <button data-testid="register-submit-button" type="submit" disabled={loading} className="btn-student w-full py-3">
              {loading ? 'Submitting...' : 'Submit Registration'}
            </button>
          </form>
        )}

        {!registered && !ownerResult && (
          <div className="mt-5 text-center space-y-2">
            <button data-testid="toggle-auth-mode" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
              className="block w-full text-sm text-[#575146] hover:text-[#C2410C] transition-colors">
              {mode === 'login' ? 'New student? Register with your library code' : 'Already a member? Sign in'}
            </button>
            <button data-testid="toggle-owner-mode" onClick={() => setMode(mode === 'owner' ? 'login' : 'owner')}
              className="block w-full text-sm font-semibold text-[#C2410C] hover:text-[#9A3412] transition-colors">
              {mode === 'owner' ? 'Back to sign in' : 'Own a library? Create your library account'}
            </button>
          </div>
        )}
      </div>
      <Toaster theme="light" position="bottom-right" />
    </div>
  );
};

export default Login;
