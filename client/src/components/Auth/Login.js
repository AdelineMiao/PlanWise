import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { accountRedirect, isIOS } from '../../Services/mobilePlatform';
import { supabase } from '../../Services/supabase';
import { LegalLinks } from '../Legal/LegalPage';

function Login({ loginUser }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (authError) throw authError;
      loginUser(data.session);
      navigate('/smart-event-entry', { replace: true });
    } catch (err) { setError(err.message || 'Unable to sign in.'); }
    finally { setBusy(false); }
  };

  const reset = async () => {
    if (!email.trim()) { setError('Enter your email address first.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const { error: authError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: accountRedirect('/reset-password'),
      });
      if (authError) throw authError;
      setNotice(isIOS() ? 'If the account exists, a reset link has been sent. Complete it in your browser, then return to this app and sign in.' : 'If the account exists, a password reset link has been sent.');
    } catch (err) { setError(err.message || 'Unable to send reset email.'); }
    finally { setBusy(false); }
  };

  return (
    <div className="pw-auth-page min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-md w-full space-y-8">
        <div>
          <h1 className="text-center text-3xl font-extrabold text-gray-900">
            <Link to="/" aria-label="PlanWise home">Plan<span className="text-primary">Wise</span></Link>
          </h1>
          <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">
            Login
          </h2>
        </div>
        
        {error && (
          <div className="rounded-md bg-red-50 p-4">
            <div className="flex">
              <div className="ml-3">
                <h3 className="text-sm font-medium text-red-800">{error}</h3>
              </div>
            </div>
          </div>
        )}
        
        {notice && <p className="text-sm text-green-700">{notice}</p>}
        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          <div className="rounded-md shadow-sm -space-y-px">
            <div>
              <label htmlFor="email" className="sr-only">
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                className="appearance-none rounded-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-t-md focus:outline-none focus:ring-primary focus:border-primary focus:z-10 sm:text-sm"
                placeholder="Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="password" className="sr-only">
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                required
                className="appearance-none rounded-none relative block w-full px-3 py-2 border border-gray-300 placeholder-gray-500 text-gray-900 rounded-b-md focus:outline-none focus:ring-primary focus:border-primary focus:z-10 sm:text-sm"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </div>

          <div>
            <button
              type="submit"
              disabled={busy}
              className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-primary hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary"
            >
              {busy ? "Please wait..." : "Sign in"}
            </button>
          </div>
          
          <div className="text-center">
            <button type="button" disabled={busy} onClick={reset} className="mb-3 text-sm text-primary">Forgot password?</button>
            <p className="text-sm text-gray-600">
              Don't have an account?{' '}
              <Link 
                to="/create-account" 
                className="font-medium text-primary hover:text-primary-dark"
              >
                Create one now
              </Link>
            </p>
          </div>
        </form>
        <LegalLinks newTab/>
      </div>
    </div>
  );
}

export default Login;