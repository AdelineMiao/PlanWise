const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { isOwner, createAdminRouter, recordActivity, loadStripeSource } = require('../admin');
const owner = '12345678-1234-4abc-8abc-123456789abc';
const regular = '87654321-4321-4abc-8abc-abcdef123456';
test('Only configured exact authenticated UUID is the owner; missing setting fails closed', () => {
  assert.equal(isOwner({id:owner}, owner), true);
  assert.equal(isOwner({id:regular, user_metadata:{role:'admin', id:owner}}, owner), false);
  assert.equal(isOwner({id:owner}, ''), false);
  assert.equal(isOwner({id:owner}, 'owner@example.com'), false);
  assert.equal(isOwner(null, owner), false);
});
test('Admin endpoints deny anonymous and regular users before touching data', async () => {
  const previous = process.env.PLANWISE_ADMIN_USER_ID;
  process.env.PLANWISE_ADMIN_USER_ID = owner;
  let calls=0;
  const cloud = {
    liveMode: () => false,
    requireUser(req,res,next) {
      const id = req.headers.authorization === 'Bearer owner' ? owner :
        req.headers.authorization === 'Bearer regular' ? regular : null;
      if (!id) return res.sendStatus(401);
      req.user={id}; next();
    },
    admin:{rpc:async() => { calls++; return {data:{ok:true}}; }}
  };
  const app=express(); app.use('/admin',createAdminRouter(express,{cloud,stripe:null}));
  const server=app.listen(0,'127.0.0.1'); await new Promise(resolve=>server.once('listening',resolve));
  const request=(path,token)=>fetch('http://127.0.0.1:'+server.address().port+'/admin'+path, {headers:token?{Authorization:'Bearer '+token}:{}});
  try {
    for(const route of ['/overview','/users','/payments']) {
      assert.equal((await request(route)).status,401);
      assert.equal((await request(route,'regular')).status,403);
    }
    assert.deepEqual(await (await request('/access','regular')).json(),{allowed:false});
    assert.deepEqual(await (await request('/access','owner')).json(),{allowed:true});
    assert.equal(calls,0);
    const response=await request('/overview','owner');
    assert.equal(response.status,200);
    assert.match(response.headers.get('cache-control'),/no-store/);
    assert.deepEqual(await response.json(),{ok:true});
    assert.equal(calls,1);
    delete process.env.PLANWISE_ADMIN_USER_ID;
    assert.equal((await request('/overview','owner')).status,403);
  } finally {
    if(previous===undefined)delete process.env.PLANWISE_ADMIN_USER_ID; else process.env.PLANWISE_ADMIN_USER_ID=previous;
    await new Promise(resolve=>server.close(resolve));
  }
});
test('Stripe source must match exact account, app, plan and billing mode', async () => {
  const source={source_id:'pi_demo',user_id:owner,email:'owner@example.com',plan:'lifetime',active:false};
  const payment={id:'pi_demo',livemode:false,metadata:{app:'planwise_cloud_v1',user_id:owner,plan:'lifetime'},status:'succeeded',amount:8000,amount_received:8000,currency:'usd',created:1700000000,latest_charge:{refunded:true,amount_refunded:8000}};
  const stripe={paymentIntents:{retrieve:async()=>payment}};
  const result=await loadStripeSource(stripe,source,false);
  assert.equal(result.rows[0].status,'refunded');
  assert.equal(result.rows[0].amount_paid,8000);
  assert.equal(result.rows[0].amount_refunded,8000);
  await assert.rejects(loadStripeSource(stripe,{...source,user_id:regular},false),/ownership/);
  await assert.rejects(loadStripeSource(stripe,source,true),/ownership/);
});
test('Premium payments use Stripe invoices and exclude other billing modes', async () => {
  const source={source_id:'sub_demo',user_id:owner,plan:'premium',active:true};
  const stripe={subscriptions:{retrieve:async()=>({livemode:false,metadata:{app:'planwise_cloud_v1',user_id:owner,plan:'premium'}})},invoices:{list:async()=>({has_more:true,data:[{id:'in_test',livemode:false,amount_paid:1000,status:'paid'},{id:'in_live',livemode:true}]})}};
  const result=await loadStripeSource(stripe,source,false);
  assert.deepEqual(result.rows.map(x=>x.id),['in_test']);
  assert.equal(result.older,true);
});
test('Activity is recorded for authenticated user only, ignoring request body',async()=>{
  let row,table;
  const cloud={admin:{from:name=>{table=name;return {upsert:async value=>{row=value;return {error:null}}}}}};
  let status;
  const res={status(code){status=code;return this;},end(){}};
  await recordActivity(cloud)({user:{id:regular},body:{user_id:owner}},res);
  assert.equal(table,'planwise_activity_days');assert.equal(row.user_id,regular);
  assert.equal(row.activity_day,new Date().toISOString().slice(0,10));assert.equal(status,204);
});
