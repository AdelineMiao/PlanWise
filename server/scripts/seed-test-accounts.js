#!/usr/bin/env node
'use strict';
// Local/server-only QA utility. Never imported by the web application.
require('dotenv').config({ path: require('node:path').resolve(__dirname, '../.env') });
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const APP = 'planwise_cloud_v1';
const SEED = 'planwise_qa_seed_v1';
const fail = message => { throw new Error(message); };
const objectId = value => typeof value === 'string' ? value : value?.id;
const pad = n => String(n).padStart(2,'0');

function parseArgs(argv) {
  const opts = { batch: 'demo-20', apply: false, activity: false, confirmProject: '', help: false };
  for (let i=0; i<argv.length; i++) {
    const arg=argv[i];
    if (arg==='--apply') opts.apply=true;
    else if (arg==='--with-activity') opts.activity=true;
    else if (arg==='--help' || arg==='-h') opts.help=true;
    else if (arg==='--batch' || arg==='--confirm-project') {
      const val=argv[++i];
      if (!val || val.startsWith('--')) fail('Missing value for '+arg);
      opts[arg==='--batch'?'batch':'confirmProject']=val;
    } else fail('Unknown argument: '+arg);
  }
  if (!/^[a-z0-9][a-z0-9-]{0,31}$/.test(opts.batch)) fail('Batch must be 1–32 lowercase letters, digits or hyphens.');
  return opts;
}
function buildAccounts(batch) {
  return Array.from({length:20},(_,i)=>{
    const number=i+1, plan=number<=10?'basic':number<=16?'premium':'lifetime';
    return { number, plan, email:'planwise-qa-'+batch+'-'+pad(number)+'@example.com',
      firstName:'QA '+pad(number), lastName:plan[0].toUpperCase()+plan.slice(1) };
  });
}
function validateEnvironment(env,opts) {
  if (!opts.apply) return null;
  if (!/^sk_test_[A-Za-z0-9_]+$/.test(env.STRIPE_SECRET_KEY||'')) fail('Refusing to run: STRIPE_SECRET_KEY must be a Stripe test secret (sk_test_...).');
  if (String(env.ALLOW_LIVE_PAYMENTS||'').toLowerCase()==='true') fail('Refusing to run while ALLOW_LIVE_PAYMENTS=true.');
  let url;
  try { url=new URL(env.SUPABASE_URL); } catch { fail('SUPABASE_URL is missing or invalid.'); }
  const match=url.hostname.match(/^([a-z0-9]+)\.supabase\.co$/);
  if (url.protocol!=='https:' || !match || url.username || url.password || url.port || url.pathname!=='/' || url.search || url.hash)
    fail('Expected the exact HTTPS Supabase project URL: https://PROJECT.supabase.co');
  const project=match[1];
  if (opts.confirmProject!==project) fail('Target project confirmation required. Add --confirm-project '+project+' after checking this is your intended TEST data project.');
  const secret=env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret || secret.startsWith('sb_publishable_')) fail('Set the server-only Supabase secret/service_role key.');
  const premium=env.STRIPE_PRICE_ID_MONTHLY, lifetime=env.STRIPE_PRICE_ID_LIFETIME;
  if (!/^price_/.test(premium||'') || !/^price_/.test(lifetime||'') || premium===lifetime) fail('Set both distinct test Stripe Price IDs.');
  return {project,url:url.origin,secret,premium,lifetime,ownerId:env.PLANWISE_ADMIN_USER_ID||''};
}
function checkPrices(monthly,lifetime) {
  for (const p of [monthly,lifetime]) {
    if (p.livemode!==false || !p.active || !Number.isInteger(p.unit_amount) || p.unit_amount<=0 || !p.currency)
      fail('Both prices must be active, fixed positive amounts in Stripe test mode.');
  }
  if (monthly.type!=='recurring' || monthly.recurring?.interval!=='month' || monthly.recurring?.interval_count!==1 || monthly.recurring?.usage_type==='metered')
    fail('Monthly price must be a fixed recurring price billed every month.');
  if (lifetime.type!=='one_time') fail('Lifetime price must be a one-time price.');
}
function manifestFile(cfg,opts,accounts,home=os.homedir()) {
  const dir=path.join(home,'.planwise-qa',cfg.project);
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const file=path.join(dir,opts.batch+'.json');
  let manifest, fresh=false;
  if (fs.existsSync(file)) {
    manifest=JSON.parse(fs.readFileSync(file,'utf8'));
    if(manifest.version!==1 || manifest.project!==cfg.project || manifest.batch!==opts.batch ||
      manifest.prices?.premium!==cfg.premium || manifest.prices?.lifetime!==cfg.lifetime ||
      manifest.accounts?.length!==20 ||
      !accounts.every((a,i)=>manifest.accounts[i]?.email===a.email && manifest.accounts[i]?.plan===a.plan &&
        typeof manifest.accounts[i]?.password==='string')) fail('Existing private manifest does not match this batch/project/prices. Stop and inspect it.');
  } else {
    fresh=true;
    manifest={version:1,project:cfg.project,batch:opts.batch,prices:{premium:cfg.premium,lifetime:cfg.lifetime},
      accounts:accounts.map(a=>({...a,password:crypto.randomBytes(24).toString('base64url')+'aA1!'}))};
    fs.writeFileSync(file,JSON.stringify(manifest,null,2)+'\n',{mode:0o600,flag:'wx'});
  }
  fs.chmodSync(file,0o600);
  return {file,manifest,fresh};
}
async function listMatchingUsers(db,accounts) {
  const wanted=new Set(accounts.map(a=>a.email)), found=new Map();
  // Paginate rather than using a partial list (existing signup count may exceed one page).
  for (let page=1;page<=10000;page++) {
    const { data,error }=await db.auth.admin.listUsers({page,perPage:200});
    if(error) throw error;
    const users=data?.users||[];
    for(const user of users) {
      const email=String(user.email||'').toLowerCase();
      if(wanted.has(email)) found.set(email,user);
    }
    if(users.length<200 || found.size===wanted.size) return found;
  }
  fail('User listing exceeded safety limit; no accounts created.');
}
const seedMetadata = (batch, userId, plan, price) => ({
  app: APP, seed: SEED, seed_batch: batch, user_id: userId, plan, price_id:price,
});
const matches = (obj,metadata) => obj?.livemode===false &&
  Object.entries(metadata).every(([key,value])=>obj?.metadata?.[key]===value);
function checkUser(user,account,opts,cfg) {
  if (user?.email!==account.email || user.app_metadata?.planwise_qa_seed!==SEED ||
      user.app_metadata?.planwise_qa_batch!==opts.batch || user.app_metadata?.planwise_qa_plan!==account.plan ||
      user.id===cfg.ownerId) fail('Refusing to touch unmarked or owner account: '+account.email);
  return user;
}
async function getOrCreateUser(db,account,existing,opts,cfg) {
  if(existing) return checkUser(existing,account,opts,cfg);
  const {data,error}=await db.auth.admin.createUser({
    email:account.email,password:account.password,email_confirm:true,
    user_metadata:{firstName:account.firstName,lastName:account.lastName},
    app_metadata:{planwise_qa_seed:SEED,planwise_qa_batch:opts.batch,planwise_qa_plan:account.plan},
  });
  if(error) throw error;
  return checkUser(data.user,account,opts,cfg);
}
const key=(userId,batch,step)=>'pwqa-'+batch+'-'+userId+'-'+step;
async function getCustomer(stripe,user,metadata,opts) {
  const list=await stripe.customers.list({email:user.email,limit:100});
  const found=list.data||[];
  if (list.has_more || found.length>1 || (found[0] && !matches(found[0],metadata))) fail('Unexpected Stripe customer for '+user.email+'; stopping, not modifying it.');
  const customer=found[0]||await stripe.customers.create({
    email:user.email,name:'PlanWise QA '+user.email,metadata,
  },{idempotencyKey:key(user.id,opts.batch,'customer')});
  if (!matches(customer,metadata)) fail('Stripe customer failed test ownership verification.');
  return customer;
}
async function seedSubscription(stripe,customer,user,price,metadata,opts) {
  const list=await stripe.subscriptions.list({customer:customer.id,status:'all',limit:100});
  const records=list.data||[];
  if(list.has_more || records.length>1 || (records[0] && !matches(records[0],metadata))) fail('Unexpected or duplicate subscriptions; no new subscription created.');
  let sub=records[0];
  if(!sub) {
    const setup=await stripe.setupIntents.create({
      customer:customer.id,payment_method:'pm_card_visa',payment_method_types:['card'],
      confirm:true,usage:'off_session',metadata,
    },{idempotencyKey:key(user.id,opts.batch,'setup')});
    if (setup.livemode!==false || setup.status!=='succeeded' || !objectId(setup.payment_method)) fail('Test card setup did not succeed.');
    sub=await stripe.subscriptions.create({
      customer:customer.id,items:[{price:price.id,quantity:1}],default_payment_method:objectId(setup.payment_method),
      collection_method:'charge_automatically',payment_behavior:'error_if_incomplete',
      payment_settings:{payment_method_types:['card']},metadata,
    },{idempotencyKey:key(user.id,opts.batch,'subscription')});
  }
  sub=await stripe.subscriptions.retrieve(sub.id);
  const item=sub.items?.data?.length===1?sub.items.data[0]:null;
  const end=item?.current_period_end||sub.current_period_end;
  if(!matches(sub,metadata)||objectId(sub.customer)!==customer.id ||
    objectId(item?.price)!==price.id || item?.quantity!==1 || sub.status!=='active' ||
    sub.pause_collection || !end || end*1000<=Date.now()) fail('Subscription is not active or does not match the expected test price/customer.');
  const invoiceId=objectId(sub.latest_invoice);
  if(!invoiceId) fail('Subscription has no invoice.');
  const invoice=await stripe.invoices.retrieve(invoiceId);
  if(invoice.livemode!==false || objectId(invoice.customer)!==customer.id || invoice.status!=='paid' ||
    invoice.currency!==price.currency || !(invoice.amount_paid>0)) fail('Subscription invoice was not verified as a paid test invoice.');
  return {source_id:sub.id,user_id:user.id,plan:'premium',active:true,live_mode:false,
    valid_until:new Date(end*1000).toISOString(),stripe_customer_id:customer.id};
}
async function seedLifetime(stripe,customer,user,price,metadata,opts) {
  const list=await stripe.paymentIntents.list({customer:customer.id,limit:100});
  const records=list.data||[];
  if(list.has_more || records.length>1 || (records[0] && !matches(records[0],metadata))) fail('Unexpected or duplicate payments; no new payment created.');
  const initial=records[0]||await stripe.paymentIntents.create({
    amount:price.unit_amount,currency:price.currency,customer:customer.id,
    payment_method:'pm_card_visa',payment_method_types:['card'],confirm:true,
    description:'PlanWise QA Lifetime (test only)',metadata,
  },{idempotencyKey:key(user.id,opts.batch,'lifetime')});
  const pi=await stripe.paymentIntents.retrieve(initial.id,{expand:['latest_charge']});
  const charge=typeof pi.latest_charge==='string'?await stripe.charges.retrieve(pi.latest_charge):pi.latest_charge;
  if (!matches(pi,metadata)||objectId(pi.customer)!==customer.id || pi.status!=='succeeded' ||
      pi.amount!==price.unit_amount || pi.amount_received!==price.unit_amount || pi.currency!==price.currency ||
      !charge?.paid || charge.refunded || charge.disputed || charge.amount_refunded>0) fail('Lifetime test payment did not pass verification.');
  return {source_id:pi.id,user_id:user.id,plan:'lifetime',active:true,live_mode:false,
    valid_until:null,stripe_customer_id:customer.id};
}
async function seedBilling(db,stripe,user,account,prices,opts) {
  if(account.plan==='basic') return null;
  const price=prices[account.plan], metadata=seedMetadata(opts.batch,user.id,account.plan,price.id);
  const customer=await getCustomer(stripe,user,metadata,opts);
  const row=account.plan==='premium'?await seedSubscription(stripe,customer,user,price,metadata,opts):
    await seedLifetime(stripe,customer,user,price,metadata,opts);
  // Same canonical source IDs and shape as billing.js. Webhooks upsert the same source.
  const {error}=await db.from('planwise_entitlements').upsert({...row,updated_at:new Date().toISOString()},{onConflict:'source_id'});
  if(error) throw error;
  return row;
}
async function verifyMembership(db,user,plan) {
  const {data,error}=await db.from('planwise_entitlements').select('plan, valid_until')
    .eq('user_id',user.id).eq('live_mode',false).eq('active',true);
  if(error)throw error;
  const current=(data||[]).filter(row=>!row.valid_until||Date.parse(row.valid_until)>Date.now());
  const actual=current.some(r=>r.plan==='lifetime')?'lifetime':current.some(r=>r.plan==='premium')?'premium':'basic';
  if(actual!==plan)fail('Expected membership '+plan+' but got '+actual+' for '+user.email+'.');
}
async function seedActivity(db,user,account) {
  // Explicitly optional: one UTC day only. Does not overwrite real activity or quotas.
  if (account.number%5===0) return;
  const now=new Date().toISOString(), day=now.slice(0,10);
  const activity=await db.from('planwise_activity_days').upsert({user_id:user.id,activity_day:day,last_seen_at:now},{onConflict:'user_id,activity_day',ignoreDuplicates:true});
  if(activity.error)throw activity.error;
  if(account.number%3===0) return;
  const use=await db.from('planwise_ai_usage').upsert({user_id:user.id,usage_day:day,requests:1+(account.number%5)},{onConflict:'user_id,usage_day',ignoreDuplicates:true});
  if(use.error)throw use.error;
}
function help() {
  console.log('PlanWise QA: 20 virtual accounts (10 Basic, 6 Premium, 4 Lifetime).');
  console.log('Preview only: node scripts/seed-test-accounts.js');
  console.log('Create: node scripts/seed-test-accounts.js --apply --confirm-project PROJECT_REF [--batch demo-20] [--with-activity]');
  console.log('No live charges, no real email, no existing normal-account updates. Credentials stay in ~/.planwise-qa.');
}
async function main(argv=process.argv.slice(2),env=process.env) {
  const opts=parseArgs(argv);
  if(opts.help){help();return;}
  const accounts=buildAccounts(opts.batch);
  console.table(accounts.map(({email,plan})=>({email,plan})));
  if(!opts.apply){console.log('DRY RUN only. No external API requests and no accounts created.');help();return;}
  const cfg=validateEnvironment(env,opts);
  const stripe=require('stripe')(env.STRIPE_SECRET_KEY,{maxNetworkRetries:2});
  const {createClient}=require('@supabase/supabase-js');
  const db=createClient(cfg.url,cfg.secret,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const [premium,lifetime]=await Promise.all([stripe.prices.retrieve(cfg.premium),stripe.prices.retrieve(cfg.lifetime)]);
  checkPrices(premium,lifetime);
  console.log('Confirmed project '+cfg.project+'; Stripe TEST only. Monthly: '+premium.unit_amount+' '+premium.currency+' minor units; lifetime: '+lifetime.unit_amount+' '+lifetime.currency+' minor units.');
  // Read-only schema preflight before creating anything.
  for(const table of ['planwise_entitlements','planwise_activity_days','planwise_ai_usage']){
    const {error}=await db.from(table).select('user_id').limit(1);
    if(error)fail('Missing access or required migration for '+table+'.');
  }
  const {file,manifest,fresh}=manifestFile(cfg,opts,accounts);
  const existing=await listMatchingUsers(db,accounts);
  for(const a of accounts) if(existing.has(a.email)) checkUser(existing.get(a.email),a,opts,cfg);
  if(fresh&&existing.size>0) {
    // The original passwords were lost; do not reset existing users or claim a new manifest works.
    fs.unlinkSync(file);
    fail('This batch already exists but its original private login manifest is missing. Use the original manifest or a new batch name.');
  }
  console.log('Private login credentials: '+file);
  const result=[];
  for(const account of manifest.accounts) {
    const user=await getOrCreateUser(db,account,existing.get(account.email),opts,cfg);
    const membership=await seedBilling(db,stripe,user,account,{premium,lifetime},opts);
    await verifyMembership(db,user,account.plan);
    if(opts.activity)await seedActivity(db,user,account);
    result.push({email:user.email,plan:account.plan,user_id:user.id,stripe_record:membership?.source_id||'—'});
    console.log('OK '+pad(account.number)+'/20 '+account.email+' '+account.plan);
  }
  console.table(result);
  console.log('Completed: 20 accounts, 10 Basic / 6 Premium / 4 Lifetime. TEST data only. Refresh Admin Dashboard.');
  console.log('Keep private login file outside source control. Rerun the same batch to resume; do NOT choose a new batch unless you want 20 more accounts.');
}
if(require.main===module)main().catch(error=>{
  // Avoid printing full API errors that can contain authentication request details.
  console.error('Stopped:',error?.message||'Unknown error');
  console.error('Some records may already have been created. Fix the issue, then rerun the same batch and project.');
  process.exitCode=1;
});
module.exports={parseArgs,buildAccounts,validateEnvironment,checkPrices,manifestFile,checkUser,getOrCreateUser,getCustomer,seedMetadata,seedSubscription,seedLifetime,seedBilling,verifyMembership,seedActivity,main};
