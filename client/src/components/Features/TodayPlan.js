import React, {useEffect,useRef,useState} from 'react';
import api from '../../Services/openAIservice';
import {journalDay,shiftDay,duration} from './journalData';
import {summarizeOura} from './ouraContext';
import './TodayPlan.css';
import { HabitPanel } from './Habits';
import { habitSuggestions } from './habitMath';

const prompts=[
  {key:'goals',title:'What are you working toward right now?',example:'For example: prepare for a statistics exam, build a consistent exercise routine, finish a project.'},
  {key:'deadlines',title:'Any upcoming deadlines or dates I should know about?',example:'For example: an exam next Friday, a project due on the 15th.'},
  {key:'routine',title:'What does a good day look like for you?',example:'For example: study in the morning, prefer evenings for movement, keep weekends free.'},
];
const emptyProfile={goals:'',deadlines:'',routine:''};
const errorText=(e,fallback)=>e?.response?.data?.error||fallback;
const timeLabel=date=>new Date(date).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
function conflictsWith(event,items){
  const start=+new Date(event.start),end=+new Date(event.end);
  return !Number.isFinite(start)||!Number.isFinite(end)||end<=start||start<Date.now()||items.some(e=>start<+new Date(e.end)&&end>+new Date(e.start));
}
function OuraContext({today}){
  const [data,setData]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState('');
  const alive=useRef(true),requestId=useRef(0);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  async function load(){
    const id=++requestId.current;setLoading(true);setError('');setData(null);
    try{
      const status=await api.ouraStatus();
      if(!status.connected){if(alive.current&&requestId.current===id)setError('Connect Oura in Daily Journal first.');return;}
      const response=await api.ouraDaily(shiftDay(today,-7),today);
      if(alive.current&&requestId.current===id)setData(response);
    }catch(e){if(alive.current&&requestId.current===id)setError(errorText(e,'Could not load Oura history.'));}
    finally{if(alive.current&&requestId.current===id)setLoading(false);}
  }
  const context=data?summarizeOura(data.days||[],today):null;
  const current=context?.current;
  return <section className="tp-card tp-context">
    <div className="tp-card-heading"><div><h3>Activity & recovery history</h3></div><button type="button" className="tp-quiet" onClick={data?()=>{++requestId.current;setData(null);setError('');}:load} disabled={loading}>{loading?'Syncing…':data?'Hide':'Show history'}</button></div>
    <p className="tp-muted">Review your recent data alongside the plan. These measurements stay separate from AI and are not used to change your calendar automatically.</p>
    {error&&<p role="alert" className="tp-notice">{error}</p>}
    {context&&<><div className="tp-context-grid">
      <div><small>Readiness today</small><strong>{current?.readinessScore??'—'}</strong><span>Previous 7 days: {context.readinessAverage??'—'} ({context.readinessDays} days)</span></div>
      <div><small>Sleep today</small><strong>{current?.sleepScore??'—'}</strong><span>Previous 7 days: {context.sleepAverage??'—'} ({context.sleepDays} days)</span></div>
      <div><small>High stress today</small><strong>{duration(current?.stressSeconds)}</strong><span>Recovery: {duration(current?.recoverySeconds)} · Previous 7-day high stress average: {duration(context.stressAverage)}</span></div>
      <div><small>Workouts · last 7 days</small><strong>{data.availability?.workout==='available'?context.workouts:'—'}</strong><span>{data.availability?.workout==='available'?duration(context.workoutSeconds):'Permission or data unavailable'}</span></div>
      </div>
      {context.readinessDays>=3&&typeof current?.readinessScore==='number'&&current.readinessScore<context.readinessAverage&&<p className="tp-notice">Today's recorded readiness is below your recent average. When reviewing your plan, you can leave more open time or choose fewer optional tasks. This is a descriptive comparison, not a health assessment.</p>}
      {(data.availability?.stress==='not_authorized'||data.availability?.workout==='not_authorized')&&<p className="tp-muted">For Stress and Workout data, disconnect and reconnect Oura in Daily Journal to review the additional permissions.</p>}
      <button type="button" className="tp-link" onClick={load} disabled={loading}>Refresh Oura</button>
    </>}
  </section>;
}
function TodayPlan({events=[],journalEntries=[],onAddEvents,membership,habitStore,onOpenHabits}){
  const today=journalDay(),premiumLocked=membership==='basic';
  const [profile,setProfile]=useState(null),[profileLoading,setProfileLoading]=useState(!premiumLocked),[profileError,setProfileError]=useState('');
  const [loadFailed,setLoadFailed]=useState(false),[loadAttempt,setLoadAttempt]=useState(0);
  const [editing,setEditing]=useState(false),[answers,setAnswers]=useState(emptyProfile),[step,setStep]=useState(0),[answer,setAnswer]=useState(''),[profileSaving,setProfileSaving]=useState(false);
  const [plan,setPlan]=useState(null),[chosen,setChosen]=useState([]),[loading,setLoading]=useState(false),[adding,setAdding]=useState(false),[message,setMessage]=useState('');
  const alive=useRef(true);
  useEffect(()=>{
    alive.current=true;
    if(!premiumLocked){
      setProfileLoading(true);setLoadFailed(false);
      api.getPlanningProfile().then(({profile:p})=>{if(alive.current){setProfile(p);setAnswers(p||emptyProfile);setAnswer(p?.goals||'');setProfileError('');}})
        .catch(e=>{if(alive.current){setLoadFailed(true);setProfileError(errorText(e,'Could not load your preferences.'));}})
        .finally(()=>{if(alive.current)setProfileLoading(false);});
    }
    return()=>{alive.current=false;};
  },[premiumLocked,loadAttempt]);
  const generate=async()=>{
    if(loading||premiumLocked)return;
    setLoading(true);setMessage('');setPlan(null);setChosen([]);
    try{
      // There are no Oura values in this request. The server reads only the
      // authenticated user's profile and independent stored journal.
      const result=await api.getDailySuggestions({events,today});
      if(!alive.current)return;
      const aiEvents=result.scheduled_events||[];
      const habitEvents=habitStore && !habitStore.loading ? habitSuggestions(habitStore.habits,habitStore.checkins,[...events,...aiEvents],new Date(),today) : [];
      const scheduled=[...aiEvents,...habitEvents].sort((a,b)=>+new Date(a.start)-+new Date(b.start));
      setPlan({...result,scheduled_events:scheduled});setChosen(scheduled.map((_,i)=>i));
      if(result.unscheduled?.length)setMessage(result.unscheduled.length+' suggestion(s) did not fit into your open time today.');
    }catch(e){if(alive.current)setMessage(errorText(e,'Could not generate your plan. Try again.'));}
    finally{if(alive.current)setLoading(false);}
  };
  const finish=async next=>{
    setProfileSaving(true);setProfileError('');
    try{
      const result=await api.savePlanningProfile(next);
      if(!alive.current)return;
      setProfile(result.profile);setEditing(false);setAnswers(result.profile);setPlan(null);setChosen([]);
      await generate();
    }catch(e){if(alive.current)setProfileError(errorText(e,'Could not save preferences. Try again.'));}
    finally{if(alive.current)setProfileSaving(false);}
  };
  function advance(skip=false){
    if(profileSaving)return;
    const next={...answers,[prompts[step].key]:skip?'':answer.trim()};
    setAnswers(next);
    if(step===prompts.length-1){finish(next);return;}
    setStep(step+1);setAnswer(next[prompts[step+1].key]||'');
  }
  function startEdit(){setAnswers(profile||emptyProfile);setStep(0);setAnswer(profile?.goals||'');setEditing(true);setProfileError('');}
  async function clearProfile(){
    if(!window.confirm('Delete your saved planning preferences? Your calendar and journal will not change.'))return;
    setProfileSaving(true);setProfileError('');
    try{await api.deletePlanningProfile();if(alive.current){setProfile(null);setEditing(false);setAnswers(emptyProfile);setStep(0);setAnswer('');setPlan(null);setChosen([]);}}
    catch(e){if(alive.current)setProfileError(errorText(e,'Could not delete preferences.'));}
    finally{if(alive.current)setProfileSaving(false);}
  }
  async function addSelected(){
    if(adding||!plan||!chosen.length)return;
    const selected=chosen.map(i=>plan.scheduled_events[i]).filter(Boolean);
    const blocked=selected.filter(e=>conflictsWith(e,events));
    if(blocked.length){setMessage('Your calendar or current time changed. Generate a fresh plan before adding these tasks.');return;}
    setAdding(true);setMessage('');
    try{await onAddEvents(selected);setPlan(prev=>({...prev,scheduled_events:[]}));setChosen([]);setMessage('Selected tasks added to your calendar.');}
    catch{setMessage('Could not save tasks. Try again.');}
    finally{setAdding(false);}
  }
  const onboarding=!profile||editing;
  return <main className="tp-page"><div className="tp-shell">
    <header className="tp-header"><div><p className="tp-overline">{new Date(today+'T12:00:00').toLocaleDateString([],{weekday:'long',month:'long',day:'numeric'})}</p><h1>Today Plan</h1></div></header>
    {premiumLocked?<section className="tp-card"><h2>Personalized planning is Premium</h2><p>Your journal and calendar remain available on the Basic plan.</p></section>:profileLoading?<section className="tp-card" role="status">Loading your preferences…</section>:loadFailed?<section className="tp-card"><p role="alert" className="tp-notice">{profileError}</p><button className="tp-primary" type="button" onClick={()=>setLoadAttempt(n=>n+1)}>Retry loading preferences</button></section>:<>
      {profileError&&<p className="tp-notice" role="alert">{profileError}</p>}
      {onboarding?<div className="tp-layout tp-onboarding-layout"><section className="tp-card tp-onboarding">
        <div className="tp-card-heading"><div><h2>{editing?'Update your goals':'Let’s get to know you'}</h2></div>{editing&&<button className="tp-quiet" type="button" disabled={profileSaving} onClick={()=>setEditing(false)}>Cancel</button>}</div>
        <div className="tp-progress" aria-label={'Question '+(step+1)+' of 3'}>{prompts.map((q,i)=><span key={q.key} className={i<=step?'active':''}/>)}</div>
        <div className="tp-dialog"><div className="tp-assistant">Tell me a little about your life and I’ll use it for future plans. You can skip any question.</div>{prompts.slice(0,step).map(q=><React.Fragment key={q.key}><div className="tp-assistant">{q.title}</div><div className="tp-user">{answers[q.key]||'Skipped'}</div></React.Fragment>)}<div className="tp-assistant"><b>{prompts[step].title}</b><small>{prompts[step].example}</small></div></div>
        {step===0&&<div className="tp-goal-options" aria-label="Suggested goals">{['Prepare for an exam','Build a hobby','Move more','Finish a project','Learn a skill','Create a calmer routine'].map(goal=><button type="button" key={goal} disabled={profileSaving} aria-pressed={answer.split('; ').includes(goal)} onClick={()=>setAnswer(old=>old.split('; ').includes(goal)?old.split('; ').filter(v=>v!==goal).join('; '):[old.trim(),goal].filter(Boolean).join('; '))}>{goal}</button>)}</div>}
        <form onSubmit={e=>{e.preventDefault();advance();}}><textarea aria-label={prompts[step].title} maxLength={1500} rows={3} value={answer} disabled={profileSaving} onChange={e=>setAnswer(e.target.value)} placeholder="Tell me in your own words…" />
        <div className="tp-actions"><button className="tp-quiet" type="button" disabled={profileSaving} onClick={()=>advance(true)}>Skip</button>{step>0&&<button className="tp-quiet" type="button" disabled={profileSaving} onClick={()=>{const next={...answers,[prompts[step].key]:answer};setAnswers(next);setStep(step-1);setAnswer(next[prompts[step-1].key]);}}>Back</button>}<button className="tp-primary" type="submit" disabled={profileSaving||!answer.trim()}>{profileSaving?'Saving…':step===2?'Start my plan':'Send ↑'}</button></div></form>
        <p className="tp-muted">Your answers are saved to your account and used by the AI planning assistant. Don't enter Oura measurements or details you do not want shared with the AI provider. You can edit or delete preferences anytime.</p>
      </section>{habitStore&&<HabitPanel store={habitStore} today={today} onOpen={onOpenHabits} onAddEvents={onAddEvents} events={events}/>}</div>:<div className="tp-layout">
        <div className="tp-main">
          <section className="tp-card"><div className="tp-card-heading"><div><h2>{plan?'Your suggested plan':'Plan the rest of today'}</h2><p className="tp-muted">Based on your saved goals, journal and open calendar time.</p></div><button type="button" className="tp-primary" disabled={loading||adding||profileSaving} onClick={generate}>{loading?'Preparing…':plan?'Regenerate':'Generate plan'}</button></div>
            {loading&&<p role="status" className="tp-muted">Finding time for your goals…</p>}
            {plan?.summary&&<p className="tp-summary">{plan.summary}</p>}
            {plan&&!(plan.scheduled_events||[]).length&&!(plan.unscheduled||[]).length&&!message&&<p className="tp-muted">No additional tasks are proposed for today.</p>}
            {plan?.scheduled_events?.length>0&&<><div className="tp-task-list">{plan.scheduled_events.map((event,i)=><label key={i} className="tp-task"><input type="checkbox" checked={chosen.includes(i)} disabled={adding} onChange={()=>setChosen(old=>old.includes(i)?old.filter(index=>index!==i):[...old,i])}/><div><small>{timeLabel(event.start)} – {timeLabel(event.end)} · {event.categoryName||'Task'}</small><h3>{event.title}</h3><p>{event.notes}</p></div></label>)}</div><div className="tp-actions"><span className="tp-muted">{chosen.length} selected</span><button type="button" className="tp-primary" disabled={!chosen.length||adding} onClick={addSelected}>{adding?'Saving…':'Add selected to Calendar'}</button></div></>}
            {plan?.unscheduled?.length>0&&<div className="tp-unscheduled"><h3>Couldn’t fit today</h3>{plan.unscheduled.map((item,i)=><p key={i}>{item.title} — {item.reason}</p>)}</div>}
            {message&&<p role="status" className="tp-notice">{message}</p>}
          </section>
          <OuraContext today={today}/>
        </div>
        <aside className="tp-main">{habitStore&&<HabitPanel store={habitStore} today={today} onOpen={onOpenHabits} onAddEvents={onAddEvents} events={events}/>}<section className="tp-card tp-profile"><div className="tp-card-heading"><h2>Your goals</h2><button type="button" className="tp-quiet" disabled={loading||adding||profileSaving} onClick={startEdit}>Edit</button></div>
          {prompts.map(q=><div key={q.key} className="tp-profile-field"><small>{q.key==='goals'?'Priorities':q.key==='deadlines'?'Upcoming dates':'Routine & preferences'}</small><p>{profile[q.key]||'Not set'}</p></div>)}
          <button className="tp-link" type="button" disabled={loading||adding||profileSaving} onClick={clearProfile}>Delete saved preferences</button>
        </section></aside>
      </div>}
    </>}
  </div></main>;
}
export default TodayPlan;
