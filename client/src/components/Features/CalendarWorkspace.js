import React, { useEffect, useMemo, useRef, useState } from 'react';
import { HOUR_HEIGHT, DAY_MINUTES, dayKey, dayStart, addDays, startWeek, sameDay, monthStart, offsetMonth, monthDays,
  validEvent, clockMinute, formatTime, localInput, navigateDate, viewBounds, intersects, periodStats,
  formatDuration, segmentsForDay, layoutDay, rangeLabel, conflictingEvents, withConflictFlags } from './calendarMath';
import './CalendarWorkspace.css';
import useCalendarGesture from './useCalendarGesture';

const timeLabel=date=>date.toLocaleString([],{dateStyle:'medium',timeStyle:'short'});

const UNCATEGORIZED = '__uncategorized';
const PALETTE=['#8974D5','#5D9CA7','#D9926F','#6F9D79','#C076A0','#6488CB','#B19B50','#7891A8','#A67BC1','#D27A83'];
const DEFAULT_COLOR='#9BA4B5';
const categoryFor=(event,categories)=>categories.find(c=>c.id===event.categoryId);
const categoryKey=(event,categories)=>categoryFor(event,categories)?.id||UNCATEGORIZED;
const categoryColor=category=>/^#[0-9a-f]{6}$/i.test(category?.color||'')?category.color:DEFAULT_COLOR;
const categoryStyle=category=>({'--ev-edge':categoryColor(category),'--ev-bg':categoryColor(category)+'24','--ev-text':'#384052'});
function CategoryOptions({categories}) {
  return <><option value="">Uncategorized</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</>;
}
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
function Sidebar({date,view,onChange,events,categories,now,hidden,toggleFilter,onSelect,learnedDays,membership,onEditCategory,showConflicts,setShowConflicts,busy}) {
  const upcoming=events.filter(e=>validEvent(e)&&e.end>now).sort((a,b)=>a.start-b.start).slice(0,3);
  return <aside className="pwc-sidebar" aria-label="Calendar sidebar">
    <MiniCalendar date={date} view={view} onChange={onChange} events={events} now={now}/>
    <section className="pwc-sidebar-section">
      <div className="pwc-category-heading"><h3>Categories</h3><button type="button" className="pwc-category-add" onClick={()=>onEditCategory(null)} disabled={busy} aria-label="Add category" title="Add category">+</button></div>
      <div className="pwc-category-list">
        {categories.map(c=><div className="pwc-category-row" key={c.id}>
          <label className="pwc-filter"><input type="checkbox" checked={!hidden[c.id]} onChange={()=>toggleFilter(c.id)}/><span className="pwc-kind-dot" style={{backgroundColor:categoryColor(c)}}/><span title={c.name}>{c.name}</span></label>
          <button type="button" className="pwc-category-edit" onClick={()=>onEditCategory(c)} disabled={busy} title={'Edit '+c.name} aria-label={'Edit '+c.name}>···</button>
        </div>)}
        <div className="pwc-category-row"><label className="pwc-filter"><input type="checkbox" checked={!hidden[UNCATEGORIZED]} onChange={()=>toggleFilter(UNCATEGORIZED)}/><span className="pwc-kind-dot" style={{backgroundColor:DEFAULT_COLOR}}/><span>Uncategorized</span></label></div>
      </div>
      {!categories.length&&<button type="button" className="pwc-category-empty" disabled={busy} onClick={()=>onEditCategory(null)}>+ Create a category</button>}
      <label className="pwc-filter pwc-conflict-filter"><input type="checkbox" checked={showConflicts} onChange={e=>setShowConflicts(e.target.checked)}/><span>Show conflicts</span></label>
    </section>
    <section className="pwc-sidebar-section pwc-upcoming">
      <h3>Coming up</h3>
      {upcoming.length?upcoming.map(e=><button key={e.id} type="button" className="pwc-upcoming-event" onClick={()=>onSelect(e)}>
        <span className="pwc-upcoming-line" style={{backgroundColor:categoryColor(categoryFor(e,categories))}}/><span className="pwc-upcoming-content"><strong>{e.title}</strong><small>{e.start.toLocaleDateString([],{month:'short',day:'numeric'})} · {formatTime(e.start)}</small></span>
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
function WeekGrid({date,view,events,allEvents,categories,now,onSelect,onCreate,onDay,onRequestChange,busy}) {
  const day=view==='day',dates=useMemo(()=>day?[dayStart(date)]:Array.from({length:7},(_,i)=>addDays(startWeek(date),i)),[day,date]);
  const gridRef=useRef(null);
  const range=dayKey(dates[0])+'-'+view;
  const {preview,begin,click}=useCalendarGesture({gridRef,dates,allEvents,busy,onSelect,onRequestChange,range});
  useEffect(()=>{
    if(!gridRef.current)return;
    const first=dates.flatMap(d=>segmentsForDay(events,d)).map(s=>s.startMinute);
    const earliest=first.length?Math.min(...first):480;
    gridRef.current.scrollTop=Math.max(0,(earliest<420?earliest-45:earliest>780?earliest-90:420)*HOUR_HEIGHT/60);
    // Only jump when the visible calendar period changes, not on cloud polling.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[range]);
  const hours=Array.from({length:24},(_,i)=>i);
  return <><div className={'pwc-time-scroll'+(day?' single':'')} ref={gridRef} aria-label={day?'Daily time grid':'Weekly time grid'}>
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
        return <div key={dayKey(d)} data-calendar-day={dayKey(d)} className={'pwc-day-column'+(today?' today':'')+(d.getDay()===0||d.getDay()===6?' weekend':'')} style={{height:DAY_MINUTES*HOUR_HEIGHT/60}}>
          {hours.map(h=><button key={h} className="pwc-time-slot" type="button" disabled={busy} style={{height:HOUR_HEIGHT,top:h*HOUR_HEIGHT}} onClick={()=>onCreate(new Date(d.getFullYear(),d.getMonth(),d.getDate(),h,0))} aria-label={'Create event '+d.toLocaleDateString()+' at '+String(h).padStart(2,'0')+':00'} />)}
          {segments.map(s=>{
            const duration=s.endMinute-s.startMinute, category=categoryFor(s.event,categories), title=s.event.title+' · '+formatTime(s.event.start)+' – '+formatTime(s.event.end)+(category?' · '+category.name:'')+(s.event.conflict?' · Conflict':'');
            return <div key={s.event.id+'-'+dayKey(d)}
              className={'pwc-event categorized'+(s.event.conflict?' has-conflict':'')+(duration<35?' compact':'')+(preview?.candidate.id===s.event.id?' drag-source':'')+(preview?.conflicts.some(e=>e.id===s.event.id)?' drag-collision':'')}
              style={{...categoryStyle(category),top:s.top,height:Math.max(1,s.height),left:'calc('+s.col/s.columns*100+'% + 3px)',width:'calc('+100/s.columns+'% - 6px)'}}>
              <button type="button" className="pwc-event-body" title={title} aria-label={title} onPointerDown={e=>begin(e,s.event,'move',d)} onClick={e=>click(e,s.event)}>
              <span className="pwc-event-title">{s.startsBefore?'↳ ':''}{s.event.conflict?'! ':''}{s.event.title}</span>
              {duration>=34&&<span className="pwc-event-time">{s.startsBefore?'00:00':formatTime(s.event.start)} – {s.endsAfter?'24:00':formatTime(s.event.end)}</span>}
              {duration>=70&&s.event.location&&<span className="pwc-event-location">{s.event.location}</span>}
              </button>
              {duration>=15&&!s.startsBefore&&<button type="button" className="pwc-resize-handle top" title="Drag to adjust start" aria-label={'Resize start of '+s.event.title} disabled={busy} onPointerDown={e=>begin(e,s.event,'resize-start',d)} onClick={e=>click(e,s.event)}/>}
              {duration>=15&&!s.endsAfter&&<button type="button" className="pwc-resize-handle bottom" title="Drag to adjust end" aria-label={'Resize end of '+s.event.title} disabled={busy} onPointerDown={e=>begin(e,s.event,'resize-end',d)} onClick={e=>click(e,s.event)}/>}
            </div>;
          })}
          {preview&&segmentsForDay([preview.candidate],d).map(s=><div key={s.event.id} aria-hidden="true" className={'pwc-drag-ghost'+(preview.conflicts.length?' conflict':'')} style={{...categoryStyle(categoryFor(s.event,categories)),top:s.startMinute*HOUR_HEIGHT/60,height:Math.max(1,(s.endMinute-s.startMinute)*HOUR_HEIGHT/60)}}><strong>{s.event.title}</strong><small>{formatTime(s.event.start)} – {formatTime(s.event.end)}</small></div>)}
          {today&&<div className="pwc-now-line" style={{top:clockMinute(now)*HOUR_HEIGHT/60}} aria-label={'Current time '+formatTime(now)}><i/><span>{formatTime(now)}</span></div>}
        </div>;
      })}
    </div>
  </div>{preview&&<div className={'pwc-drag-feedback'+(preview.conflicts.length?' conflict':'')} role="status"><strong>{timeLabel(preview.candidate.start)} – {timeLabel(preview.candidate.end)}</strong><span>{formatDuration((preview.candidate.end-preview.candidate.start)/60000)}{preview.conflicts.length?' · '+preview.conflicts.length+' conflict'+(preview.conflicts.length===1?'':'s')+': '+preview.conflicts.map(e=>e.title).join(', '):' · No conflicts'}</span></div>}</>;
}
function MonthGrid({date,events,categories,now,onDay,onSelect,onCreate,busy}) {
  return <div className="pwc-month-scroll"><div className="pwc-month-grid">
    {DAYS.map(day=><div className="pwc-month-weekday" key={day}>{day}</div>)}
    {monthDays(date).map(d=>{
      const list=segmentsForDay(events,d);
      return <div key={dayKey(d)} className={'pwc-month-cell'+(sameDay(d,now)?' today':'')+(d.getMonth()!==date.getMonth()?' outside':'')}>
        <div className="pwc-month-date"><button type="button" aria-label={'Open '+d.toLocaleDateString([],{dateStyle:'full'})} onClick={()=>onDay(d)}>{d.getDate()}</button><button type="button" className="pwc-month-add" disabled={busy} aria-label={'Add event '+d.toLocaleDateString()} onClick={()=>onCreate(new Date(d.getFullYear(),d.getMonth(),d.getDate(),9,0))}>+</button></div>
        {list.slice(0,3).map(({event,startsBefore})=><button key={event.id} type="button" className={'pwc-month-event categorized'+(event.conflict?' has-conflict':'')} style={categoryStyle(categoryFor(event,categories))} title={event.title+' · '+formatTime(event.start)+(categoryFor(event,categories)?' · '+categoryFor(event,categories).name:'')} onClick={()=>onSelect(event)}><span>{startsBefore?'↳':formatTime(event.start)}</span><strong>{event.conflict?'! ':''}{event.title}</strong></button>)}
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
function EventForm({initial,onClose,onSave,busy,categories}) {
  const [title,setTitle]=useState(''),[start,setStart]=useState(localInput(initial)),[end,setEnd]=useState(localInput(new Date(initial.getTime()+3600000)));
  const [kind,setKind]=useState('event'),[priority,setPriority]=useState('medium'),[location,setLocation]=useState(''),[notes,setNotes]=useState('');
  const [categoryId,setCategoryId]=useState('');
  const [error,setError]=useState(''),[saving,setSaving]=useState(false);
  const submit=async e=>{
    e.preventDefault(); const a=new Date(start),b=new Date(end);
    if(!title.trim()||!validEvent({start:a,end:b})){setError('Enter a title and an end time after the start.');return;}
    setSaving(true);setError('');
    try{await onSave({title:title.trim(),start:a,end:b,kind,priority,location:location.trim(),notes:notes.trim(),source:'user',categoryId:categoryId||null});onClose();}
    catch{setError('Could not save this event. Please try again.');}
    finally{setSaving(false);}
  };
  return <Modal label="New event" onClose={onClose}><div className="pwc-modal-heading"><h2>New event</h2><button className="pwc-icon-btn" onClick={onClose} aria-label="Close">×</button></div>
    <form className="pwc-event-form" onSubmit={submit}>
      <label>Title<input value={title} onChange={e=>setTitle(e.target.value)} required maxLength={180} placeholder="What are you planning?"/></label>
      <div className="pwc-form-row"><label>Type<select value={kind} onChange={e=>setKind(e.target.value)}><option value="event">Appointment</option><option value="task">Task</option></select></label><label>Priority<select value={priority} onChange={e=>setPriority(e.target.value)}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select></label></div>
      <label>Category<select value={categoryId} onChange={e=>setCategoryId(e.target.value)}><CategoryOptions categories={categories}/></select></label>
      <label>Starts<input type="datetime-local" required value={start} onChange={e=>setStart(e.target.value)}/></label>
      <label>Ends<input type="datetime-local" required value={end} onChange={e=>setEnd(e.target.value)}/></label>
      <label>Location (optional)<input value={location} maxLength={180} onChange={e=>setLocation(e.target.value)}/></label>
      <label>Notes (optional)<textarea rows={3} value={notes} maxLength={2000} onChange={e=>setNotes(e.target.value)}/></label>
      {error&&<p className="pwc-form-error" role="alert">{error}</p>}
      <div className="pwc-modal-actions"><button type="button" onClick={onClose} className="pwc-secondary">Cancel</button><button type="submit" className="pwc-primary" disabled={saving||busy}>{saving?'Saving…':'Add to calendar'}</button></div>
    </form></Modal>;
}
function EventDetails({event,onClose,onDelete,onAssign,onRequestChange,categories,busy}) {
  const [confirm,setConfirm]=useState(false),[error,setError]=useState(''),[deleting,setDeleting]=useState(false);
  const [chosen,setChosen]=useState(event.categoryId||''),[saving,setSaving]=useState(false),[saved,setSaved]=useState(false);
  useEffect(()=>{setChosen(event.categoryId||'');},[event.categoryId]);
  const category=categoryFor(event,categories);
  const [editing,setEditing]=useState(false),[editStart,setEditStart]=useState(''),[editEnd,setEditEnd]=useState(''),[timeError,setTimeError]=useState('');
  const editTime=()=>{setEditStart(localInput(event.start));setEditEnd(localInput(event.end));setTimeError('');setEditing(true);};
  const saveTime=e=>{e.preventDefault();const start=new Date(editStart),end=new Date(editEnd);if(!validEvent({start,end})||end-start<15*60000){setTimeError('Choose a valid time range of at least 15 minutes.');return;}onClose();onRequestChange(event,start,end);};
  const remove=async()=>{
    setDeleting(true);setError('');
    try{await onDelete(event.id);onClose();}catch{setError('Could not delete this event. Please try again.');}finally{setDeleting(false);}
  };
  const assign=async()=>{
    setSaving(true);setError('');setSaved(false);
    try{await onAssign(event.id,chosen||null);setSaved(true);}
    catch{setError('Could not change this category. Please try again.');}
    finally{setSaving(false);}
  };
  return <Modal label="Event details" onClose={onClose}><div className="pwc-modal-heading"><div className="pwc-detail-badges"><span className="pwc-detail-kind categorized" style={categoryStyle(category)}>{category?.name||'Uncategorized'}</span>{event.conflict&&<span className="pwc-conflict-badge">Conflict</span>}</div><button className="pwc-icon-btn" onClick={onClose} aria-label="Close">×</button></div>
    <h2 className="pwc-event-detail-title">{event.title}</h2><dl className="pwc-detail-list"><dt>Starts</dt><dd>{event.start.toLocaleString([],{dateStyle:'medium',timeStyle:'short'})}</dd><dt>Ends</dt><dd>{event.end.toLocaleString([],{dateStyle:'medium',timeStyle:'short'})}</dd><dt>Type</dt><dd>{event.kind==='task'?'Task':'Appointment'}</dd><dt>Priority</dt><dd>{event.priority}</dd>{event.location&&<><dt>Location</dt><dd>{event.location}</dd></>}{event.notes&&<><dt>Notes</dt><dd>{event.notes}</dd></>}</dl>
    {editing?<form className="pwc-event-form pwc-time-editor" onSubmit={saveTime}><label>Start time<input type="datetime-local" required value={editStart} onChange={e=>setEditStart(e.target.value)}/></label><label>End time<input type="datetime-local" required value={editEnd} onChange={e=>setEditEnd(e.target.value)}/></label>{timeError&&<p role="alert" className="pwc-form-error">{timeError}</p>}<div className="pwc-modal-actions"><button type="button" className="pwc-secondary" onClick={()=>setEditing(false)}>Cancel time edit</button><button type="submit" className="pwc-primary" disabled={busy}>Save time</button></div></form>:<button type="button" className="pwc-secondary pwc-edit-time" disabled={busy} onClick={editTime}>Edit time</button>}
    <div className="pwc-event-form pwc-reassign"><label>Category<select value={chosen} onChange={e=>{setChosen(e.target.value);setSaved(false);}} disabled={busy||saving}><CategoryOptions categories={categories}/></select></label><button type="button" className="pwc-secondary" onClick={assign} disabled={busy||saving||chosen===(event.categoryId||'')}>{saving?'Saving…':'Save category'}</button></div>
    {saved&&<p className="pwc-category-saved" role="status">Category updated.</p>}
    {error&&<p className="pwc-form-error" role="alert">{error}</p>}
    <div className="pwc-modal-actions">{confirm?<><span className="pwc-delete-warning">Delete this event?</span><button className="pwc-secondary" onClick={()=>setConfirm(false)} disabled={deleting}>Keep</button><button className="pwc-danger" onClick={remove} disabled={busy||deleting}>{deleting?'Deleting…':'Delete'}</button></>:<><button className="pwc-danger subtle" onClick={()=>setConfirm(true)} disabled={busy}>Delete event</button><button className="pwc-primary" onClick={onClose}>Done</button></>}</div>
  </Modal>;
}
function CategoryEditor({category,categories,events,onClose,onSave,onDelete,busy}) {
  const [name,setName]=useState(category?.name||''),[color,setColor]=useState(category?categoryColor(category):PALETTE[0]);
  const [error,setError]=useState(''),[saving,setSaving]=useState(false),[confirm,setConfirm]=useState(false);
  const count=category?events.filter(e=>e.categoryId===category.id).length:0;
  const clean=value=>value.normalize('NFKC').trim().replace(/\s+/g,' ');
  const save=async e=>{
    e.preventDefault();setError('');
    const label=clean(name);
    if(!label||label.length>40||/^(uncategorized|未分类)$/i.test(label)){setError('Enter a category name of 1–40 characters (Uncategorized is reserved).');return;}
    if(categories.some(c=>c.id!==category?.id&&clean(c.name).toLowerCase()===label.toLowerCase())){setError('A category with this name already exists.');return;}
    setSaving(true);
    try{await onSave(category?.id||null,{name:label,color});onClose();}
    catch(err){setError(err?.code==='23505'?'A category with this name already exists.':'Could not save this category. Please try again.');}
    finally{setSaving(false);}
  };
  const remove=async()=>{
    setSaving(true);setError('');
    try{await onDelete(category.id);onClose();}catch{setError('Could not delete this category. Please try again.');}finally{setSaving(false);}
  };
  const activeColor=color;
  return <Modal label={category?'Edit category':'New category'} onClose={onClose}>
    <div className="pwc-modal-heading"><h2>{category?'Edit category':'New category'}</h2><button type="button" className="pwc-icon-btn" aria-label="Close" onClick={onClose}>×</button></div>
    <form className="pwc-event-form" onSubmit={save}>
      <label>Category name<input value={name} onChange={e=>setName(e.target.value)} maxLength={40} required placeholder="e.g. Homework"/></label>
      {!category&&<div className="pwc-category-presets">{['Homework','Deadline','Work','Personal','Meeting','Health'].filter(n=>!categories.some(c=>clean(c.name).toLowerCase()===n.toLowerCase())).map(n=><button type="button" key={n} onClick={()=>setName(n)}>{n}</button>)}</div>}
      <div className="pwc-color-section"><span>Color</span><div className="pwc-color-palette">{PALETTE.map((c,i)=><button type="button" key={c} aria-label={'Color '+(i+1)} aria-pressed={color.toUpperCase()===c.toUpperCase()} style={{background:c}} onClick={()=>setColor(c)}>{color.toUpperCase()===c.toUpperCase()?'✓':''}</button>)}<label className="pwc-custom-color" title="Choose custom color"><input type="color" aria-label="Custom color" value={color} onChange={e=>setColor(e.target.value)}/></label></div></div>
      <div className="pwc-category-preview" style={categoryStyle({color:activeColor})}><span className="pwc-kind-dot" style={{backgroundColor:activeColor}}/>{clean(name)||'Category preview'}</div>
      {category&&<p className="pwc-category-help">{count} calendar item{count===1?'':'s'} use this category. Changes apply to all of them.</p>}
      {error&&<p className="pwc-form-error" role="alert">{error}</p>}
      {confirm?<div className="pwc-category-delete-confirm"><p>Delete this category? Its events will be kept in Uncategorized.</p><div className="pwc-modal-actions"><button type="button" className="pwc-secondary" onClick={()=>setConfirm(false)} disabled={saving}>Keep category</button><button type="button" className="pwc-danger" onClick={remove} disabled={busy||saving}>{saving?'Deleting…':'Delete category'}</button></div></div>:<div className="pwc-modal-actions">{category&&<button type="button" className="pwc-danger subtle" disabled={busy||saving} onClick={()=>setConfirm(true)}>Delete category</button>}<button type="button" className="pwc-secondary" onClick={onClose}>Cancel</button><button type="submit" className="pwc-primary" disabled={busy||saving}>{saving?'Saving…':'Save category'}</button></div>}
    </form>
  </Modal>;
}
function TimeConflictDialog({change,onClose,onConfirm,saving}) {
  return <Modal label="Schedule conflict" onClose={onClose}><div className="pwc-modal-heading"><h2>Schedule conflict</h2><button type="button" className="pwc-icon-btn" aria-label="Close" onClick={onClose} disabled={saving}>×</button></div><p className="pwc-conflict-intro"><strong>{change.event.title}</strong><br/>{timeLabel(change.start)} – {timeLabel(change.end)}</p><p>This time overlaps with {change.conflicts.length} other calendar item{change.conflicts.length===1?'':'s'}:</p><ul className="pwc-conflict-list">{change.conflicts.map(e=><li key={e.id}><strong>{e.title}</strong><small>{timeLabel(e.start)} – {timeLabel(e.end)}</small></li>)}</ul><p className="pwc-conflict-help">Keep the original time or save this overlap. Other events will not be moved.</p><div className="pwc-modal-actions"><button type="button" className="pwc-secondary" disabled={saving} onClick={onClose}>Cancel</button><button type="button" className="pwc-danger" disabled={saving} onClick={onConfirm}>{saving?'Saving…':'Move anyway'}</button></div></Modal>;
}
export default function CalendarWorkspace({user,events,categories=[],date,view,setDate,setView,learnedDays,membership,chatOpen,toggleChat,onAdd,onDelete,onClear,onSaveCategory,onDeleteCategory,onAssignCategory,onReschedule,busy}) {
  const [now,setNow]=useState(()=>new Date());
  useEffect(()=>{const timer=setInterval(()=>setNow(new Date()),60000);return()=>clearInterval(timer);},[]);
  const [hidden,setHidden]=useState({});
  const [showConflicts,setShowConflicts]=useState(true);
  const [categoryEditor,setCategoryEditor]=useState(null);
  const closeCategory=React.useCallback(()=>setCategoryEditor(null),[]);
  const [selectedId,setSelectedId]=useState(null),[createDate,setCreateDate]=useState(null);
  const [showSidebar,setShowSidebar]=useState(false);
  const [pendingTime,setPendingTime]=useState(null),[timeSaving,setTimeSaving]=useState(false),[timeNotice,setTimeNotice]=useState(null);
  const savingRef=useRef(false);
  const displayEvents=useMemo(()=>withConflictFlags(events),[events]);
  const visibleEvents=useMemo(()=>displayEvents.filter(e=>validEvent(e)&&!hidden[categoryKey(e,categories)]&&(showConflicts||!e.conflict)),[displayEvents,categories,hidden,showConflicts]);
  const selected=selectedId?displayEvents.find(e=>e.id===selectedId):null;
  const closePending=React.useCallback(()=>{if(!savingRef.current)setPendingTime(null);},[]);
  const commitTime=async(change,acknowledged=[])=>{
    if(savingRef.current)return;
    savingRef.current=true;setTimeSaving(true);setTimeNotice(null);
    try{
      const result=await onReschedule(change.event,change.start,change.end,acknowledged);
      if(result.status==='saved'){setPendingTime(null);setTimeNotice({text:'Calendar time updated.',error:false});}
      else if(result.status==='conflict'){setPendingTime({...change,conflicts:result.conflicts.map(e=>({...e,start:new Date(e.start),end:new Date(e.end)}))});}
      else if(result.status==='stale'||result.status==='not_found'){setPendingTime(null);setTimeNotice({text:'This event changed on another device or was removed. Calendar refreshed. Please try again.',error:true});}
      else throw new Error('Unexpected response');
    }catch{setPendingTime(null);setTimeNotice({text:'Could not confirm the time update. Calendar refreshed; please check the event and retry.',error:true});}
    finally{savingRef.current=false;setTimeSaving(false);}
  };
  const requestTimeChange=(event,start,end)=>{
    if(busy||savingRef.current||pendingTime||!validEvent({start,end}))return;
    if(+event.start===+start&&+event.end===+end)return;
    setTimeNotice(null);
    const change={event,start,end,conflicts:conflictingEvents({...event,start,end},displayEvents)};
    if(change.conflicts.length)setPendingTime(change);
    else commitTime(change);
  };
  const gridBusy=busy||timeSaving||Boolean(pendingTime);
  const selectEvent=e=>setSelectedId(e.id);
  const openDay=d=>{setDate(d);setView('day');};
  const newEvent=d=>{if(!busy)setCreateDate(d);};
  const closeForm=React.useCallback(()=>setCreateDate(null),[]);
  const closeDetail=React.useCallback(()=>setSelectedId(null),[]);
  const stats=useMemo(()=>periodStats(displayEvents,date,view),[displayEvents,date,view]);
  const defaultStart=()=>{const d=sameDay(date,now)?new Date(now):new Date(date.getFullYear(),date.getMonth(),date.getDate(),9,0);d.setSeconds(0,0);if(sameDay(date,now))d.setMinutes(Math.ceil(d.getMinutes()/30)*30);return d;};
  return <section className="pwc-calendar-workspace">
    <div className={'pwc-sidebar-wrap'+(showSidebar?' expanded':'')}><Sidebar date={date} view={view} onChange={d=>{setDate(d);setShowSidebar(false);}} events={displayEvents} categories={categories} now={now} hidden={hidden} toggleFilter={id=>setHidden(prev=>({...prev,[id]:!prev[id]}))} onSelect={selectEvent} learnedDays={learnedDays} membership={membership} onEditCategory={category=>setCategoryEditor({category})} showConflicts={showConflicts} setShowConflicts={setShowConflicts} busy={busy}/></div>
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
        {timeNotice&&<div className={'pwc-time-notice'+(timeNotice.error?' error':'')} role={timeNotice.error?'alert':'status'}><span>{timeNotice.text}</span><button type="button" aria-label="Dismiss time update" onClick={()=>setTimeNotice(null)}>×</button></div>}
        {view==='month'?<MonthGrid date={date} events={visibleEvents} categories={categories} now={now} onDay={openDay} onSelect={selectEvent} onCreate={newEvent} busy={gridBusy}/>:<WeekGrid date={date} view={view} events={visibleEvents} allEvents={displayEvents} categories={categories} now={now} onSelect={selectEvent} onCreate={newEvent} onDay={openDay} onRequestChange={requestTimeChange} busy={gridBusy}/>}
      </div>
    </div>
    {createDate&&<EventForm key={createDate.toISOString()} initial={createDate} onClose={closeForm} onSave={onAdd} busy={busy} categories={categories}/>}
    {categoryEditor&&<CategoryEditor key={categoryEditor.category?.id||'new'} category={categoryEditor.category} categories={categories} events={events} onClose={closeCategory} onSave={onSaveCategory} onDelete={onDeleteCategory} busy={busy}/>}
    {pendingTime&&<TimeConflictDialog change={pendingTime} onClose={closePending} onConfirm={()=>commitTime(pendingTime,pendingTime.conflicts.map(e=>e.id))} saving={timeSaving}/>}
    {selected&&<EventDetails key={selected.id} event={selected} onClose={closeDetail} onDelete={onDelete} onAssign={onAssignCategory} onRequestChange={requestTimeChange} categories={categories} busy={gridBusy}/>}
  </section>;
}
