const test = require('node:test');
const assert = require('node:assert/strict');
const { billingController } = require('../billing');

const uid = '12345678-1234-1234-1234-123456789012';
const other = 'abcdefab-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const prices = { premium: 'price_monthly', lifetime: 'price_lifetime' };
const mkMeta = plan => ({ app: 'planwise_cloud_v1', user_id: uid, plan });
process.env.STRIPE_WEBHOOK_SECRET = 'test_webhook_secret';

function response() {
  return { code: 200, value: null, status(code){ this.code=code; return this; },
    json(value){ this.value=value; return this; }, send(value){ this.value=value; return this; } };
}
function fixture() {
  const rows = [];
  let session = { id:'cs_test', status:'complete', payment_status:'paid', mode:'payment',
    metadata:mkMeta('lifetime'), client_reference_id:uid, livemode:false, payment_intent:'pi_test' };
  let charge = { paid:true, amount:8000, amount_refunded:0, refunded:false, disputed:false };
  let sub = { id:'sub_test', metadata:mkMeta('premium'), livemode:false, status:'active',
    current_period_end:Math.floor(Date.now()/1000)+3600, items:{data:[{ price:{id:prices.premium} }]} };
  let checkoutParams;
  let membership = 'basic';
  const services = {
    liveMode:()=>false,
    getMembership:async ()=> membership,
    saveEntitlement:async row => {
      const i=rows.findIndex(r=>r.source_id===row.source_id);
      if(i<0) rows.push(row); else rows[i]=row;
      membership=rows.some(r=>r.active&&r.plan==='lifetime')?'lifetime':rows.some(r=>r.active&&r.plan==='premium')?'premium':'basic';
    }
  };
  const stripe = {
    checkout:{sessions:{
      create: async params => { checkoutParams=params; return {id:'cs_test',url:'https://example.test/checkout'}; },
      retrieve: async()=>session,
      listLineItems:async()=>({data:[{quantity:1,price:{id:prices[session.metadata.plan]}}]}),
    }},
    paymentIntents:{retrieve:async()=>({id:'pi_test',metadata:mkMeta('lifetime'),livemode:false,status:'succeeded',latest_charge:charge})},
    subscriptions:{retrieve:async()=>sub},
    webhooks:{constructEvent:(_body,sig)=>{ if(sig!=='valid')throw Error('bad signature'); return _body; }},
    charges:{retrieve:async()=>({...charge,payment_intent:'pi_test'})}
  };
  const controller = billingController(stripe, prices, 'https://planwise.example', services);
  const webhook = async(type, object, sig='valid') => {
    const res=response(); await controller.webhook({body:{type,livemode:false,data:{object}},get:()=>sig},res); return res;
  };
  return { rows, controller, webhook, getParams:()=>checkoutParams,
    setSession:value=>{session={...session,...value};},
    setCharge:value=>{charge={...charge,...value};},
    setSub:value=>{sub={...sub,...value};} };
}

test('checkout identity is taken from the authenticated user, not client input',async()=>{
  const f=fixture(), res=response();
  await f.controller.createSession({user:{id:uid,email:'user@example.test'},body:{plan:'lifetime',user_id:other}},res);
  assert.equal(res.code,200); assert.equal(f.getParams().metadata.user_id,uid);
  assert.equal(f.getParams().payment_intent_data.metadata.user_id,uid);
  assert.equal(f.rows.length,0);
});
test('unpaid checkout does not grant membership',async()=>{
  const f=fixture(), res=response(); f.setSession({payment_status:'unpaid'});
  await f.controller.verifySession({params:{sessionId:'cs_test'},user:{id:uid}},res);
  assert.deepEqual(res.value,{verified:false,plan:'basic'}); assert.equal(f.rows.length,0);
});
test('another account cannot claim a paid checkout',async()=>{
  const f=fixture(), res=response();
  await f.controller.verifySession({params:{sessionId:'cs_test'},user:{id:other}},res);
  assert.equal(res.code,403); assert.equal(f.rows.length,0);
});
test('signed payment event grants only the correct user and repeat events upsert',async()=>{
  const f=fixture(); const obj={id:'cs_test',metadata:mkMeta('lifetime')};
  assert.equal((await f.webhook('checkout.session.completed',obj)).code,200);
  assert.equal((await f.webhook('checkout.session.completed',obj)).code,200);
  assert.equal(f.rows.length,1); assert.equal(f.rows[0].user_id,uid);
  assert.equal(f.rows[0].active,true);
});
test('invalid webhook signatures do not grant access',async()=>{
  const f=fixture(); const res=await f.webhook('checkout.session.completed',{id:'cs_test',metadata:mkMeta('lifetime')},'forged');
  assert.equal(res.code,400); assert.equal(f.rows.length,0);
});
test('full refund revokes lifetime and replay cannot restore it',async()=>{
  const f=fixture(); const obj={id:'cs_test',metadata:mkMeta('lifetime')};
  await f.webhook('checkout.session.completed',obj);
  f.setCharge({refunded:true,amount_refunded:8000});
  await f.webhook('charge.refunded',{payment_intent:'pi_test'});
  assert.equal(f.rows[0].active,false);
  await f.webhook('checkout.session.completed',obj);
  assert.equal(f.rows[0].active,false);
});
test('cancelled subscription revokes premium access',async()=>{
  const f=fixture(), obj={id:'sub_test',metadata:mkMeta('premium')};
  await f.webhook('customer.subscription.created',obj);
  assert.equal(f.rows[0].active,true);
  f.setSub({status:'canceled'});
  await f.webhook('customer.subscription.deleted',obj);
  assert.equal(f.rows[0].active,false);
});
