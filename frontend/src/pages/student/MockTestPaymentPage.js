import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle, Clock, Loader2, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../../components/BrandLogo';

const API = `${process.env.REACT_APP_BACKEND_URL}/api/mocktests`;

export default function MockTestPaymentPage() {
  const [params] = useSearchParams();
  const location = useLocation();
  const orderId = params.get('order_id');
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState('checking');
  const [message, setMessage] = useState('Confirming your ₹19 payment securely with Cashfree.');
  const [expiresAt, setExpiresAt] = useState(null);

  useEffect(() => {
    let stopped = false;
    let timer;
    let polls = 0;
    if (!orderId) {
      setState('error');
      setMessage('No payment order was provided. Return to your dashboard to start checkout.');
      return;
    }
    setState('checking');
    setMessage('Confirming your ₹19 payment securely with Cashfree.');
    const verify = async () => {
      try {
        const { data } = await axios.post(`${API}/orders/${encodeURIComponent(orderId)}/verify`, {}, { withCredentials: true });
        if (stopped) return;
        if (data.status === 'PAID') {
          if (!data.subscription.active) {
            setState('expired');
            setMessage('This payment’s one-month access has expired. Return to your dashboard to renew.');
            return;
          }
          const access = await axios.post(`${API}/access`, {}, { withCredentials: true });
          if (stopped) return;
          setExpiresAt(access.data.expires_at);
          setState('paid');
          setMessage('Payment confirmed. Opening your mock tests…');
          window.location.assign(access.data.redirect_url);
          return;
        }
        if (['EXPIRED', 'TERMINATED'].includes(data.status) || ['FAILED', 'USER_DROPPED', 'CANCELLED', 'VOID'].includes(data.payment_status)) {
          setState('unpaid');
          setMessage('Payment was not completed. No mock-test access has been activated. You can retry from your dashboard.');
          return;
        }
        if (++polls < 10) {
          setMessage('Payment is still being confirmed. Please don’t pay again while we check.');
          timer = setTimeout(verify, 3000);
        } else {
          setState('pending');
          setMessage('Payment is not confirmed yet. If money was debited, don’t pay again—check the status shortly or contact support.');
        }
      } catch (error) {
        if (stopped) return;
        setState(error.response?.status === 401 ? 'login' : 'error');
        setMessage(error.response?.status === 401 ? 'Sign in to confirm your payment and continue. Your payment is not lost.' : error.response?.data?.detail || 'We could not confirm payment right now. Please check again before making another payment.');
      }
    };
    verify();
    return () => { stopped = true; clearTimeout(timer); };
  }, [orderId, attempt]);

  return (
    <main className="min-h-screen bg-[#FBF9F5] px-5 py-12 sm:py-20">
      <div data-testid="mocktest-payment-page" className="card-pad mx-auto max-w-lg">
        <BrandLogo testId="mocktest-payment-logo" className="h-12 w-12 mb-6" />
        <p data-testid="mocktest-payment-label" className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#047857]"><ShieldCheck className="h-4 w-4" aria-hidden="true" /> Pinslib Mock Tests</p>
        <h1 data-testid="mocktest-payment-heading" className="mt-3 font-serif text-4xl font-bold">{state === 'paid' ? 'You’re ready to practise.' : 'Your payment status'}</h1>
        <div data-testid="mocktest-payment-status" role="status" aria-live="polite" className="mt-6 flex gap-3 rounded-xl border border-[#E7E2D7] bg-[#FBF9F5] p-4 text-sm text-[#575146]">
          {state === 'checking' ? <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[#047857]" aria-hidden="true" /> : state === 'paid' ? <CheckCircle className="h-5 w-5 shrink-0 text-[#047857]" aria-hidden="true" /> : <Clock className="h-5 w-5 shrink-0" aria-hidden="true" />}
          <p>{message}</p>
        </div>
        {expiresAt && <p data-testid="mocktest-payment-expiry" className="mt-3 text-sm text-[#047857]">Access until {new Date(expiresAt).toLocaleString('en-IN')}</p>}
        {orderId && <p data-testid="mocktest-payment-order" className="mt-4 break-all text-xs text-[#575146]">Order: {orderId}</p>}
        {state === 'login' && <Link data-testid="mocktest-payment-login" className="btn-student mt-6 w-full" to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`}>Sign in to continue</Link>}
        {orderId && ['pending', 'error', 'unpaid'].includes(state) && <button data-testid="mocktest-payment-recheck" type="button" onClick={() => setAttempt((n) => n + 1)} className="btn-student mt-6 w-full">Check payment status</button>}
        <Link data-testid="mocktest-payment-back" to="/student" className="btn-outline mt-3 w-full"><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to student dashboard</Link>
        <p data-testid="mocktest-payment-help" className="mt-5 text-xs leading-relaxed text-[#575146]">Need help? Include your order reference when contacting <a data-testid="mocktest-payment-support" href="mailto:support@pinsecacademy.com" className="break-all underline">support@pinsecacademy.com</a>. Never share your card details or UPI PIN.</p>
      </div>
    </main>
  );
}
