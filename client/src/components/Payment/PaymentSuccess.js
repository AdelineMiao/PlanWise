import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../../Services/openAIservice';

function PaymentSuccess({ refreshMembership }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [status, setStatus] = useState('Verifying payment...');
  const [verified,setVerified] = useState(false);

  useEffect(() => {
    const sessionId = params.get('session_id');

    if (!sessionId) {
      setStatus('Missing Stripe session ID.');
      return;
    }

    let cancelled = false;

    api.verifyCheckoutSession(sessionId)
      .then(async (data) => {
        if (cancelled) return;

        if (data.verified && data.plan) {
          await refreshMembership();
          if (cancelled) return;
          setVerified(true);
          setStatus('Payment verified. Your PlanWise membership is active.');
          window.setTimeout(() => navigate('/smart-event-entry'), 1200);
        } else {
          setStatus('Payment is not complete yet.');
        }
      })
      .catch((error) => {
        if (cancelled) return;
        setStatus(error.response?.data?.error || 'Could not verify the Stripe session.');
      });

    return () => {
      cancelled = true;
    };
  }, [navigate, params, refreshMembership]);

  return (
    <div className="pw-secondary-page min-h-screen bg-gray-50 px-4 py-16"><Link className="pw-subpage-brand" to="/">PlanWise</Link>
      <div className="mx-auto max-w-lg rounded-2xl bg-white p-8 text-center shadow-sm">
        {verified&&<div className="text-4xl text-primary" aria-hidden="true">✓</div>}
        <h1 className="mt-4 text-2xl font-bold text-gray-900">PlanWise Checkout</h1>
        <p className="mt-3 text-gray-600" role="status">{status}</p>
      </div>
    </div>
  );
}

export default PaymentSuccess;
