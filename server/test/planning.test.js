const test=require('node:test');
const assert=require('node:assert/strict');
const express=require('express');
const {sanitizeProfile,cleanSuggestions,safeCalendar,safeJournal,profileRouter}=require('../planning');
test('planning profile only accepts manually supplied bounded fields',()=>{
  assert.deepEqual(sanitizeProfile({goals:' exam ',deadlines:'Friday',routine:'mornings',oura:{score:80}}),{goals:'exam',deadlines:'Friday',routine:'mornings'});
  assert.equal(sanitizeProfile({goals:'x'.repeat(1501),deadlines:'',routine:''}),null);
  assert.deepEqual(sanitizeProfile({goals:'',deadlines:'',routine:''}),{goals:'',deadlines:'',routine:''});
});
test('AI calendar context and output explicitly exclude extra properties',()=>{
  const source={title:'Study',start:'2026-12-27T10:00:00',end:'2026-12-27T11:00:00',oura:{readiness:90}};
  assert(!('oura' in safeCalendar([source])[0]));
  assert.deepEqual(safeJournal({journal_date:'2026-12-27',data:{reflection:'A good day',mood:{oura:90},stressSeconds:2000}}),{date:'2026-12-27',reflection:'A good day'});
  const result=cleanSuggestions({summary:'Study',suggestions:[{title:'Review',duration_min:45,priority:'high',preferred_time:'10:00',reason:'Goal',category:'study',oura:99},{title:'Invalid',duration_min:-10}]});
  assert.deepEqual(cleanSuggestions({summary:'Your protected day',suggestions:[]}),{summary:'Your protected day',suggestions:[]});
  assert.equal(result.suggestions.length,1);assert.equal(result.suggestions[0].preferred_time,'10:00');assert(!('oura' in result.suggestions[0]));
});
test('profile API isolates authenticated accounts and allows deletion',async t=>{
  const rows=new Map();
  const db={from(name){
    assert.equal(name,'planwise_planning_profiles');
    let id,action='select';
    const q={select(){return q;},eq(key,v){assert.equal(key,'user_id');id=v;return q;},maybeSingle(){return q;},upsert(row){rows.set(row.user_id,row);action='write';return q;},delete(){action='delete';return q;},
      then(resolve){if(action==='delete')rows.delete(id);resolve({data:action==='select'?rows.get(id)||null:null,error:null});}};return q;
  }};
  const cloud={admin:db,requireUser(req,res,next){const id=req.get('x-user');if(!id)return res.sendStatus(401);req.user={id};next();},requirePremium(req,res,next){next();}};
  const app=express();app.use(express.json());app.use('/profile',profileRouter(express,cloud));
  const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port+'/profile';
  const req=(id,method='GET',body)=>fetch(base,{method,headers:{'Content-Type':'application/json',...(id?{'x-user':id}:{})},...(body?{body:JSON.stringify(body)}:{})});
  assert.equal((await req('')).status,401);
  assert.equal((await req('a','PUT',{goals:'Exam',deadlines:'Friday',routine:'morning',user_id:'b'})).status,200);
  assert.equal((await(await req('a')).json()).profile.goals,'Exam');
  assert.equal((await(await req('b')).json()).profile,null);
  assert.equal((await req('a','DELETE')).status,200);
  assert.equal((await(await req('a')).json()).profile,null);
});
