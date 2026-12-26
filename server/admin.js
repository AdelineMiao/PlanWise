// Owner access is enforced on the server; never trust a browser role or an email label.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function isOwner(user, configuredId = process.env.PLANWISE_ADMIN_USER_ID) {
  const ownerId = typeof configuredId === 'string' ? configuredId.trim().toLowerCase() : '';
  return Boolean(UUID.test(ownerId) && typeof user?.id === 'string' &&
    user.id.toLowerCase() === ownerId);
}
function requireOwner(req, res, next) {
  if (!isOwner(req.user)) return res.status(403).json({ error: 'This dashboard is restricted to the PlanWise owner.' });
  return next();
}

const text = (v, max = 120) => typeof v === 'string' ? v.trim().slice(0, max) : '';
const integer = (v, fallback, max) => Math.max(1, Math.min(max, Number.parseInt(String(v || ''), 10) || fallback));
const idOf = v => typeof v === 'string' ? v : v?.id;
const toDate = seconds => Number.isFinite(seconds) ? new Date(seconds * 1000).toISOString() : null;

function paymentRow(source, pi) {
  const charge = typeof pi.latest_charge === 'object' ? pi.latest_charge : null;
  const refunded = typeof charge?.amount_refunded === 'number' ? charge.amount_refunded : null;
  let status = pi.status;
  if (charge?.disputed) status = 'disputed';
  else if (charge?.refunded || (refunded !== null && refunded > 0 && refunded >= pi.amount_received)) status = 'refunded';
  else if (refunded > 0) status = 'partially_refunded';
  return {
    id: pi.id, source_id: source.source_id, user_id: source.user_id, email: source.email,
    plan: 'lifetime', record_type: 'payment', status,
    amount_paid: pi.amount_received || 0, amount_due: pi.amount || 0,
    amount_refunded: refunded, currency: pi.currency,
    created_at: toDate(pi.created), active_entitlement: source.active,
  };
}
function invoiceRow(source, invoice) {
  return {
    id: invoice.id, source_id: source.source_id, user_id: source.user_id, email: source.email,
    plan: 'premium', record_type: 'invoice', status: invoice.status || 'unknown',
    amount_paid: invoice.amount_paid || 0, amount_due: invoice.amount_due || 0,
    amount_refunded: null, currency: invoice.currency, created_at: toDate(invoice.created),
    active_entitlement: source.active,
  };
}
async function loadStripeSource(stripe, source, liveMode) {
  if (source.plan === 'lifetime' && source.source_id.startsWith('pi_')) {
    const pi = await stripe.paymentIntents.retrieve(source.source_id, { expand: ['latest_charge'] });
    if (pi.livemode !== liveMode || pi.metadata?.app !== 'planwise_cloud_v1' ||
        pi.metadata?.user_id !== source.user_id || pi.metadata?.plan !== 'lifetime') {
      throw new Error('Payment ownership check failed.');
    }
    if (typeof pi.latest_charge === 'string') pi.latest_charge = await stripe.charges.retrieve(pi.latest_charge);
    return { rows: [paymentRow(source, pi)], older: false };
  }
  if (source.plan === 'premium' && source.source_id.startsWith('sub_')) {
    const sub = await stripe.subscriptions.retrieve(source.source_id);
    if (sub.livemode !== liveMode || sub.metadata?.app !== 'planwise_cloud_v1' ||
        sub.metadata?.user_id !== source.user_id || sub.metadata?.plan !== 'premium') {
      throw new Error('Subscription ownership check failed.');
    }
    const list = await stripe.invoices.list({ subscription: source.source_id, limit: 20 });
    return { rows: list.data.filter(i => i.livemode === liveMode).map(i => invoiceRow(source, i)), older: Boolean(list.has_more) };
  }
  throw new Error('Unrecognized billing source.');
}

function createAdminRouter(express, { cloud, stripe }) {
  const router = express.Router();
  router.use((_req, res, next) => { res.set('Cache-Control','private, no-store'); next(); });
  router.use(cloud.requireUser);
  router.get('/access', (req, res) => res.json({ allowed: isOwner(req.user) }));
  router.use(requireOwner);

  const rpc = async (name, args) => {
    const { data, error } = await cloud.admin.rpc(name, args);
    if (error) throw error;
    return data;
  };
  const queryFailure = (res, error) => {
    // Avoid exposing SQL schema internals or credential information to a browser.
    console.error('Admin data query failed:', error?.code || error?.name || 'unknown');
    return res.status(503).json({ error: 'Admin data is unavailable. Confirm that the owner dashboard SQL migration has run.' });
  };

  router.get('/overview', async (_req, res) => {
    try {
      return res.json(await rpc('planwise_admin_overview', { p_live_mode: cloud.liveMode() }));
    } catch (error) { return queryFailure(res, error); }
  });

  router.get('/users', async (req, res) => {
    const plan = text(req.query.plan, 20);
    const sort = text(req.query.sort, 20);
    try {
      return res.json(await rpc('planwise_admin_users', {
        p_live_mode: cloud.liveMode(),
        p_query: text(req.query.q),
        p_plan: ['basic','premium','lifetime'].includes(plan) ? plan : 'all',
        p_sort: ['ai','active'].includes(sort) ? sort : 'newest',
        p_page: integer(req.query.page, 1, 100000),
        p_page_size: integer(req.query.page_size, 25, 100),
      }));
    } catch (error) { return queryFailure(res, error); }
  });

  router.get('/payments', async (req, res) => {
    if (!stripe) return res.status(503).json({ error: 'Stripe is not configured on the server.' });
    try {
      const mode = cloud.liveMode();
      const page = await rpc('planwise_admin_billing_sources', {
        p_live_mode: mode, p_page: integer(req.query.page, 1, 100000), p_page_size: 10,
      });
      const rows = [];
      let unavailable = 0;
      let olderInvoices = 0;
      // Limit concurrency so a dashboard refresh cannot overwhelm Stripe.
      for (let i=0; i<page.sources.length; i+=3) {
        const batch = await Promise.allSettled(page.sources.slice(i,i+3).map(source => loadStripeSource(stripe, source, mode)));
        for (const result of batch) {
          if (result.status !== 'fulfilled') { unavailable++; continue; }
          rows.push(...result.value.rows);
          if (result.value.older) olderInvoices++;
        }
      }
      rows.sort((a,b) => String(b.created_at).localeCompare(String(a.created_at)));
      return res.json({
        rows, page: page.page, page_size: page.page_size, total_sources: page.total,
        test_mode: !mode, unavailable_sources: unavailable, older_invoice_sources: olderInvoices,
      });
    } catch (error) { return queryFailure(res, error); }
  });
  return router;
}

function recordActivity(cloud) {
  return async (req, res) => {
    try {
      const now = new Date().toISOString();
      const { error } = await cloud.admin.from('planwise_activity_days').upsert({
        user_id: req.user.id, activity_day: now.slice(0, 10), last_seen_at: now,
      }, { onConflict: 'user_id,activity_day' });
      if (error) throw error;
      return res.status(204).end();
    } catch (error) {
      console.error('Activity update failed:', error?.code || error?.name || 'unknown');
      return res.status(503).json({ error: 'Activity tracking is temporarily unavailable.' });
    }
  };
}
module.exports = { createAdminRouter, recordActivity, isOwner, requireOwner, paymentRow, invoiceRow, loadStripeSource };
