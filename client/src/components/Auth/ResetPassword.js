import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../../Services/supabase';

export default function ResetPassword() {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const submit = async e => {
    e.preventDefault(); setError('');
    if (password.length < 8 || password !== confirm) { setError('Use at least eight characters and enter the same password twice.'); return; }
    setBusy(true);
    try {
      const { error: authError } = await supabase.auth.updateUser({ password });
      if (authError) throw authError;
      navigate('/smart-event-entry', { replace: true });
    } catch (err) { setError(err.message || 'The reset link may have expired.'); }
    finally { setBusy(false); }
  };
  return <main className="pw-secondary-page mx-auto max-w-lg p-8"><Link className="pw-subpage-brand" to="/">PlanWise</Link>
    <h1 className="text-2xl font-bold">Reset your PlanWise password</h1>
    <form onSubmit={submit} className="mt-6 space-y-4">
      <label className="block">New password<input className="input mt-2" type="password" value={password} onChange={e => setPassword(e.target.value)} required /></label>
      <label className="block">Confirm password<input className="input mt-2" type="password" value={confirm} onChange={e => setConfirm(e.target.value)} required /></label>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving...' : 'Update password'}</button>
      <Link className="block text-primary" to="/login">Back to login</Link>
    </form>
  </main>;
}
