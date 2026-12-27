import { isIOS } from '../../Services/mobilePlatform';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import api from '../../Services/openAIservice';
import { LegalLinks } from '../Legal/LegalPage';
import { journalDay, shiftDay, journalRange, calendarSummary, duration } from './journalData';
import './DailyJournal.css';

const MOODS = [
  {id:'great',label:'Great',emoji:'😄'}, {id:'good',label:'Good',emoji:'🙂'},
  {id:'okay',label:'Okay',emoji:'😐'}, {id:'down',label:'Down',emoji:'🙁'}, {id:'bad',label:'Bad',emoji:'😞'},
];
const METRICS = [
  {key:'readinessScore',name:'Readiness',symbol:'✧',color:'teal',detail:'Daily recovery score'},
  {key:'sleepScore',name:'Sleep',symbol:'☾',color:'violet',detail:'Sleep score'},
  {key:'activityScore',name:'Activity',symbol:'↗',color:'copper',detail:'Daily activity score'},
];
const errorText=(e,fallback)=>e?.response?.data?.error || fallback;
const draftFrom = existing => ({
  mood:existing?.mood||'', energy:existing?.energy??null, completed:existing?.completed||'',
  unfinished:existing?.unfinished||'', reflection:existing?.reflection||'', tomorrowFocus:existing?.tomorrowFocus||'',
});
function ScoreCard({metric,record,days,range}) {
  const value=record?.[metric.key]??null;
  const vals=range.map(d=>days.find(row=>row.day===d)?.[metric.key]??null);
  const available=vals.filter(v=>v!==null);
  return <article className={'dj-score '+metric.color}>
    <div className="dj-score-label"><span className="dj-symbol" aria-hidden="true">{metric.symbol}</span><div><h3>{metric.name}</h3><p>{metric.detail}</p></div></div>
    <div className="dj-score-main">
      <div className="dj-ring" role="img" aria-label={value===null?'No score':value+' out of 100'} style={{'--progress':(value??0)*3.6+'deg'}}>
        <div><strong>{value??'—'}</strong><span>{value===null?'No data':'/ 100'}</span></div>
      </div>
      <div className="dj-spark" aria-label={metric.name+' trend'}>
        <div className="dj-bars">{vals.map((v,i)=><div key={range[i]} className="dj-bar-slot" title={range[i]+': '+(v??'No data')}><i className={v===null?'missing':''} style={{height:v===null?'3px':Math.max(3,v)+'%'}}/></div>)}</div>
        <div className="dj-spark-foot"><span>{range.length} days</span><b>{available.length?'Avg '+Math.round(available.reduce((a,b)=>a+b,0)/available.length):'—'}</b></div>
      </div>
    </div>
  </article>;
}
function DailyJournal({entries=[],events=[],onSave}) {
  const today=journalDay();
  const [selected,setSelected]=useState(today);
  const [period,setPeriod]=useState(7);
  const [connection,setConnection]=useState({loading:true,connected:false,configured:false});
  const [days,setDays]=useState([]);
  const [syncAt,setSyncAt]=useState('');
  const [availability,setAvailability]=useState({});
  const [syncing,setSyncing]=useState(false);
  const [connectionBusy,setConnectionBusy]=useState(false);
  const [connectionError,setConnectionError]=useState('');
  const [showConsent,setShowConsent]=useState(false);
  const [input,setInput]=useState('');
  const [chat,setChat]=useState([]);
  const [thinking,setThinking]=useState(false);
  const [draft,setDraft]=useState(()=>draftFrom(entries.find(e=>e.date===today)));
  const [saving,setSaving]=useState(false);
  const [saveMessage,setSaveMessage]=useState('');
  const [aiError,setAiError]=useState('');
  const [showEditor,setShowEditor]=useState(false);
  const [unsaved,setUnsaved]=useState(false);
  const boot=useRef(false), syncId=useRef(0), inFlight=useRef(false), lastFetch=useRef(0), selectedRef=useRef(selected);
  selectedRef.current=selected;
  const existing=entries.find(e=>e.date===selected);
  const learnedDays=new Set(entries.map(e=>e.date).filter(Boolean)).size;
  const record=days.find(row=>row.day===selected);
  const range=journalRange(selected,period);
  const calendar=useMemo(()=>calendarSummary(events,selected),[events,selected]);

  const loadStatus=async()=>{
    try { const status=await api.ouraStatus(); setConnection({...status,loading:false}); }
    catch(e) { setConnection({loading:false,connected:false,configured:false}); setConnectionError(errorText(e,'Could not check Oura connection.')); }
  };
  useEffect(()=>{
    if(boot.current) return;
    boot.current=true;
    const params=new URLSearchParams(window.location.hash.slice(1));
    if(params.has('oura_callback')){
      window.history.replaceState(null,'',window.location.pathname+window.location.search);
      if(params.has('oura_error')){setConnectionError('Oura authorization was cancelled.');loadStatus();return;}
      setConnectionBusy(true);
      api.ouraComplete(params.get('oura_code'),params.get('oura_state'))
        .then(()=>setConnection({configured:true,connected:true,loading:false}))
        .catch(e=>{setConnectionError(errorText(e,'Could not complete authorization. Connect again.'));loadStatus();})
        .finally(()=>setConnectionBusy(false));
    }else loadStatus();
  },[]);

  const invalidateSync=()=>{++syncId.current;inFlight.current=false;};
  const sync=async(force=false)=>{
    if(!connection.connected || !connection.configured || connectionBusy || inFlight.current || (!force && Date.now()-lastFetch.current<15*60000)) return;
    const id=++syncId.current, day=selectedRef.current;
    inFlight.current=true;setSyncing(true);setConnectionError('');
    try {
      const data=await api.ouraDaily(shiftDay(day,-29),day);
      if(id!==syncId.current) return;
      setDays(data.days||[]);setAvailability(data.availability||{});setSyncAt(data.syncedAt);lastFetch.current=Date.now();
    }catch(e){
      if(id!==syncId.current) return;
      setConnectionError(errorText(e,'Could not sync Oura. Please retry.'));
      if([401,404].includes(e?.response?.status)){setDays([]);setAvailability({});setSyncAt('');setConnection(prev=>({...prev,connected:false}));}
    }finally{if(id===syncId.current){inFlight.current=false;setSyncing(false);}}
  };
  useEffect(()=>{
    if(!connection.connected || !connection.configured || connectionBusy) return;
    sync(true);
    const auto=()=>{if(document.visibilityState==='visible')sync();};
    const timer=window.setInterval(auto,15*60000);
    window.addEventListener('focus',auto);
    return()=>{window.clearInterval(timer);window.removeEventListener('focus',auto);invalidateSync();};
    // The selected date and connection determine the requested data window.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[connection.connected,connection.configured,connectionBusy,selected]);

  const changeDay=day=>{
    if(!day||day===selected||day>today||saving||thinking) return;
    if((input.trim()||unsaved||JSON.stringify(draft)!==JSON.stringify(draftFrom(existing)))&&!window.confirm('Switch dates and discard unsaved changes?'))return;
    ++syncId.current;inFlight.current=false;setSyncing(false);setDays([]);setAvailability({});setSyncAt('');setSelected(day);
    setDraft(draftFrom(entries.find(e=>e.date===day)));setInput('');setChat([]);setUnsaved(false);setSaveMessage('');setAiError('');
  };
  const connect=async()=>{
    setConnectionBusy(true);setConnectionError('');
    try {const result=await api.ouraConnect();window.location.assign(result.url);}
    catch(e){setConnectionError(errorText(e,'Could not open Oura authorization.'));setConnectionBusy(false);}
  };
  const disconnect=async()=>{
    if(!window.confirm('Disconnect Oura and clear its data from this journal? Your personal reflections will be kept.'))return;
    ++syncId.current;inFlight.current=false;setSyncing(false);setDays([]);setAvailability({});setSyncAt('');setConnectionBusy(true);setConnectionError('');
    try{const result=await api.ouraDisconnect();setConnection(prev=>({...prev,connected:false}));if(!result.revoked)setConnectionError('Disconnected from PlanWise. You can also remove access in your Oura account settings.');}
    catch(e){setConnectionError(errorText(e,'Disconnect failed. Please retry.'));}
    finally{setConnectionBusy(false);}
  };
  const update=(key,value)=>{setDraft(d=>({...d,[key]:value}));setUnsaved(true);setSaveMessage('');};
  const append=(previous,text)=>[previous,text].filter(Boolean).join('\n\n');
  const persist=async next=>{
    setSaving(true);setSaveMessage('');setDraft(next);
    try{
      await onSave({...next,date:selected,energy:next.energy==null?null:Number(next.energy),updatedAt:new Date().toISOString()});
      setUnsaved(false);setSaveMessage('Saved to your journal.');
    }catch{setUnsaved(true);setSaveMessage('Could not save your entry. Retry below.');}
    finally{setSaving(false);}
  };
  const send=async()=>{
    const text=input.trim();if(!text||thinking||saving)return;
    const thread=[...chat,{role:'user',text}];
    setChat(thread);setInput('');setThinking(true);setAiError('');
    let next={...draft,reflection:append(draft.reflection,text)},reply;
    try{
      // Only the independent user conversation is sent. Never include metrics.
      const result=await api.journalReflect(thread.slice(-11));
      const patch=result.draft||{};
      for(const key of ['mood','energy'])if(patch[key]!==undefined)next[key]=patch[key];
      for(const key of ['completed','unfinished','tomorrowFocus'])if(patch[key]&&!String(draft[key]||'').includes(patch[key]))next[key]=append(draft[key],patch[key]);
      // Preserve the user's actual words and capture any extracted fields; no
      // AI paraphrase can overwrite the diary or a previous manual entry.
      reply=result.reply;
    }catch(e){
      reply='I’ve kept your note. You can continue writing or try the conversation again later.';
      setAiError(errorText(e,'AI is unavailable. Your note will still be saved.'));
    }
    setChat([...thread,{role:'assistant',text:reply}]);
    await persist(next);
    setThinking(false);
  };
  const save=async()=>{
    if(saving||thinking)return;
    const text=input.trim();
    setInput('');
    await persist({...draft,reflection:append(draft.reflection,text)});
  };
  const dateText=new Date(selected+'T12:00:00').toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});
  return <main className="dj-page"><div className="dj-shell">
    <header className="dj-header"><div><h1>Daily Journal</h1><p>{dateText}</p></div>
      <div className="dj-date-nav"><button type="button" aria-label="Previous day" onClick={()=>changeDay(shiftDay(selected,-1))}>‹</button><input aria-label="Journal date" type="date" value={selected} max={today} onChange={e=>changeDay(e.target.value)}/><button type="button" aria-label="Next day" disabled={selected===today} onClick={()=>changeDay(shiftDay(selected,1))}>›</button><button type="button" className="dj-today" onClick={()=>changeDay(today)}>Today</button></div>
    </header>

    <section className="dj-connection" aria-label="Oura connection">
      
      <div className="dj-connection-copy"><h2>Oura data <span className={'dj-status '+(connection.connected?'connected':'')}>{connection.loading?'Checking…':connection.connected?'Connected':'Not connected'}</span></h2>
        <p>{connection.connected?(syncAt?'Last synced '+new Date(syncAt).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'Sync your daily scores, stress and workouts.'): 'Bring your sleep, readiness, activity, stress and workouts into PlanWise.'}</p></div>
      <div className="dj-connection-actions">{connection.connected?<><button disabled={!connection.configured||syncing||connectionBusy} onClick={()=>sync(true)} type="button" className="dj-light-btn">{syncing?'Syncing…':'↻ Sync now'}</button><button disabled={connectionBusy} onClick={disconnect} type="button" className="dj-link">Disconnect</button></>:<button disabled={connection.loading||connectionBusy} onClick={()=>isIOS()?setConnectionError('Connect Oura in your existing PlanWise web account, then return to this app. The same account connection will synchronize here.'):setShowConsent(s=>!s)} type="button" className="dj-light-btn">{connectionBusy?'Connecting…':'Connect Oura'}</button>}</div>
    </section>
    {connectionError&&<div className="dj-notice" role="status">{connectionError}</div>}
    {showConsent&&!connection.connected&&<section className="dj-consent dj-card"><h3>Connect your Oura account</h3><p>PlanWise requests read-only daily summaries, stress and workouts. You can decline additional categories. Measurements are retrieved only when needed and are not saved in your journal or sent to AI. You can disconnect at any time. Read our <a href="/privacy#oura" target="_blank" rel="noopener noreferrer" style={{textDecoration:"underline"}}>Privacy Policy</a> and <a href="/terms#oura" target="_blank" rel="noopener noreferrer" style={{textDecoration:"underline"}}>Terms of Service</a> before authorizing.</p>
      {!connection.configured&&<p className="dj-notice">Oura integration is not configured on this server yet.</p>}
      <div className="dj-actions"><button className="dj-secondary" onClick={()=>setShowConsent(false)}>Cancel</button><button className="dj-primary" disabled={!connection.configured||connectionBusy} onClick={connect}>Continue to Oura</button></div></section>}
    <div className="dj-section-head"><div><h2>Health overview</h2><p>Daily measurements from Oura</p></div><div className="dj-segments" aria-label="Trend interval">{[7,30].map(p=><button key={p} type="button" aria-pressed={period===p} className={period===p?'selected':''} onClick={()=>setPeriod(p)}>{p}D</button>)}</div></div>
    <section className="dj-scores">{METRICS.map(metric=><ScoreCard key={metric.key} metric={metric} record={record} days={days} range={range}/>)}</section>
    {connection.connected&&!record&&!syncing&&<p className="dj-muted">No Oura measurements for this date yet. Open your Oura app to sync your ring, or select another day.</p>}
    <section className="dj-measurements">
      <article className="dj-card dj-measure"><div><span className="dj-mini violet">☾</span><span>Sleep duration</span></div><strong>{duration(record?.sleepSeconds)}</strong><small>Main overnight sleep</small></article>
      <article className="dj-card dj-measure"><div><span className="dj-mini copper">↗</span><span>Steps</span></div><strong>{record?.steps==null?'—':record.steps.toLocaleString()}</strong><small>Daily activity</small></article>
      <article className="dj-card dj-measure"><div><span className="dj-mini teal">♡</span><span>Lowest sleeping HR</span></div><strong>{record?.restingHeartRate??'—'} {record?.restingHeartRate!=null&&<em>bpm</em>}</strong><small>Overnight measurement</small></article>
      <article className="dj-card dj-measure"><div><span className="dj-mini teal">∿</span><span>Average HRV</span></div><strong>{record?.hrv??'—'} {record?.hrv!=null&&<em>ms</em>}</strong><small>Overnight measurement</small></article>
    </section>

    {connection.connected&&<section className="dj-extended-health">
      <article className="dj-card"><h2>Daytime stress</h2><div className="dj-detail-pair"><div><small>High stress</small><strong>{duration(record?.stressSeconds)}</strong></div><div><small>High recovery</small><strong>{duration(record?.recoverySeconds)}</strong></div></div>
        <p>{record?.stressSummary?'Oura day summary: '+record.stressSummary:availability.stress==='not_authorized'?'Reconnect Oura to grant Stress permission.':availability.stress==='unavailable'?'Stress could not be synced.':'No stress summary for this date yet.'}</p></article>
      <article className="dj-card"><h2>Workouts</h2>{record?.workouts?.length?<ul className="dj-workout-list">{record.workouts.map((w,index)=><li key={index}><b>{w.activity.replace(/_/g,' ')}</b><span>{duration(w.durationSeconds)}{w.intensity?' · '+w.intensity:''}</span></li>)}</ul>:<p>{availability.workout==='not_authorized'?'Reconnect Oura to grant Workout permission.':availability.workout==='unavailable'?'Workouts could not be synced.':'No workouts returned for this date.'}</p>}</article>
    </section>}
    <section className="dj-bottom">
      <div className="dj-main-column">
        <section className="dj-card dj-reflect"><header className="dj-card-head"><div><h2><span className="dj-ai-symbol">✦</span> Daily check-in</h2><p>Just chat. Your journal is saved as you go.</p></div>{existing&&<span className="dj-tag">Entry saved</span>}</header>
          <div className="dj-chat"><div className="dj-bubble assistant">{existing?'Welcome back. Anything else you want to remember about this day?':'How was your day? Tell me what happened, how you felt, or what is on your mind.'}</div>
            {chat.map((message,index)=><div key={index} className={'dj-bubble '+message.role}>{message.text}</div>)}
            {thinking&&<div className="dj-bubble assistant" role="status">Listening…</div>}
          </div>
          <form onSubmit={e=>{e.preventDefault();send();}} className="dj-compose"><textarea aria-label="Your daily reflection" placeholder="Today I…" value={input} maxLength={2500} disabled={thinking||saving} onChange={e=>setInput(e.target.value)} rows={3} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();send();}}}/><div className="dj-compose-footer"><button type="button" className="dj-link" onClick={save} disabled={!input.trim()||thinking||saving}>Save without AI</button><button type="submit" className="dj-primary" disabled={thinking||saving||!input.trim()}>Send ↑</button></div></form>
          {aiError&&<div className="dj-notice" role="alert">{aiError}</div>}
          <p className="dj-privacy">Sending shares your message with the AI provider and saves your words and extracted details to this journal. Oura measurements are not included.</p>
          {saveMessage&&<p className="dj-save-msg" role="status">{saveMessage}</p>}
          {unsaved&&<button type="button" className="dj-secondary" onClick={save} disabled={saving||thinking}>Save pending changes</button>}
        </section>
        <section className="dj-card dj-editor"><header className="dj-card-head"><div><h2>Journal entry</h2><p>{draft.reflection?'Automatically updated from your conversation.':'Your conversation will appear here.'}</p></div><button type="button" className="dj-secondary" onClick={()=>setShowEditor(v=>!v)}>{showEditor?'Done':'Edit'}</button></header>
          {!showEditor&&<><p className="dj-entry-text">{draft.reflection||'No entry yet.'}</p>{draft.mood&&<span className="dj-tag">{MOODS.find(m=>m.id===draft.mood)?.label||draft.mood}</span>}{draft.completed&&<p><b>Completed: </b>{draft.completed}</p>}{draft.unfinished&&<p><b>Unfinished: </b>{draft.unfinished}</p>}{draft.tomorrowFocus&&<p><b>Next focus: </b>{draft.tomorrowFocus}</p>}</>}
          {showEditor&&<><div className="dj-mood-row">{MOODS.map(m=><button type="button" key={m.id} className={draft.mood===m.id?'selected':''} aria-pressed={draft.mood===m.id} onClick={()=>update('mood',m.id)}><span>{m.emoji}</span>{m.label}</button>)}</div><label className="dj-energy">Energy <input type="range" min="1" max="5" value={draft.energy??3} onChange={e=>update('energy',Number(e.target.value))}/><b>{draft.energy==null?'Not recorded':draft.energy+'/5'}</b></label>
            {[['completed','Completed'],['unfinished','Unfinished'],['reflection','Reflection'],['tomorrowFocus','Tomorrow’s focus']].map(([key,label])=><label key={key}>{label}<textarea rows={key==='reflection'?4:2} value={draft[key]} onChange={e=>update(key,e.target.value)}/></label>)}<button className="dj-primary" disabled={saving||thinking} onClick={()=>save()}>Save edits</button></>}
        </section>
      </div>
      <aside className="dj-side-column">
        <section className="dj-card dj-calendar"><h2>Calendar snapshot</h2><p>Automatically pulled from your PlanWise calendar.</p><div className="dj-calendar-stats"><div><strong>{calendar.items.length}</strong><span>Scheduled items</span></div><div><strong>{duration(calendar.minutes*60)}</strong><span>Booked time</span></div></div>
          {calendar.items.length? <ul>{calendar.items.slice(0,6).map(e=><li key={e.id}><span>{new Date(e.start).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}</span><b>{e.title}</b></li>)}</ul>:<p>No scheduled items on this day.</p>}
          {calendar.items.length>6&&<small>+{calendar.items.length-6} more in your calendar</small>}
        </section>
        <section className="dj-card dj-learning"><h2>Your routine</h2><div className="dj-learning-number"><strong>{learnedDays}</strong><span> journal days</span></div><p>Today Plan uses your goals and any past check-ins. No waiting period.</p></section>
        <section className="dj-card dj-history"><h2>Recent journal</h2>{entries.length?<ul>{entries.slice(0,7).map(entry=><li key={entry.date}><button type="button" className={selected===entry.date?'selected':''} onClick={()=>changeDay(entry.date)}><span>{MOODS.find(m=>m.id===entry.mood)?.emoji||'—'}</span><div><b>{new Date(entry.date+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric'})}</b><small>{entry.reflection||entry.tomorrowFocus||'Check-in'}</small></div><span>›</span></button></li>)}</ul>:<p>No entries yet. Your check-ins will appear here.</p>}</section>
      </aside>
    </section>
    <footer className="dj-foot">Oura measurements are informational, not a medical assessment. Health data is never used to change your calendar automatically.<LegalLinks newTab/></footer>
  </div></main>;
}
export default DailyJournal;
