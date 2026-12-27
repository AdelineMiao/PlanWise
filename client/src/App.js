import React, { useCallback, useEffect, useState } from 'react';
import { BrowserRouter as Router, Navigate, Route, Routes } from 'react-router-dom';
import AdminDashboard from './components/Admin/AdminDashboard';
import HomePage from './components/HomePage';
import LegalPage from './components/Legal/LegalPage';
import ChangelogPage from './components/Changelog/ChangelogPage';
import Login from './components/Auth/Login';
import CreateAccount from './components/Auth/CreateAccount';
import ResetPassword from './components/Auth/ResetPassword';
import SmartEventEntry from './components/Features/SmartEventEntry';
import MembershipSelection from './components/Auth/MembershipSelection';
import PaymentPage from './components/Payment/PaymentPage';
import PaymentSuccess from './components/Payment/PaymentSuccess';
import { supabase } from './Services/supabase';
import api from './Services/openAIservice';
import { isIOS, subscribeIOSForeground } from './Services/mobilePlatform';
const native = isIOS();

function AccountApp() {
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(false);
  const [entitlement, setEntitlement] = useState(null);
  const [adminPermission, setAdminPermission] = useState(null);
  const userId = session?.user?.id;
  const isAdmin = Boolean(userId && adminPermission?.userId === userId && adminPermission?.allowed);
  const membership = userId && entitlement?.userId === userId ? entitlement.plan : 'basic';

  useEffect(() => {
    // Retire the insecure demo identity and browser-wide membership flags.
    // Old calendar/journal data is left untouched, never silently assigned to an account.
    ['user', 'users', 'membership', 'redirectAfterLogin'].forEach(key => localStorage.removeItem(key));
    if (!supabase) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setReady(true);
    });
    const unsubscribeNative = subscribeIOSForeground(active => {
      if (active) { supabase.auth.startAutoRefresh(); window.dispatchEvent(new Event('focus')); }
      else supabase.auth.stopAutoRefresh();
    });
    return () => { subscription.unsubscribe(); unsubscribeNative(); };
  }, []);

  const refreshMembership = useCallback(async () => {
    if (!userId) return 'basic';
    const result = await api.getMembership();
    const plan = ['basic', 'premium', 'lifetime'].includes(result.plan) ? result.plan : 'basic';
    setEntitlement({ userId, plan });
    return plan;
  }, [userId]);

  useEffect(() => {
    if (!userId) { setEntitlement(null); return undefined; }
    const refresh = () => refreshMembership().catch(() => setEntitlement(previous => previous?.userId === userId ? null : previous));
    refresh();
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, [userId, refreshMembership]);

  useEffect(() => {
    if (!userId) { setAdminPermission(null); return undefined; }
    let active = true;
    const refresh = () => api.adminAccess()
      .then(result => { if (active) setAdminPermission({ userId, allowed: result.allowed === true }); })
      .catch(() => { if (active) setAdminPermission({ userId, allowed: false }); });
    refresh();
    window.addEventListener('focus', refresh);
    return () => { active = false; window.removeEventListener('focus', refresh); };
  }, [userId]);

  useEffect(() => {
    if (!userId) return undefined;
    let lastDay = '', inFlight = false, retryAfter = 0;
    const track = () => {
      if (document.visibilityState !== 'visible') return;
      const today = new Date().toISOString().slice(0, 10);
      if (lastDay === today || inFlight || Date.now() < retryAfter) return;
      inFlight = true;
      retryAfter = Date.now() + 60000;
      api.recordActivity().then(() => { lastDay = today; }).catch(() => {}).finally(() => { inFlight = false; });
    };
    track();
    window.addEventListener('focus', track);
    window.addEventListener('pointerdown', track, { passive: true });
    window.addEventListener('keydown', track);
    document.addEventListener('visibilitychange', track);
    return () => {
      window.removeEventListener('focus', track);
      window.removeEventListener('pointerdown', track);
      window.removeEventListener('keydown', track);
      document.removeEventListener('visibilitychange', track);
    };
  }, [userId]);

  const logoutUser = useCallback(async () => {
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) throw error;
    setSession(null);
    setEntitlement(null);
    setAdminPermission(null);
  }, []);

  if (!supabase) return <Routes><Route path="/" element={<HomePage />} /><Route path="*" element={<main className="p-8">PlanWise cloud setup is incomplete. Configure Supabase and redeploy.</main>} /></Routes>;
  if (!ready) return <main className="p-8">Loading your secure session…</main>;

  const user = session?.user ? {
    id: session.user.id,
    email: session.user.email,
    firstName: session.user.user_metadata?.firstName || '',
    lastName: session.user.user_metadata?.lastName || '',
  } : null;

  return (
      <Routes>
        <Route path="/" element={native ? <Navigate to={user ? "/smart-event-entry" : "/login"} replace /> : <HomePage user={user} />} />
        <Route path="/login" element={user ? <Navigate to="/smart-event-entry" replace /> : <Login loginUser={setSession} />} />
        <Route path="/create-account" element={user ? <Navigate to="/smart-event-entry" replace /> : <CreateAccount loginUser={setSession} />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/smart-event-entry" element={user
          ? <SmartEventEntry key={user.id} user={user} membership={membership} logoutUser={logoutUser} isAdmin={isAdmin} />
          : <Navigate to="/login" replace />} />
        <Route path="/admin" element={user
          ? <AdminDashboard key={user.id} user={user} logoutUser={logoutUser} />
          : <Navigate to="/login" replace />} />
        <Route path="/membership" element={user
          ? native ? <Navigate to="/smart-event-entry" replace /> : <MembershipSelection membership={membership} />
          : <Navigate to="/login" replace />} />
        <Route path="/payment" element={user
          ? native ? <Navigate to="/smart-event-entry" replace /> : <PaymentPage />
          : <Navigate to="/login" replace />} />
        <Route path="/payment/success" element={user
          ? native ? <Navigate to="/smart-event-entry" replace /> : <PaymentSuccess refreshMembership={refreshMembership} />
          : <Navigate to="/login" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
  );
}
// Public information pages are outside the authentication boundary. They must
// remain available to signed-out visitors, even during a cloud setup outage.
function App() {
  return <Router><Routes>
    <Route path="/changelog" element={<ChangelogPage/>}/>
    <Route path="/privacy" element={<LegalPage key="privacy" type="privacy"/>}/>
    <Route path="/terms" element={<LegalPage key="terms" type="terms"/>}/>
    <Route path="*" element={<AccountApp/>}/>
  </Routes></Router>;
}
export default App;
