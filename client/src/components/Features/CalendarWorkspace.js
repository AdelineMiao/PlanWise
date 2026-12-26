import React, { useEffect, useMemo, useRef, useState } from 'react';
import { HOUR_HEIGHT, DAY_MINUTES, dayKey, dayStart, addDays, startWeek, sameDay, monthStart, offsetMonth, monthDays,
  validEvent, eventKind, clockMinute, formatTime, localInput, navigateDate, viewBounds, intersects, periodStats,
  formatDuration, segmentsForDay, layoutDay, rangeLabel } from './calendarMath';
import './CalendarWorkspace.css';

const KINDS=[{id:'event',label:'Appointments'},{id:'task',label:'Tasks'},{id:'conflict',label:'Conflicts'}];
const DAYS=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
function Arrow({ direction, onClick, label }) { return <button type="button" className="pwc-icon-btn" aria-label={label} title={label} onClick={onClick}>{direction==='prev'?'‹':'›'}</button>; }
function MiniCalendar({date,view,onChange,events,now}) {
  const [month,setMonth]=useState(()=>monthStart(date));
  useEffect(()=>setMonth(monthStart(date)),[date]);
  const marked=useMemo(()=>new Set(monthDays(month).filter(d=>events.some(e=>intersects(e,dayStart(d),addDays(d,1)))).map(dayKey)),[events,month]);
  const bounds=viewBounds(date,view);
  return <div className="pwc-mini">
    <div className="pwc-mini-head"><strong>{month.toLocaleDateString([],{month:'long',year:'numeric'})}</strong><div className="pwc-mini-nav"><Arrow direction="prev" label="Previous mini-calendar month" onClick={()=>setMonth(m=>offsetMonth(m,-1))}/><Arrow direction="next" label="Next mini-calendar month" onClick={()=>setMonth(m=>offsetMonth(m,1))}/></div></div>
    <div className="pwc-mini-grid">
      {DAYS.map(d=><span key={d} className="pwc-mini-weekday">{d[0]}</span>)}
      {monthDays(month).map(d=>{
        const current=sameDay(d,date),today=sameDay(d,now),inWeek=view==='week'&&d>=bounds.start&&d<bounds.end;
        return <button key={dayKey(d)} type="button" aria-label={d.toLocaleDateString([],{dateStyle:'full'})} aria-pressed={current} onClick={()=>onChange(d)}
          className={'pwc-mini-day'+(d.getMonth()!==month.getMonth()?' muted':'')+(inWeek?' in-week':'')+(today?' today':'')+(current?' selected':'')}>
          {d.getDate()}{marked.has(dayKey(d))&&<span className="pwc-mini-dot"/>}
        </button>;
      })}
    </div>
  </div>;
}
function Sidebar({date,view,onChange,events,now,filters,toggleFilter,onSelect,learnedDays,membership}) {
  const upcoming=events.filter(e=>validEvent(e)&&e.end>now).sort((a,b)=>a.start-b.start).slice(0,3);
  return <aside className="pwc-sidebar" aria-label="Calendar sidebar">
    <MiniCalendar date={date} view={view} onChange={onChange} events={events} now={now}/>
    <section className="pwc-sidebar-section">
      <h3>Calendars</h3>
      {KINDS.map(k=><label className="pwc-filter" key={k.id}><input type="checkbox" checked={filters[k.id]} onChange={()=>toggleFilter(k.id)}/><span className={'pwc-kind-dot '+k.id}/><span>{k.label}</span></label>)}
    </section>
    <section className="pwc-sidebar-section pwc-upcoming">
      <h3>Coming up</h3>
      {upcoming.length?upcoming.map(e=><button key={e.id} type="button" className="pwc-upcoming-event" onClick={()=>onSelect(e)}>
        <span className={'pwc-upcoming-line '+eventKind(e)}/><span className="pwc-upcoming-content"><strong>{e.title}</strong><small>{e.start.toLocaleDateString([],{month:'short',day:'numeric'})} · {formatTime(e.start)}</small></span>
      </button>):<p className="pwc-sidebar-empty">Nothing scheduled next.</p>}
    </section>
    <section className="pwc-learning">
      <div className="pwc-learning-title"><span className="pwc-learning-icon">✦</span><strong>Your routine</strong></div>
      <div className="pwc-learning-track"><span style={{width:Math.min(100,learnedDays/7*100)+'%'}}/></div>
      <small>{Math.min(learnedDays,7)} of 7 journal days</small>
      <p>{learnedDays<7?'Daily journals help PlanWise learn your preferences.':membership==='basic'?'Choose a paid plan to use Today Plan.':'Your personalized Today Plan is ready.'}</p>
    </section>
  </aside>;
}
function Stats({stats}) {
  return <div className="pwc-stats" aria-label="Selected calendar period statistics">
    <article><span className="pwc-stat-label">Scheduled items</span><strong>{stats.count}</strong><span className="pwc-stat-note">{stats.conflictCount?stats.conflictCount+' marked conflicts':'Events & tasks'}</span></article>
    <article><span className="pwc-stat-label">Planned time</span><strong title="Sum of event durations in the selected period, including overlaps">{formatDuration(stats.minutes)}</strong><span className="pwc-stat-note">Total scheduled duration</span></article>
    <article><span className="pwc-stat-label">Tasks</span><strong>{stats.taskCount}</strong><span className="pwc-stat-note">{stats.count-stats.taskCount} appointment{stats.count-stats.taskCount===1?'':'s'}</span></article>
  </div>;
}
function WeekGrid({date,view,events,now,onSelect,onCreate,onDay,busy}) {
  const day=view==='day',dates=useMemo(()=>day?[dayStart(date)]:Array.from({length:7},(_,i)=>addDays(startWeek(date),i)),[day,date]);
  const gridRef=useRef(null);
  const range=dayKey(dates[0])+'-'+view;
  useEffect(()=>{
    if(!gridRef.current)return;
    const first=dates.flatMap(d=>segmentsForDay(events,d)).map(s=>s.startMinute);
    const earliest=first.length?Math.min(...first):480;
    gridRef.current.scrollTop=Math.max(0,(earliest<420?earliest-45:earliest>780?earliest-90:420)*HOUR_HEIGHT/60);
    // Only jump when the visible calendar period changes, not on cloud polling.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[range]);
  const hours=Array.from({length:24},(_,i)=>i);
  return <div className={'pwc-time-scroll'+(day?' single':'')} ref={gridRef} aria-label={day?'Daily time grid':'Weekly time grid'}>
    <div className="pwc-time-grid" style={{'--day-count':dates.length}}>
      <div className="pwc-day-head pwc-time-zone"><span>Local</span></div>
      {dates.map(d=><button type="button" key={dayKey(d)} className={'pwc-day-head'+(sameDay(d,now)?' is-today':'')+(d.getDay()===0||d.getDay()===6?' weekend':'')} onClick={()=>onDay(d)} title={day?'Selected day':'Open day view'}>
        <span>{d.toLocaleDateString([],{weekday:'short'})}</span><strong>{d.getDate()}</strong>
      </button>)}
      <div className="pwc-hours" style={{height:DAY_MINUTES*HOUR_HEIGHT/60}}>
        {hours.map(h=><span key={h} style={{top:h*HOUR_HEIGHT}}>{String(h).padStart(2,'0')}:00</span>)}
      </div>
      {dates.map(d=>{
        const segments=layoutDay(events,d),today=sameDay(d,now);
        return <div key={dayKey(d)} className={'pwc-day-column'+(today?' today':'')+(d.getDay()===0||d.getDay()===6?' weekend':'')} style={{height:DAY_MINUTES*HOUR_HEIGHT/60}}>
          {hours.map(h=><button key={h} className="pwc-time-slot" type="button" disabled={busy} style={{height:HOUR_HEIGHT,top:h*HOUR_HEIGHT}} onClick={()=>onCreate(new Date(d.getFullYear(),d.getMonth(),d.getDate(),h,0))} aria-label={'Create event '+d.toLocaleDateString()+' at '+String(h).padStart(2,'0')+':00'} />)}
          {segments.map(s=>{
            const duration=s.endMinute-s.startMinute, kind=eventKind(s.event), title=s.event.title+' · '+formatTime(s.event.start)+' – '+formatTime(s.event.end);
            return <button type="button" key={s.event.id+'-'+dayKey(d)} title={title} aria-label={title} onClick={()=>onSelect(s.event)}
              className={'pwc-event '+kind+(duration<35?' compact':'')}
              style={{top:s.top,height:Math.max(1,s.height),left:'calc('+s.col/s.columns*100+'% + 3px)',width:'calc('+100/s.columns+'% - 6px)'}}>
              <span className="pwc-event-title">{s.startsBefore?'↳ ':''}{s.event.title}</span>
              {duration>=34&&<span className="pwc-event-time">{s.startsBefore?'00:00':formatTime(s.event.start)} – {s.endsAfter?'24:00':formatTime(s.event.end)}</span>}
              {duration>=70&&s.event.location&&<span className="pwc-event-location">{s.event.location}</span>}
            </button>;
          })}
          {today&&<div className="pwc-now-line" style={{top:clockMinute(now)*HOUR_HEIGHT/60}} aria-label={'Current time '+formatTime(now)}><i/><span>{formatTime(now)}</span></div>}
        </div>;
      })}
    </div>
  </div>;
}
function MonthGrid({date,events,now,onDay,onSelect,onCreate,busy}) {
  return <div className="pwc-month-scroll"><div className="pwc-month-grid">
    {DAYS.map(day=><div className="pwc-month-weekday" key={day}>{day}</div>)}
    {monthDays(date).map(d=>{
      const list=segmentsForDay(events,d);
      return <div key={dayKey(d)} className={'pwc-month-cell'+(sameDay(d,now)?' today':'')+(d.getMonth()!==date.getMonth()?' outside':'')}>
        <div className="pwc-month-date"><button type="button" aria-label={'Open '+d.toLocaleDateString([],{dateStyle:'full'})} onClick={()=>onDay(d)}>{d.getDate()}</button><button type="button" className="pwc-month-add" disabled={busy} aria-label={'Add event '+d.toLocaleDateString()} onClick={()=>onCreate(new Date(d.getFullYear(),d.getMonth(),d.getDate(),9,0))}>+</button></div>
        {list.slice(0,3).map(({event,startsBefore})=><button key={event.id} type="button" className={'pwc-month-event '+eventKind(event)} title={event.title+' · '+formatTime(event.start)} onClick={()=>onSelect(event)}><span>{startsBefore?'↳':formatTime(event.start)}</span><strong>{event.title}</strong></button>)}
        {list.length>3&&<button type="button" className="pwc-more-events" onClick={()=>onDay(d)}>+ {list.length-3} more</button>}
      </div>;
    })}
  </div></div>;
}
function Modal({children,onClose,label}) {
  const dialog=useRef(null);
  useEffect(()=>{
    const previous=document.activeElement;
    const node=dialog.current;
    (node?.querySelector('input') || node?.querySelector('button'))?.focus();
    const handle=e=>{
      if(e.key==='Escape')onClose();
      if(e.key==='Tab'&&node) {
        const focusable=Array.from(node.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]'));
        if(!focusable.length)return;
        const first=focusable[0],last=focusable[focusable.length-1];
        if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
        else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
      }
    };
    document.addEventListener('keydown',handle);
    return ()=>{document.removeEventListener('keydown',handle);previous?.focus?.();};
  },[onClose]);
  return <div className="pwc-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><section role="dialog" aria-modal="true" aria-label={label} className="pwc-modal" ref={dialog}>{children}</section></div>;
}
function EventForm({initial,onClose,onSave,busy}) {
  const [title,setTitle]=useState(''),[start,setStart]=useState(localInput(initial)),[end,setEnd]=useState(localInput(new Date(initial.getTime()+3600000)));
  const [kind,setKind]=useState('event'),[priority,setPriority]=useState('medium'),[location,setLocation]=useState(''),[notes,setNotes]=useState('');
  const [error,setError]=useState(''),[saving,setSaving]=useState(false);
  const submit=async e=>{
    e.preventDefault(); const a=new Date(start),b=new Date(end);
    if(!title.trim()||!validEvent({start:a,end:b})){setError('Enter a title and an end time after the start.');return;}
    setSaving(true);setError('');
    try{await onSave({title:title.trim(),start:a,end:b,kind,priority,location:location.trim(),notes:notes.trim(),source:'user'});onClose();}
    catch{setError('Could not save this event. Please try again.');}
    finally{setSaving(false);}
  };
  return <Modal label="New event" onClose={onClose}><div className="pwc-modal-heading"><h2>New event</h2><button className="pwc-icon-btn" onClick={onClose} aria-label="Close">×</button></div>
    <form className="pwc-event-form" onSubmit={submit}>
      <label>Title<input value={title} onChange={e=>setTitle(e.target.value)} required maxLength={180} placeholder="What are you planning?"/></label>
      <div className="pwc-form-row"><label>Type<select value={kind} onChange={e=>setKind(e.target.value)}><option value="event">Appointment</option><option value="task">Task</option></select></label><label>Priority<select value={priority} onChange={e=>setPriority(e.target.value)}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label></div>
      <label>Starts<input type="datetime-local" required value={start} onChange={e=>setStart(e.target.value)}/></label>
      <label>Ends<input type="datetime-local" required value={end} onChange={e=>setEnd(e.target.value)}/></label>
      <label>Location (optional)<input value={location} maxLength={180} onChange={e=>setLocation(e.target.value)}/></label>
      <label>Notes (optional)<textarea rows={3} value={notes} maxLength={2000} onChange={e=>setNotes(e.target.value)}/></label>
      {error&&<p className="pwc-form-error" role="alert">{error}</p>}
      <div className="pwc-modal-actions"><button type="button" onClick={onClose} className="pwc-secondary">Cancel</button><button type="submit" className="pwc-primary" disabled={saving||busy}>{saving?'Saving…':'Add to calendar'}</button></div>
    </form></Modal>;
}
function EventDetails({event,onClose,onDelete,busy}) {
  const [confirm,setConfirm]=useState(false),[error,setError]=useState(''),[deleting,setDeleting]=useState(false);
  const remove=async()=>{
    setDeleting(true);setError('');
    try{await onDelete(event.id);onClose();}catch{setError('Could not delete this event. Please try again.');}finally{setDeleting(false);}
  };
  return <Modal label="Event details" onClose={onClose}><div className="pwc-modal-heading"><span className={'pwc-detail-kind '+eventKind(event)}>{eventKind(event)==='task'?'Task':eventKind(event)==='conflict'?'Conflict':'Appointment'}</span><button className="pwc-icon-btn" onClick={onClose} aria-label="Close">×</button></div>
    <h2 className="pwc-event-detail-title">{event.title}</h2><dl className="pwc-detail-list"><dt>Starts</dt><dd>{event.start.toLocaleString([],{dateStyle:'medium',timeStyle:'short'})}</dd><dt>Ends</dt><dd>{event.end.toLocaleString([],{dateStyle:'medium',timeStyle:'short'})}</dd><dt>Priority</dt><dd>{event.priority}</dd>{event.location&&<><dt>Location</dt><dd>{event.location}</dd></>}{event.notes&&<><dt>Notes</dt><dd>{event.notes}</dd></>}</dl>
    {error&&<p className="pwc-form-error" role="alert">{error}</p>}
    <div className="pwc-modal-actions">{confirm?<><span className="pwc-delete-warning">Delete this event?</span><button className="pwc-secondary" onClick={()=>setConfirm(false)} disabled={deleting}>Keep</button><button className="pwc-danger" onClick={remove} disabled={busy||deleting}>{deleting?'Deleting…':'Delete'}</button></>:<><button className="pwc-danger subtle" onClick={()=>setConfirm(true)} disabled={busy}>Delete event</button><button className="pwc-primary" onClick={onClose}>Done</button></>}</div>
  </Modal>;
}
export default function CalendarWorkspace({user,events,date,view,setDate,setView,learnedDays,membership,chatOpen,toggleChat,onAdd,onDelete,onClear,busy}) {
  const [now,setNow]=useState(()=>new Date());
  useEffect(()=>{const timer=setInterval(()=>setNow(new Date()),60000);return()=>clearInterval(timer);},[]);
  const [filters,setFilters]=useState({event:true,task:true,conflict:true});
  const [selectedId,setSelectedId]=useState(null),[createDate,setCreateDate]=useState(null);
  const [showSidebar,setShowSidebar]=useState(false);
  const visibleEvents=useMemo(()=>events.filter(e=>validEvent(e)&&filters[eventKind(e)]),[events,filters]);
  const selected=selectedId?events.find(e=>e.id===selectedId):null;
  const selectEvent=e=>setSelectedId(e.id);
  const openDay=d=>{setDate(d);setView('day');};
  const newEvent=d=>{if(!busy)setCreateDate(d);};
  const closeForm=React.useCallback(()=>setCreateDate(null),[]);
  const closeDetail=React.useCallback(()=>setSelectedId(null),[]);
  const stats=useMemo(()=>periodStats(events,date,view),[events,date,view]);
  const defaultStart=()=>{const d=sameDay(date,now)?new Date(now):new Date(date.getFullYear(),date.getMonth(),date.getDate(),9,0);d.setSeconds(0,0);if(sameDay(date,now))d.setMinutes(Math.ceil(d.getMinutes()/30)*30);return d;};
  return <section className="pwc-calendar-workspace">
    <div className={'pwc-sidebar-wrap'+(showSidebar?' expanded':'')}><Sidebar date={date} view={view} onChange={d=>{setDate(d);setShowSidebar(false);}} events={events} now={now} filters={filters} toggleFilter={id=>setFilters(prev=>({...prev,[id]:!prev[id]}))} onSelect={selectEvent} learnedDays={learnedDays} membership={membership}/></div>
    <div className="pwc-calendar-center">
      <header className="pwc-main-heading"><div><h1>{user?.firstName?user.firstName+"'s calendar":'My calendar'}</h1><p>{rangeLabel(date,view)}</p></div><div className="pwc-heading-actions">
        <button type="button" className="pwc-secondary pwc-sidebar-toggle" aria-expanded={showSidebar} onClick={()=>setShowSidebar(v=>!v)}>Dates</button>
        <button type="button" className={'pwc-secondary pwc-assistant-toggle'+(chatOpen?' open':'')} aria-pressed={chatOpen} onClick={toggleChat}><span>✦</span> AI assistant</button>
        <button type="button" className="pwc-primary" onClick={()=>newEvent(defaultStart())} disabled={busy}><span>+</span> New event</button>
      </div></header>
      <Stats stats={stats}/>
      <div className="pwc-calendar-panel">
        <div className="pwc-toolbar"><div className="pwc-toolbar-nav"><button type="button" className="pwc-secondary" onClick={()=>setDate(new Date())}>Today</button><div className="pwc-arrows"><Arrow direction="prev" label={'Previous '+view} onClick={()=>setDate(d=>navigateDate(d,view,-1))}/><Arrow direction="next" label={'Next '+view} onClick={()=>setDate(d=>navigateDate(d,view,1))}/></div></div>
          <div className="pwc-toolbar-right"><div className="pwc-view-switch" aria-label="Calendar view">{['month','week','day'].map(v=><button key={v} type="button" className={view===v?'active':''} aria-pressed={view===v} onClick={()=>setView(v)}>{v[0].toUpperCase()+v.slice(1)}</button>)}</div><details className="pwc-calendar-menu"><summary aria-label="More calendar actions">···</summary><div><button type="button" onClick={onClear} disabled={busy||!events.length}>Clear all events</button></div></details></div>
        </div>
        {view==='month'?<MonthGrid date={date} events={visibleEvents} now={now} onDay={openDay} onSelect={selectEvent} onCreate={newEvent} busy={busy}/>:<WeekGrid date={date} view={view} events={visibleEvents} now={now} onSelect={selectEvent} onCreate={newEvent} onDay={openDay} busy={busy}/>}
      </div>
    </div>
    {createDate&&<EventForm key={createDate.toISOString()} initial={createDate} onClose={closeForm} onSave={onAdd} busy={busy}/>}
    {selected&&<EventDetails key={selected.id} event={selected} onClose={closeDetail} onDelete={onDelete} busy={busy}/>}
  </section>;
}
