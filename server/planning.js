// Only independent, user-entered goals. Oura data never enters this module.
const FIELDS = ['goals','deadlines','routine'];
function sanitizeProfile(value) {
  if (!value || !FIELDS.every(k => typeof value[k] === 'string' && value[k].length <= 1500)) return null;
  return Object.fromEntries(FIELDS.map(k => [k,value[k].trim()]));
}
async function getProfile(admin,userId) {
  const {data,error}=await admin.from('planwise_planning_profiles').select('goals,deadlines,routine').eq('user_id',userId).maybeSingle();
  if(error)throw error;
  return data ? sanitizeProfile(data) : null;
}
function profileRouter(express,cloud) {
  const router=express.Router();
  router.use(cloud.requireUser,(req,res,next)=>{res.set('Cache-Control','no-store');next();});
  router.get('/',cloud.requirePremium,async(req,res)=>{
    try{res.json({profile:await getProfile(cloud.admin,req.user.id)});}
    catch{res.status(503).json({error:'Could not load planning preferences. Try again.'});}
  });
  router.put('/',cloud.requirePremium,async(req,res)=>{
    const profile=sanitizeProfile(req.body);
    if(!profile)return res.status(400).json({error:'Enter planning preferences of up to 1,500 characters per answer.'});
    try{
      const {error}=await cloud.admin.from('planwise_planning_profiles').upsert({...profile,user_id:req.user.id,updated_at:new Date().toISOString()},{onConflict:'user_id'});
      if(error)throw error;
      res.json({profile});
    }catch{res.status(503).json({error:'Could not save planning preferences. Try again.'});}
  });
  router.delete('/',async(req,res)=>{
    try{
      const {error}=await cloud.admin.from('planwise_planning_profiles').delete().eq('user_id',req.user.id);
      if(error)throw error;
      res.json({profile:null});
    }catch{res.status(503).json({error:'Could not delete planning preferences. Try again.'});}
  });
  return router;
}
function cleanSuggestions(result) {
  if(!result || typeof result.summary!=='string' || !Array.isArray(result.suggestions))return null;
  const suggestions=result.suggestions.slice(0,5).filter(s=>s&&typeof s.title==='string'&&s.title.trim()&&Number.isInteger(s.duration_min)&&s.duration_min>=15&&s.duration_min<=240)
    .map(s=>({title:s.title.trim().slice(0,150),duration_min:s.duration_min,priority:['low','medium','high'].includes(s.priority)?s.priority:'medium',
      preferred_time:typeof s.preferred_time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s.preferred_time)?s.preferred_time:'',
      reason:typeof s.reason==='string'?s.reason.slice(0,350):'',category:typeof s.category==='string'?s.category.slice(0,40):''}));
  return suggestions.length||result.suggestions.length===0?{summary:result.summary.slice(0,1000),suggestions}:null;
}
function safeCalendar(events) {
  return events.filter(e=>e&&typeof e.title==='string'&&typeof e.start==='string'&&typeof e.end==='string')
    .map(e=>({title:e.title.slice(0,200),start:e.start,end:e.end,kind:typeof e.kind==='string'?e.kind.slice(0,30):'event',priority:typeof e.priority==='string'?e.priority.slice(0,20):'medium'}));
}
function safeJournal(row) {
  const data=row?.data||{};
  const result={date:row.journal_date};
  for(const field of ['mood','completed','unfinished','reflection','tomorrowFocus']) {
    if(typeof data[field]==='string')result[field]=data[field].slice(0,field==='reflection'?3500:1500);
  }
  if(Number.isInteger(data.energy)&&data.energy>=1&&data.energy<=5)result.energy=data.energy;
  return result;
}
module.exports={sanitizeProfile,getProfile,profileRouter,cleanSuggestions,safeCalendar,safeJournal};
