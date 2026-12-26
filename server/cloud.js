const { createClient } = require('@supabase/supabase-js');

const url = process.env.SUPABASE_URL;
const publicKey = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const auth = url && publicKey ? createClient(url, publicKey, options) : null;
const admin = url && secret ? createClient(url, secret, options) : null;
const configured = Boolean(auth && admin);

async function requireUser(req, res, next) {
  if (!configured) return res.status(503).json({ error: 'Cloud authentication is not configured.' });
  const token = (req.get('authorization') || '').match(/^Bearer (.+)$/i)?.[1];
  if (!token) return res.status(401).json({ error: 'Please sign in first.' });
  try {
    const { data, error } = await auth.auth.getUser(token);
    if (error || !data.user) return res.status(401).json({ error: 'Your session expired. Please sign in again.' });
    req.user = data.user;
    return next();
  } catch (error) {
    return res.status(503).json({ error: 'Authentication is temporarily unavailable.' });
  }
}

function liveMode() {
  return /^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY || '');
}

async function getMembership(userId) {
  if (!admin) throw new Error('Cloud database is not configured.');
  const { data, error } = await admin.from('planwise_entitlements')
    .select('plan, valid_until').eq('user_id', userId)
    .eq('live_mode', liveMode()).eq('active', true);
  if (error) throw error;
  const current = (data || []).filter(row => !row.valid_until || Date.parse(row.valid_until) > Date.now());
  if (current.some(row => row.plan === 'lifetime')) return 'lifetime';
  if (current.some(row => row.plan === 'premium')) return 'premium';
  return 'basic';
}

async function requirePremium(req, res, next) {
  try {
    if (await getMembership(req.user.id) === 'basic') {
      return res.status(403).json({ error: 'Today Plan requires an active Premium or Lifetime membership.' });
    }
    return next();
  } catch (error) {
    return res.status(503).json({ error: 'Could not verify your membership. Try again later.' });
  }
}

async function consumeAiQuota(req, res, next) {
  try {
    const limit = Math.max(1, Math.min(10000, Number.parseInt(process.env.AI_DAILY_USER_LIMIT || '30', 10) || 30));
    const { data, error } = await admin.rpc('planwise_consume_ai_quota', { p_user_id: req.user.id, p_limit: limit });
    if (error) throw error;
    if (!data) return res.status(429).json({ error: 'Today’s AI request limit has been reached. Try again tomorrow.' });
    return next();
  } catch (error) {
    return res.status(503).json({ error: 'AI usage limits could not be checked. Try again later.' });
  }
}

async function saveEntitlement(row) {
  if (!admin) throw new Error('Cloud database is not configured.');
  const { error } = await admin.from('planwise_entitlements').upsert({
    ...row, updated_at: new Date().toISOString(),
  }, { onConflict: 'source_id' });
  if (error) throw error;
}

module.exports = { configured, admin, requireUser, requirePremium, consumeAiQuota, getMembership, liveMode, saveEntitlement };
