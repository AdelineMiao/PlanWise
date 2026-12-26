const crypto = require('node:crypto');
const TOKEN_URL = 'https://api.ouraring.com/oauth/token';
const API_ROOT = 'https://api.ouraring.com/v2/usercollection/';
const AGENT = 'PlanWise/1.0';
const TABLE = 'planwise_oura_connections';
const DAY = 86400000;
const stamp = () => new Date().toISOString();
const future = ms => new Date(Date.now() + ms).toISOString();
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const nonce = () => crypto.randomBytes(32).toString('base64url');
const isDay = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const validRange = (start, end) => isDay(start) && isDay(end) &&
  Date.parse(end) >= Date.parse(start) && Date.parse(end) - Date.parse(start) <= 30 * DAY &&
  Date.parse(end) <= Date.now() + 2 * DAY;

function seal(tokens, key, userId) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(userId));
  return [iv, cipher.update(JSON.stringify(tokens)), cipher.final(), cipher.getAuthTag()]
    .map(part => part.toString('base64url')).join('.');
}
function unseal(value, key, userId) {
  const [iv, data, final, tag] = value.split('.').map(part => Buffer.from(part, 'base64url'));
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(Buffer.from(userId));
  decipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([decipher.update(Buffer.concat([data, final])), decipher.final()]).toString());
}
class OuraError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function providerError(status) {
  if (status === 401) return new OuraError(401, 'Oura access expired or was revoked. Reconnect your account.');
  if (status === 403) return new OuraError(403, 'Oura data is unavailable. Check your membership and daily data permission.');
  if (status === 429) return new OuraError(429, 'Oura is receiving too many requests. Try again later.');
  return new OuraError(502, 'Oura is temporarily unavailable. Try again later.');
}
async function request(fetcher, url, options = {}) {
  let response;
  try { response = await fetcher(url, { ...options, signal: AbortSignal.timeout(12000), headers: { 'User-Agent': AGENT, ...options.headers } }); }
  catch { throw new OuraError(502, 'Oura is temporarily unavailable. Try again later.'); }
  return response;
}
async function exchange(fetcher, config, params) {
  const response = await request(fetcher, TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: config.id, client_secret: config.secret, ...params }),
  });
  if (!response.ok) {
    if (response.status === 400 || response.status === 401) throw new OuraError(401, 'Oura authorization expired or was declined. Connect again.');
    throw providerError(response.status);
  }
  const token = await response.json();
  if (typeof token.access_token !== 'string' || typeof token.refresh_token !== 'string' ||
      !Number.isFinite(Number(token.expires_in)) || Number(token.expires_in) <= 0) throw new OuraError(502, 'Oura returned an invalid authorization.');
  // Oura's token response does not guarantee a scope field or representation.
  // Validate the actual read permissions before saving the initial connection.
  return { access: token.access_token, refresh: token.refresh_token, expiry: future(Number(token.expires_in) * 1000) };
}
async function revoke(fetcher, token) {
  if (!token) return false;
  try {
    const response = await request(fetcher, 'https://api.ouraring.com/oauth/revoke?' + new URLSearchParams({ access_token: token }));
    return response.ok;
  } catch { return false; }
}
async function collection(fetcher, access, type, start, end) {
  let next, rows = [];
  const seen = new Set();
  do {
    const url = API_ROOT + type + '?' + new URLSearchParams({ start_date: start, end_date: end, ...(next ? { next_token: next } : {}) });
    const response = await request(fetcher, url, { headers: { Authorization: 'Bearer ' + access } });
    if (!response.ok) throw providerError(response.status);
    const body = await response.json();
    if (!Array.isArray(body.data)) throw new OuraError(502, 'Oura returned invalid daily data.');
    rows.push(...body.data);
    next = body.next_token;
    if (next && (seen.has(next) || seen.size >= 8)) throw new OuraError(502, 'Oura returned too many daily records.');
    if (next) seen.add(next);
  } while (next);
  return rows.filter(row => isDay(row.day) && row.day >= start && row.day <= end);
}
// Verify the three requested daily summaries with a minimal date window.
// A successful empty collection is also valid: the ring may not have synced yet.
// Do not persist or log these responses; Oura enforces the user's granted scope.
const DAILY_TYPES = ['daily_sleep', 'daily_readiness', 'daily_activity'];
async function verifyDailyAccess(fetcher, access) {
  const day = new Date(Date.now() - DAY).toISOString().slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);
  await Promise.all(DAILY_TYPES.map(type => collection(fetcher, access, type, day, today)));
}
const number = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
const score = value => number(value) !== null && value <= 100 ? value : null;
function normalize(sleep, readiness, activity, periods, stress = [], workouts = []) {
  const days = new Map();
  function day(date) {
    if (!days.has(date)) days.set(date, { day: date, sleepScore: null, readinessScore: null, activityScore: null, steps: null, sleepSeconds: null, restingHeartRate: null, hrv: null });
    return days.get(date);
  }
  sleep.forEach(row => { day(row.day).sleepScore = score(row.score); });
  readiness.forEach(row => { day(row.day).readinessScore = score(row.score); });
  activity.forEach(row => { const d = day(row.day); d.activityScore = score(row.score); d.steps = number(row.steps); });
  // Main overnight sleep only; do not mix naps or duplicate sessions into duration.
  const primary = new Map();
  for (const row of periods.filter(row => row.type === 'long_sleep' && number(row.total_sleep_duration) !== null)) {
    if (!primary.has(row.day) || primary.get(row.day).total_sleep_duration < row.total_sleep_duration) primary.set(row.day, row);
  }
  for (const [date, row] of primary) {
    const d = day(date); d.sleepSeconds = number(row.total_sleep_duration);
    d.restingHeartRate = number(row.lowest_heart_rate); d.hrv = number(row.average_hrv);
  }
  for (const row of stress) {
    const d = day(row.day);
    d.stressSeconds = number(row.stress_high);
    d.recoverySeconds = number(row.recovery_high);
    d.stressSummary = ['restored','normal','stressful'].includes(row.day_summary) ? row.day_summary : null;
  }
  const workoutIds = new Set();
  for (const row of workouts) {
    if (typeof row.id === 'string' && workoutIds.has(row.id)) continue;
    if (typeof row.id === 'string') workoutIds.add(row.id);
    const start = Date.parse(row.start_datetime), end = Date.parse(row.end_datetime);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start || end-start > DAY) continue;
    const d = day(row.day);
    d.workouts ||= [];
    d.workouts.push({ activity: typeof row.activity === 'string' ? row.activity.slice(0,80) : 'workout',
      durationSeconds: Math.round((end-start)/1000), intensity: ['easy','moderate','hard'].includes(row.intensity) ? row.intensity : null });
  }
  return [...days.values()].sort((a, b) => a.day.localeCompare(b.day));
}
async function loadDailyData(fetcher, access, start, end) {
  // These additional scopes are optional. An existing Daily-only connection
  // must continue to show the daily scores without forcing a reconnect.
  const optional = async type => {
    try { return { rows: await collection(fetcher, access, type, start, end), status: 'available' }; }
    catch (error) { return { rows: [], status: [401,403].includes(error.status) ? 'not_authorized' : 'unavailable' }; }
  };
  const [sleep, readiness, activity, periods, stress, workout] = await Promise.all([
    ...DAILY_TYPES.map(type => collection(fetcher, access, type, start, end)),
    optional('sleep'), optional('daily_stress'), optional('workout'),
  ]);
  return {
    days: normalize(sleep, readiness, activity, periods.rows, stress.rows, workout.rows),
    availability: { sleepDetails: periods.status, stress: stress.status, workout: workout.status },
  };
}
// Kept for compatibility with existing callers/tests.
async function loadDaily(fetcher, access, start, end) {
  return (await loadDailyData(fetcher, access, start, end)).days;
}
function createOuraRouter(express, { cloud, clientUrl, fetcher = global.fetch, env = process.env }) {
  const router = express.Router();
  const config = { id: env.OURA_CLIENT_ID, secret: env.OURA_CLIENT_SECRET, redirect: env.OURA_REDIRECT_URI };
  const key = Buffer.from(env.OURA_TOKEN_ENCRYPTION_KEY || '', 'base64');
  const configured = Boolean(config.id && config.secret && config.redirect && key.length === 32);
  const db = () => cloud.admin.from(TABLE);
  async function row(userId) {
    const { data, error } = await db().select('*').eq('user_id', userId).maybeSingle();
    if (error) throw error;
    return data;
  }
  async function checked(query) {
    const { data, error } = await query;
    if (error) throw error;
    return data;
  }
  const wrap = fn => async (req, res) => {
    try { await fn(req, res); } catch (error) {
      // Never return or log token responses, Supabase details or health payloads.
      res.status(error instanceof OuraError ? error.status : 503).json({ error: error instanceof OuraError ? error.message : 'Oura connection is temporarily unavailable. Try again.' });
    }
  };
  const requireConfig = (req, res, next) => configured ? next() : res.status(503).json({ error: 'Oura integration has not been configured yet.' });
  router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); res.set('Referrer-Policy', 'no-referrer'); next(); });
  // Redirect only to our own frontend. The actual exchange requires the same
  // signed-in PlanWise account that initiated authorization.
  router.get('/callback', (req, res) => {
    const fragment = new URLSearchParams({ oura_callback: '1' });
    if (typeof req.query.code === 'string' && typeof req.query.state === 'string') {
      fragment.set('oura_code', req.query.code); fragment.set('oura_state', req.query.state);
    } else fragment.set('oura_error', 'denied');
    res.redirect(303, clientUrl + '/smart-event-entry#' + fragment);
  });
  router.use(cloud.requireUser);
  router.get('/status', wrap(async (req, res) => {
    const connection = await row(req.user.id);
    res.json({ configured, connected: Boolean(connection?.token_cipher) });
  }));
  router.post('/connect', requireConfig, wrap(async (req, res) => {
    const userId = req.user.id;
    const state = nonce();
    // Ensure row exists; do not overwrite an existing authorized account.
    await checked(db().upsert({ user_id: userId }, { onConflict: 'user_id', ignoreDuplicates: true }));
    const pending = await checked(db().update({ state_hash: hash(state), state_expires_at: future(10 * 60000), operation_id: null, operation_until: null })
      .eq('user_id', userId).is('token_cipher', null)
      .or('operation_until.is.null,operation_until.lt.' + stamp()).select('user_id').maybeSingle());
    if (!pending) throw new OuraError(409, 'Already connected or connecting. Disconnect first, or try again.');
    const url = 'https://cloud.ouraring.com/oauth/authorize?' + new URLSearchParams({
      response_type: 'code', client_id: config.id, scope: 'daily workout stress', redirect_uri: config.redirect, state,
    });
    res.json({ url });
  }));
  router.post('/complete', requireConfig, wrap(async (req, res) => {
    const { code, state } = req.body || {};
    if (typeof code !== 'string' || !code || code.length > 4096 || typeof state !== 'string' || !/^[\w-]{43}$/.test(state)) throw new OuraError(400, 'Invalid Oura authorization.');
    const userId = req.user.id;
    const operation = crypto.randomUUID();
    const claimed = await checked(db().update({ state_hash: null, state_expires_at: null, operation_id: operation, operation_until: future(60000) })
      .eq('user_id', userId).eq('state_hash', hash(state)).gt('state_expires_at', stamp()).is('token_cipher', null).select('user_id').maybeSingle());
    if (!claimed) throw new OuraError(400, 'Authorization expired or belongs to another account. Connect again.');
    let token;
    try {
      token = await exchange(fetcher, config, { grant_type: 'authorization_code', code, redirect_uri: config.redirect });
      await verifyDailyAccess(fetcher, token.access);
      const saved = await checked(db().update({ token_cipher: seal(token, key, userId), expires_at: token.expiry, connected_at: stamp(), operation_id: null, operation_until: null })
        .eq('user_id', userId).eq('operation_id', operation).select('user_id').maybeSingle());
      if (!saved) throw new OuraError(409, 'Connection was cancelled. Connect again if you wish.');
      res.json({ connected: true });
    } catch (error) {
      if (token) await revoke(fetcher, token.access);
      await checked(db().delete().eq('user_id', userId).eq('operation_id', operation));
      throw error;
    }
  }));
  router.get('/daily', requireConfig, wrap(async (req, res) => {
    const { start, end } = req.query;
    if (!validRange(start, end)) throw new OuraError(400, 'Choose a valid date range of up to 31 days.');
    const userId = req.user.id;
    const operation = crypto.randomUUID();
    // Database lease prevents concurrent consumption of single-use refresh tokens
    // even when multiple server instances or devices are active.
    const claimed = await checked(db().update({ operation_id: operation, operation_until: future(600000) })
      .eq('user_id', userId).not('token_cipher', 'is', null)
      .or('operation_until.is.null,operation_until.lt.' + stamp()).select('*').maybeSingle());
    if (!claimed) {
      if (!(await row(userId))?.token_cipher) throw new OuraError(404, 'Connect Oura to see your data.');
      throw new OuraError(409, 'A sync is already running. Try again shortly.');
    }
    let token, refreshed = false;
    try {
      token = unseal(claimed.token_cipher, key, userId);
      async function refresh() {
        token = await exchange(fetcher, config, { grant_type: 'refresh_token', refresh_token: token.refresh });
        refreshed = true;
        const saved = await checked(db().update({ token_cipher: seal(token, key, userId), expires_at: token.expiry })
          .eq('user_id', userId).eq('operation_id', operation).select('user_id').maybeSingle());
        if (!saved) { await revoke(fetcher, token.access); throw new OuraError(404, 'Oura was disconnected.'); }
      }
      if (Date.parse(claimed.expires_at) < Date.now() + 60000) await refresh();
      let data;
      try { data = await loadDailyData(fetcher, token.access, start, end); }
      catch (error) {
        if (error.status !== 401 || refreshed) throw error;
        await refresh();
        data = await loadDailyData(fetcher, token.access, start, end);
      }
      // Verify consent still exists immediately before returning data.
      const released = await checked(db().update({ operation_id: null, operation_until: null })
        .eq('user_id', userId).eq('operation_id', operation).select('user_id').maybeSingle());
      if (!released) throw new OuraError(404, 'Oura was disconnected.');
      res.json({ ...data, syncedAt: stamp() });
    } catch (error) {
      if (error.status === 401) await checked(db().delete().eq('user_id', userId).eq('operation_id', operation));
      throw error;
    } finally {
      await checked(db().update({ operation_id: null, operation_until: null }).eq('user_id', userId).eq('operation_id', operation));
    }
  }));
  router.delete('/disconnect', wrap(async (req, res) => {
    const userId = req.user.id;
    const removed = await checked(db().delete().eq('user_id', userId).select('token_cipher').maybeSingle());
    let revoked = false;
    if (removed?.token_cipher && configured) {
      try { revoked = await revoke(fetcher, unseal(removed.token_cipher, key, userId).access); } catch { /* deletion already completed */ }
    }
    res.json({ connected: false, revoked });
  }));
  return router;
}
module.exports = { createOuraRouter, seal, unseal, validRange, normalize, loadDaily, loadDailyData, exchange };
