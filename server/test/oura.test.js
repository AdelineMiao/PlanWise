const test=require('node:test');
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const express=require('express');
const {createOuraRouter,seal,unseal,validRange,normalize,loadDaily,loadDailyData}=require('../oura');
const {sanitizeMessages,cleanResult}=require('../journal');
const day='2026-12-25';
test('encrypted tokens authenticate ciphertext and account',()=>{
  const key=crypto.randomBytes(32),token={access:'secret-access',refresh:'secret-refresh'};
  const value=seal(token,key,'user-a');
  assert(!value.includes('secret'));
  assert.deepEqual(unseal(value,key,'user-a'),token);
  assert.throws(()=>unseal(value,key,'user-b'));
  assert.throws(()=>unseal(value,crypto.randomBytes(32),'user-a'));
});
test('date validation rejects impossible, excessive, and future ranges',()=>{
  assert.equal(validRange('2026-12-01',day),true);
  assert.equal(validRange('2026-11-01',day),false);
  assert.equal(validRange('2026-02-31',day),false);
  assert.equal(validRange(day,'2026-12-24'),false);
  assert.equal(validRange('2099-01-01','2099-01-02'),false);
});
test('normalize preserves missing data, zero steps, and longest main sleep',()=>{
  const result=normalize([{day,score:81}],[{day,score:79}],[{day,score:72,steps:0}],[
    {day,type:'nap',total_sleep_duration:99999},
    {day,type:'long_sleep',total_sleep_duration:12000},
    {day,type:'long_sleep',total_sleep_duration:25000,average_hrv:44,lowest_heart_rate:57},
    {day:'2026-12-24',type:'long_sleep',total_sleep_duration:20000},
  ]);
  assert.equal(result[0].sleepScore,null);
  assert.deepEqual(result[1],{day,sleepScore:81,readinessScore:79,activityScore:72,steps:0,sleepSeconds:25000,restingHeartRate:57,hrv:44});
});
test('Oura collection pagination includes bearer and user agent and filters dates',async()=>{
  const calls=[];
  const data=await loadDaily(async(url,opts)=>{
    const u=new URL(url);calls.push(u);
    assert.equal(opts.headers.Authorization,'Bearer x');
    assert.equal(opts.headers['User-Agent'],'PlanWise/1.0');
    if(u.pathname.endsWith('daily_sleep')&&!u.searchParams.has('next_token')) return Response.json({data:[{day,score:80}],next_token:'next'});
    return Response.json({data:[{day:'2025-01-01',score:99}]});
  },'x',day,day);
  assert.equal(calls.length,7);assert.equal(data.length,1);assert.equal(data[0].sleepScore,80);
});
function makeDb(){
  const rows=new Map();
  return {rows,from(){
    let action='select',values,filters=[],single=false,returning=false;
    const q={
      select(){returning=true;return q;},
      upsert(v){action='upsert';values=v;return q;},
      update(v){action='update';values=v;return q;},
      delete(){action='delete';return q;},
      eq(k,v){filters.push(r=>r[k]===v);return q;},
      is(k,v){filters.push(r=>(r[k]??null)===v);return q;},
      not(k,_op,v){filters.push(r=>(r[k]??null)!==v);return q;},
      gt(k,v){filters.push(r=>r[k]>v);return q;},
      or(expr){const stamp=expr.split('operation_until.lt.')[1];filters.push(r=>!r.operation_until||r.operation_until<stamp);return q;},
      maybeSingle(){single=true;return q;},
      then(resolve,reject){
        try {
          let result=[];
          if(action==='upsert'){if(!rows.has(values.user_id))rows.set(values.user_id,{...values});}
          else for(const r of rows.values())if(filters.every(f=>f(r))){
            if(action==='update')Object.assign(r,values);
            result.push({...r});
            if(action==='delete')rows.delete(r.user_id);
          }
          resolve({data:single?result[0]||null:returning?result:null,error:null});
        }catch(e){reject(e);}
      },
    };return q;
  }};
}
test('OAuth routes require auth, bind state to account, consume it once, refresh and disconnect',async t=>{
  const db=makeDb();const requests=[];
  let refreshes=0, denyDaily=false, denySleepDetail=false;
  const env={OURA_CLIENT_ID:'client',OURA_CLIENT_SECRET:'secret',OURA_REDIRECT_URI:'https://api.example/api/oura/callback',OURA_TOKEN_ENCRYPTION_KEY:crypto.randomBytes(32).toString('base64')};
  const cloud={admin:db,requireUser(req,res,next){const id=req.get('x-test-user');if(!id)return res.status(401).json({error:'auth'});req.user={id};next();}};
  const fetcher=async(url,opts)=>{
    requests.push({url,opts});
    if(url.includes('/oauth/token')) {
      const refresh=opts.body.get('grant_type')==='refresh_token';if(refresh)refreshes++;
      return Response.json({access_token:refresh?'access2':'access1',refresh_token:refresh?'refresh2':'refresh1',expires_in:3600,scope:refresh?['daily','other']:'daily:read'});
    }
    if(url.includes('/oauth/revoke'))return Response.json({});
    if(denyDaily && url.includes('/daily_readiness?'))return Response.json({},{status:403});
    if(denySleepDetail && (url.includes('/sleep?') || url.includes('/daily_stress?') || url.includes('/workout?')))return Response.json({},{status:403});
    if(url.includes('/daily_sleep?'))return Response.json({data:[{day,score:89}]});
    return Response.json({data:[]});
  };
  const app=express();app.use(express.json());app.use('/oura',createOuraRouter(express,{cloud,clientUrl:'https://planwise.example',env,fetcher}));
  const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port+'/oura';
  async function req(path,user='a',method='GET',body){const r=await fetch(base+path,{method,headers:{...(user?{'x-test-user':user}:{}),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json()};}
  assert.equal((await req('/status','')).status,401);
  const start=await req('/connect','a','POST');assert.equal(start.status,200);
  const url=new URL(start.body.url),state=url.searchParams.get('state');
  assert.equal(url.searchParams.get('scope'),'daily workout stress');
  assert.equal(db.rows.get('a').state_hash===state,false);
  assert.equal((await req('/complete','b','POST',{code:'code',state})).status,400);
  assert.equal((await req('/complete','a','POST',{code:'code',state})).status,200);
  // An unfamiliar scope representation must not reject a token when Oura
  // confirms permission for every requested daily summary.
  assert.equal((await req('/status','a')).body.connected,true);
  for(const type of ['daily_sleep','daily_readiness','daily_activity']) {
    assert(requests.some(r=>new URL(r.url).pathname.endsWith('/'+type) && r.opts.headers.Authorization==='Bearer access1'));
  }
  assert.equal((await req('/complete','a','POST',{code:'code',state})).status,400);
  assert.equal((await req('/status','b')).body.connected,false);
  assert(!JSON.stringify(db.rows.get('a')).includes('access1'));
  db.rows.get('a').expires_at='2020-01-01';
  denySleepDetail=true;
  const result=await req('/daily?start='+day+'&end='+day,'a');
  assert.equal(result.status,200);assert.equal(result.body.days[0].sleepScore,89);assert.equal(refreshes,1);
  assert.equal(result.body.availability.workout,'not_authorized');assert.equal(result.body.availability.stress,'not_authorized');
  assert(!JSON.stringify(result.body).includes('access2'));
  assert.equal((await req('/daily?start='+day+'&end='+day,'b')).status,404);
  assert.equal((await req('/disconnect','a','DELETE')).body.connected,false);
  assert(!db.rows.has('a'));assert(requests.some(r=>r.url.includes('/oauth/revoke')));
  // A successful token exchange is not enough if Oura denies a core endpoint.
  const secondStart=await req('/connect','a','POST');
  const secondState=new URL(secondStart.body.url).searchParams.get('state');
  denyDaily=true;
  const revokedBefore=requests.filter(r=>r.url.includes('/oauth/revoke')).length;
  const denied=await req('/complete','a','POST',{code:'code',state:secondState});
  assert.equal(denied.status,403);assert.match(denied.body.error,/daily data permission/);
  assert.equal((await req('/status','a')).body.connected,false);
  assert(!db.rows.has('a'));
  assert.equal(requests.filter(r=>r.url.includes('/oauth/revoke')).length,revokedBefore+1);
});
test('journal reflection validates only manual messages and known draft fields',()=>{
  assert.equal(sanitizeMessages([{role:'system',text:'no'}]),null);
  const input=sanitizeMessages([{role:'user',text:'Good day',oura:{readiness:90}}]);
  assert.deepEqual(input,[{role:'user',text:'Good day'}]);
  assert.deepEqual(cleanResult({reply:'Nice!',mood:'good',energy:0,reflection:'Good day',readiness:90}),{reply:'Nice!',draft:{mood:'good',reflection:'Good day'}});
});

test('optional stress and workouts preserve real values and deduplicate workouts',async()=>{
  const data=await loadDailyData(async url=>{
    if(url.includes('/daily_stress?'))return Response.json({data:[{day,stress_high:1800,recovery_high:900,day_summary:'normal'}]});
    if(url.includes('/workout?')) {
      const record={id:'w',day,activity:'walking',intensity:'easy',start_datetime:day+'T10:00:00Z',end_datetime:day+'T10:45:00Z'};
      return Response.json({data:[record,record]});
    }
    return Response.json({data:[]});
  },'x',day,day);
  assert.equal(data.availability.workout,'available');
  assert.equal(data.days[0].stressSeconds,1800);
  assert.equal(data.days[0].workouts.length,1);
  assert.equal(data.days[0].workouts[0].durationSeconds,2700);
  assert(!JSON.stringify(data).includes('calories'));
});
