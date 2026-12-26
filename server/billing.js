// All entitlement decisions use server-authenticated identities and canonical Stripe objects.
const MARKER = 'planwise_cloud_v1';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const idOf = value => typeof value === 'string' ? value : value?.id;
const validMetadata = (meta, plan) => meta?.app === MARKER && meta?.plan === plan && UUID.test(meta?.user_id || '');

function billingController(stripe, prices, clientUrl, services = require('./cloud')) {
  const { saveEntitlement, getMembership, liveMode } = services;
  const enabled = () => Boolean(stripe && process.env.STRIPE_WEBHOOK_SECRET &&
    (!liveMode() || process.env.ALLOW_LIVE_PAYMENTS === 'true'));

  async function syncSubscription(subId) {
    const sub = await stripe.subscriptions.retrieve(subId);
    if (!validMetadata(sub.metadata, 'premium') || sub.livemode !== liveMode()) return null;
    const item = sub.items?.data?.find(i => idOf(i.price) === prices.premium);
    const periodEnd = item?.current_period_end || sub.current_period_end;
    const active = Boolean(item && sub.status === 'active' && periodEnd && periodEnd * 1000 > Date.now() && !sub.pause_collection);
    await saveEntitlement({
      source_id: sub.id, user_id: sub.metadata.user_id, plan: 'premium',
      active, live_mode: sub.livemode, valid_until: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
      stripe_customer_id: idOf(sub.customer) || null,
    });
    return active;
  }

  async function syncLifetime(piId) {
    const pi = await stripe.paymentIntents.retrieve(piId, { expand: ['latest_charge'] });
    if (!validMetadata(pi.metadata, 'lifetime') || pi.livemode !== liveMode()) return null;
    const charge = typeof pi.latest_charge === 'string' ? await stripe.charges.retrieve(pi.latest_charge) : pi.latest_charge;
    const active = pi.status === 'succeeded' && Boolean(charge?.paid) &&
      !charge.refunded && !charge.disputed && charge.amount_refunded < charge.amount;
    await saveEntitlement({
      source_id: pi.id, user_id: pi.metadata.user_id, plan: 'lifetime',
      active, live_mode: pi.livemode, valid_until: null,
      stripe_customer_id: idOf(pi.customer) || null,
    });
    return active;
  }

  async function fulfillSession(sessionId, expectedUser) {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    const { plan, user_id: userId } = session.metadata || {};
    if (!['premium','lifetime'].includes(plan) || !validMetadata(session.metadata, plan) ||
        session.client_reference_id !== userId || session.livemode !== liveMode() ||
        (expectedUser && expectedUser !== userId)) {
      const error = new Error('Checkout session does not belong to this PlanWise account.');
      error.status = 403; throw error;
    }
    if (session.status !== 'complete' || session.payment_status !== 'paid') return false;
    const items = await stripe.checkout.sessions.listLineItems(sessionId, { limit: 10 });
    if (items.data.length !== 1 || items.data[0].quantity !== 1 ||
        idOf(items.data[0].price) !== prices[plan]) {
      throw new Error('Unexpected Stripe Checkout price.');
    }
    if (plan === 'premium' && session.mode === 'subscription' && idOf(session.subscription)) {
      return Boolean(await syncSubscription(idOf(session.subscription)));
    }
    if (plan === 'lifetime' && session.mode === 'payment' && idOf(session.payment_intent)) {
      return Boolean(await syncLifetime(idOf(session.payment_intent)));
    }
    return false;
  }

  async function createSession(req, res) {
    if (!enabled()) return res.status(503).json({ error: 'Checkout is unavailable. Please try again later.' });
    const plan = req.body.plan;
    if (!['premium', 'lifetime'].includes(plan)) return res.status(400).json({ error: 'Invalid plan.' });
    if (!prices[plan]) return res.status(503).json({ error: 'This plan is not configured.' });
    try {
      const current = await getMembership(req.user.id);
      if (current !== 'basic') return res.status(409).json({ error: 'You already have a paid membership. Manage it before buying another plan.' });
      const metadata = { app: MARKER, plan, user_id: req.user.id };
      const session = await stripe.checkout.sessions.create({
        mode: plan === 'premium' ? 'subscription' : 'payment',
        line_items: [{ price: prices[plan], quantity: 1 }],
        client_reference_id: req.user.id,
        customer_email: req.user.email,
        success_url: clientUrl + '/payment/success?session_id={CHECKOUT_SESSION_ID}',
        cancel_url: clientUrl + '/membership',
        metadata,
        ...(plan === 'premium' ? { subscription_data: { metadata } } : { payment_intent_data: { metadata } })
      });
      return res.json({ sessionId: session.id, url: session.url });
    } catch (error) {
      console.error('Checkout creation failed:', error.message);
      return res.status(500).json({ error: 'Unable to open checkout. Check your Stripe configuration.' });
    }
  }

  async function verifySession(req, res) {
    if (!enabled()) return res.status(503).json({ error: 'Checkout is unavailable.' });
    try {
      const verified = await fulfillSession(req.params.sessionId, req.user.id);
      const plan = await getMembership(req.user.id);
      return res.json({ verified, plan });
    } catch (error) {
      console.error('Checkout verification failed:', error.message);
      return res.status(error.status || 500).json({ error: error.status === 403 ? error.message : 'Unable to verify payment.' });
    }
  }

  async function webhook(req, res) {
    if (!enabled()) return res.status(503).send('Webhook configuration missing');
    let evt;
    try {
      evt = stripe.webhooks.constructEvent(req.body, req.get('stripe-signature'), process.env.STRIPE_WEBHOOK_SECRET);
    } catch (err) {
      return res.status(400).send('Invalid Stripe signature');
    }

    try {
      const obj = evt.data.object;
      if (evt.livemode !== liveMode()) return res.json({ received: true });
      if (['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(evt.type)) {
        if (obj.metadata?.app === MARKER) await fulfillSession(obj.id);
      } else if (evt.type.startsWith('customer.subscription.')) {
        if (obj.metadata?.app === MARKER) await syncSubscription(obj.id);
      } else if (['invoice.paid', 'invoice.payment_failed'].includes(evt.type)) {
        const subId = idOf(obj.subscription || obj.parent?.subscription_details?.subscription);
        if (subId) await syncSubscription(subId);
      } else if (evt.type === 'charge.refunded') {
        if (idOf(obj.payment_intent)) await syncLifetime(idOf(obj.payment_intent));
      } else if (['charge.dispute.created','charge.dispute.closed'].includes(evt.type)) {
        const charge = await stripe.charges.retrieve(idOf(obj.charge));
        if (idOf(charge.payment_intent)) await syncLifetime(idOf(charge.payment_intent));
      }
      return res.json({ received: true });
    } catch (error) {
      console.error('Stripe webhook processing failed:', error.message);
      return res.status(500).send('Retry webhook');
    }
  }
  return { enabled, createSession, verifySession, webhook };
}
module.exports = { billingController };
