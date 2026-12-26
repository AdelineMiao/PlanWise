const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {parseArgs,buildAccounts,validateEnvironment,checkPrices,manifestFile,checkUser,seedBilling,seedActivity,seedSubscription,seedLifetime,seedMetadata}=require('../scripts/seed-test-accounts');
const opts={batch:'demo-20',apply:true,confirmProject:'abcd'};
const env={SUPABASE_URL:'https://abcd.supabase.co',SUPABASE_SECRET_KEY:'sb_secret_mock',STRIPE_SECRET_KEY:'sk_test_mock',STRIPE_PRICE_ID_MONTHLY:'price_monthly',STRIPE_PRICE_ID_LIFETIME:'price_lifetime',ALLOW_LIVE_PAYMENTS:'false'};
const monthly={id:'price_monthly',livemode:false,active:true,unit_amount:900,currency:'usd',type:'recurring',recurring:{interval:'month',interval_count:1,usage_type:'licensed'}};
const lifetime={id:'price_lifetime',livemode:false,active:true,unit_amount:8000,currency:'usd',type:'one_time'};
test('Exactly 20 deterministic accounts; 10 basic, 6 monthly, 4 lifetime',()=>{
 const accounts=buildAccounts(opts.batch);
 assert.deepEqual(accounts.reduce((a,u)=>(a[u.plan]=(a[u.plan]||0)+1,a),{}),{basic:10,premium:6,lifetime:4});
 assert.equal(new Set(accounts.map(u=>u.email)).size,20);
 assert.ok(accounts.every(a=>a.email.endsWith('@example.com')));
 assert.equal(parseArgs([]).apply,false);
 assert.throws(()=>parseArgs(['--batch','../oops']),/Batch/);
});
test('Live key, live permission, improper project confirmation and wrong prices fail closed',()=>{
 assert.equal(validateEnvironment(env,{apply:false}),null);
 assert.equal(validateEnvironment(env,opts).project,'abcd');
 assert.throws(()=>validateEnvironment({...env,STRIPE_SECRET_KEY:'sk_live_mock'},opts),/test secret/);
 assert.throws(()=>validateEnvironment({...env,ALLOW_LIVE_PAYMENTS:'true'},opts),/ALLOW_LIVE/);
 assert.throws(()=>validateEnvironment(env,{...opts,confirmProject:'other'}),/confirmation required/);
 assert.throws(()=>validateEnvironment({...env,SUPABASE_URL:'https://abcd.supabase.co.evil.example.com'},opts),/HTTPS Supabase/);
 assert.throws(()=>checkPrices({...monthly,livemode:true},lifetime),/test mode/);
 assert.throws(()=>checkPrices({...monthly,recurring:{interval:'year',interval_count:1}},lifetime),/month/);
 assert.doesNotThrow(()=>checkPrices(monthly,lifetime));
});
test('Login manifest is private, stable on rerun and contains 20 different generated passwords',()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'planwise-qa-'));
 try{
  const cfg=validateEnvironment(env,opts),accounts=buildAccounts(opts.batch);
  const first=manifestFile(cfg,opts,accounts,temp),second=manifestFile(cfg,opts,accounts,temp);
  assert.equal(first.fresh,true);assert.equal(second.fresh,false);
  assert.deepEqual(first.manifest,second.manifest);
  assert.equal(new Set(first.manifest.accounts.map(a=>a.password)).size,20);
  assert.equal(fs.statSync(first.file).mode&0o777,0o600);
 }finally{fs.rmSync(temp,{recursive:true,force:true});}
});
test('Never take ownership of real or admin accounts with coincident email',()=>{
 const account=buildAccounts(opts.batch)[0], cfg=validateEnvironment(env,opts);
 const user={id:'qa-user',email:account.email,app_metadata:{planwise_qa_seed:'planwise_qa_seed_v1',planwise_qa_batch:opts.batch,planwise_qa_plan:'basic'}};
 assert.equal(checkUser(user,account,opts,cfg),user);
 assert.throws(()=>checkUser({...user,app_metadata:{}},account,opts,cfg),/unmarked/);
 assert.throws(()=>checkUser(user,account,opts,{...cfg,ownerId:user.id}),/owner/);
});
function mockStripe(){
 let customer=null,sub=null,pi=null,meta;
 const counts={customers:0,setup:0,subscriptions:0,payments:0};
 const mock={
  customers:{list:async()=>({data:customer?[customer]:[],has_more:false}),create:async p=>(counts.customers++,customer={id:'cus_qa',livemode:false,metadata:p.metadata})},
  setupIntents:{create:async p=>(counts.setup++,{livemode:false,status:'succeeded',payment_method:'pm_attached'})},
  subscriptions:{
   list:async()=>({data:sub?[sub]:[]}),create:async p=>(counts.subscriptions++,sub={id:'sub_qa',livemode:false,metadata:p.metadata,customer:p.customer,items:{data:[{price:monthly,quantity:1}]},status:'active',current_period_end:Math.floor(Date.now()/1000)+86400,latest_invoice:'in_qa'}),
   retrieve:async()=>sub,
  },
  invoices:{retrieve:async()=>({livemode:false,customer:'cus_qa',status:'paid',currency:'usd',amount_paid:900})},
  paymentIntents:{
   list:async()=>({data:pi?[pi]:[]}),create:async p=>(counts.payments++,pi={id:'pi_qa',livemode:false,metadata:p.metadata,customer:p.customer,status:'succeeded',amount:p.amount,amount_received:p.amount,currency:p.currency,latest_charge:{paid:true,refunded:false,disputed:false,amount_refunded:0}}),
   retrieve:async()=>pi,
  }
 };
 return {mock,counts};
}
for(const plan of ['premium','lifetime'])test('Paid '+plan+' creates canonical test Stripe record and rerun does not create duplicate',async()=>{
 const {mock,counts}=mockStripe(),rows=[];
 const db={from:name=>({upsert:async row=>{assert.equal(name,'planwise_entitlements');rows.push(row);return{error:null}}})};
 const user={id:'qa-user',email:'qa@example.com'},account={plan};
 const first=await seedBilling(db,mock,user,account,{premium:monthly,lifetime},opts);
 const again=await seedBilling(db,mock,user,account,{premium:monthly,lifetime},opts);
 assert.equal(first.source_id,again.source_id);assert.equal(first.live_mode,false);assert.equal(first.active,true);
 assert.equal(counts.customers,1);assert.equal(counts.subscriptions,plan==='premium'?1:0);assert.equal(counts.payments,plan==='lifetime'?1:0);
 assert.equal(rows.length,2);
});
test('Unpaid invoices and refunded lifetime records cannot be activated or re-purchased',async()=>{
 const user={id:'qa-user',email:'qa@example.com'};
 const subMock=mockStripe().mock;
 subMock.invoices.retrieve=async()=>({livemode:false,customer:'cus_qa',status:'open',currency:'usd',amount_paid:0});
 await assert.rejects(seedSubscription(subMock,{id:'cus_qa'},user,monthly,seedMetadata(opts.batch,user.id,'premium',monthly.id),opts),/not verified/);
 const {mock,counts}=mockStripe();
 const retrieve=mock.paymentIntents.retrieve;
 mock.paymentIntents.retrieve=async()=>{const pi=await retrieve();return {...pi,latest_charge:{...pi.latest_charge,refunded:true}}};
 await assert.rejects(seedLifetime(mock,{id:'cus_qa'},user,lifetime,seedMetadata(opts.batch,user.id,'lifetime',lifetime.id),opts),/did not pass/);
 await assert.rejects(seedLifetime(mock,{id:'cus_qa'},user,lifetime,seedMetadata(opts.batch,user.id,'lifetime',lifetime.id),opts),/did not pass/);
 assert.equal(counts.payments,1);
});
test('Optional mock activity ignores duplicate rows and only uses QA user ID',async()=>{
 const writes=[];
 const db={from:table=>({upsert:async(row,options)=>{writes.push({table,row,options});return{error:null}}})};
 await seedActivity(db,{id:'qa-user'},{number:1});
 assert.equal(writes.length,2);assert.ok(writes.every(x=>x.row.user_id==='qa-user'&&x.options.ignoreDuplicates));
 await seedActivity(db,{id:'qa-user'},{number:5});
 assert.equal(writes.length,2);
});
