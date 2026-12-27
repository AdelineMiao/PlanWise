import React, {useEffect, useRef, useState} from 'react';
import { createPortal } from 'react-dom';
import { HABIT_PRESETS, habitStats, monthCells, habitSuggestions } from './habitMath';
import { journalDay } from './journalData';
import './Habits.css';

const dayLabel = day => new Date(day + 'T12:00:00').toLocaleDateString([], {month:'long',day:'numeric',year:'numeric'});

function HabitChoices({store}) {
  const [custom, setCustom] = useState(false), [name, setName] = useState(''), [minutes, setMinutes] = useState(20);
  const active = store.habits.filter(h => !h.archived);
  const exists = text => active.some(h => h.name.toLowerCase() === text.trim().toLowerCase());
  async function addCustom(e) {
    e.preventDefault();
    if (!name.trim() || exists(name)) return;
    if (await store.add({name, minutes:Number(minutes)})) {setName(''); setCustom(false);}
  }
  return <div className="habit-choices">
    <h3>Build a daily habit</h3>
    <div className="habit-presets">{HABIT_PRESETS.map(p => <button type="button" key={p.name} disabled={store.busy || store.loading || exists(p.name)} onClick={() => store.add(p)}>
      <span>{p.name}</span><small>{exists(p.name) ? 'Added' : p.minutes + ' min'}</small><span aria-hidden="true">{exists(p.name) ? '✓' : '+'}</span>
    </button>)}</div>
    <button className="habit-text-btn" type="button" onClick={() => setCustom(v => !v)} aria-expanded={custom}>{custom ? 'Cancel custom habit' : '+ Custom habit'}</button>
    {custom && <form className="habit-custom" onSubmit={addCustom}>
      <label>Habit name<input value={name} maxLength={60} required onChange={e => setName(e.target.value)} placeholder="e.g. Photography"/></label>
      <label>Minutes per day<input type="number" min="5" max="120" step="5" value={minutes} required onChange={e => setMinutes(e.target.value)}/></label>
      <button className="habit-primary" disabled={store.busy || exists(name) || !name.trim()} type="submit">Add habit</button>
    </form>}
    {store.habits.some(h => h.archived) && <details className="habit-archive"><summary>Archived habits</summary>{store.habits.filter(h => h.archived).map(h => <div key={h.id}><span>{h.name}</span><button type="button" className="habit-text-btn" disabled={store.busy || exists(h.name)} onClick={() => store.archive(h.id, false)}>Restore</button></div>)}</details>}
  </div>;
}
function HabitStatus({store}) {
  return <>{store.loading && <p className="habit-muted" role="status">Loading habits…</p>}{store.error && <div className="habit-error" role="alert">{store.error} <button type="button" disabled={store.busy} onClick={store.reload}>Retry</button></div>}</>;
}
export function HabitPanel({store, today, onOpen, onAddEvents, events = []}) {
  const active = store.habits.filter(h => !h.archived);
  const [message,setMessage] = useState(''), [scheduling,setScheduling] = useState(null);
  async function schedule(habit) {
    const suggestion = habitSuggestions([habit], store.checkins, events, new Date(), today)[0];
    if (!suggestion) {setMessage('Already planned, completed, or no open time before 9 PM.');return;}
    setScheduling(habit.id);setMessage('');
    try {await onAddEvents([suggestion]);setMessage(habit.name+' added to your calendar.');}
    catch {setMessage('Could not add the habit to your calendar.');}
    finally {setScheduling(null);}
  }
  return <section className="habit-panel tp-card">
    <div className="habit-heading"><h2>Habits</h2><button type="button" className="habit-text-btn" onClick={() => onOpen(null)}>Streak calendar ↗</button></div>
    <HabitStatus store={store}/>
    {active.length > 0 && <div className="habit-list">{active.map(h => {
      const stats = habitStats(store.checkins,h.id,today);
      const done = stats.completedDays.has(today);
      return <div className="habit-row" key={h.id}>
        <button type="button" className={'habit-check'+(done?' checked':'')} disabled={store.busy} aria-label={(done?'Undo today: ':'Mark today complete: ')+h.name} aria-pressed={done} onClick={() => store.toggle(h.id,today)}>{done?'✓':''}</button>
        <button type="button" className="habit-row-label" onClick={() => onOpen(h.id)}><strong>{h.name}</strong><small>{h.minutes} min · {stats.current} day streak</small></button>
        {onAddEvents && !done && <button type="button" className="habit-text-btn habit-schedule" disabled={Boolean(scheduling)||store.busy} onClick={() => schedule(h)}>{scheduling===h.id?'Adding…':'Schedule'}</button>}
      </div>;
    })}</div>}
    {message && <p role="status" className="habit-muted">{message}</p>}
    {!store.loading && <HabitChoices store={store}/>}
  </section>;
}

export function HabitDialog({store, today, initialId, onClose, events = [], onAddEvents}) {
  const active = store.habits.filter(h => !h.archived);
  const [selectedId,setSelectedId] = useState(initialId), [month,setMonth] = useState(() => new Date(today+'T12:00:00'));
  const [manage,setManage] = useState(false), [scheduling,setScheduling] = useState(false), [scheduleMessage,setScheduleMessage] = useState('');
  const dialogRef = useRef(null), closeRef = useRef(null);
  const habit = active.find(h => h.id === selectedId) || active[0];
  const stats = habit ? habitStats(store.checkins,habit.id,today) : null;
  useEffect(() => {
    const before = document.activeElement;
    closeRef.current?.focus();
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const listener = e => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
      if (e.key === 'Tab') {
        const elements = [...(dialogRef.current?.querySelectorAll('button:not(:disabled),select:not(:disabled),input:not(:disabled),summary,[href]')||[])].filter(el => !el.closest('details:not([open])') || el.tagName === 'SUMMARY');
        if (!elements.length) return;
        const first=elements[0], last=elements[elements.length-1];
        if(e.shiftKey && document.activeElement===first){e.preventDefault();last.focus();}
        else if(!e.shiftKey && document.activeElement===last){e.preventDefault();first.focus();}
      }
    };
    document.addEventListener('keydown',listener);
    return () => {document.body.style.overflow=oldOverflow;document.removeEventListener('keydown',listener);before?.focus();};
  },[onClose]);
  const monthKey = journalDay(new Date(month.getFullYear(),month.getMonth(),1,12)).slice(0,7);
  const canNext = monthKey < today.slice(0,7);
  const slot = habit && onAddEvents ? habitSuggestions([habit],store.checkins,events,new Date(),today)[0] : null;
  async function scheduleToday() {
    const next = habitSuggestions([habit],store.checkins,events,new Date(),today)[0];
    if(!next){setScheduleMessage('No open time for this habit today.');return;}
    setScheduling(true);setScheduleMessage('');
    try{await onAddEvents([next]);setScheduleMessage('Added to your calendar.');}
    catch{setScheduleMessage('Could not schedule the habit. Try again.');}
    finally{setScheduling(false);}
  }
  return createPortal(<div className="habit-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
    <section ref={dialogRef} className="habit-dialog" role="dialog" aria-modal="true" aria-labelledby="habit-title">
      <button type="button" ref={closeRef} className="habit-close" aria-label="Close streak calendar" onClick={onClose}>×</button>
      <h2 id="habit-title">{stats ? <>Your <em>{stats.current}-day</em> streak</> : <>Make room for <em>what you love.</em></>}</h2>
      <p className="habit-dialog-sub">{habit ? 'Mark the days you actually practiced.' : 'Choose one small daily habit to get started.'}</p>
      <HabitStatus store={store}/>
      {habit && <>
        <label className="habit-select-label">Habit<select value={habit.id} onChange={e=>setSelectedId(e.target.value)}>{active.map(h=><option key={h.id} value={h.id}>{h.name}</option>)}</select></label>
        <div className="habit-month-head"><strong>{month.toLocaleDateString([],{month:'long',year:'numeric'})}</strong><div><button type="button" aria-label="Previous habit month" onClick={()=>setMonth(d=>new Date(d.getFullYear(),d.getMonth()-1,1,12))}>‹</button><button type="button" aria-label="Next habit month" disabled={!canNext} onClick={()=>setMonth(d=>new Date(d.getFullYear(),d.getMonth()+1,1,12))}>›</button></div></div>
        <div className="habit-month-grid">
          {['M','T','W','T','F','S','S'].map((d,i)=><span className="habit-weekday" key={i}>{d}</span>)}
          {monthCells(month).map((day,i)=>day ? <button key={day} type="button" className={'habit-date'+(day===today?' is-today':'')+(stats.completedDays.has(day)?' done':'')} disabled={store.busy||day>today||day<habit.startedOn} aria-pressed={stats.completedDays.has(day)} aria-label={dayLabel(day)+(stats.completedDays.has(day)?', completed':'')} onClick={()=>store.toggle(habit.id,day)}><span>{Number(day.slice(-2))}</span><span className="habit-day-mark" aria-hidden="true">{stats.completedDays.has(day)?'🔥':day===today?'•':''}</span></button>:<span key={'empty'+i}/>)}
        </div>
        <div className="habit-stats"><span><strong>{stats.best}</strong> best streak</span><span><strong>{stats.total}</strong> days completed</span></div>
        <div className="habit-banner"><strong>One day at a time.</strong><p>Scheduling is not a check-in. Your streak counts consecutive completed days; missed days are never counted automatically.</p></div>
        {slot&&<button className="habit-primary habit-dialog-schedule" type="button" disabled={scheduling||store.busy} onClick={scheduleToday}>{scheduling?'Adding…':'Schedule today at '+new Date(slot.start).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}</button>}
        {scheduleMessage&&<p className="habit-muted" role="status">{scheduleMessage}</p>}
        <div className="habit-manage-row"><button className="habit-text-btn" type="button" onClick={()=>setManage(v=>!v)} aria-expanded={manage}>{manage?'Hide habit options':'Manage habits'}</button>{manage&&<button type="button" className="habit-text-btn" disabled={store.busy} onClick={()=>store.archive(habit.id,true)}>Archive {habit.name}</button>}</div>
      </>}
      {(!habit || manage) && !store.loading && <HabitChoices store={store}/>}
    </section>
  </div>,document.body);
}
