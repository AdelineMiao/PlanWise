import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { LegalLinks } from './Legal/LegalPage';
import VersionLink from './Changelog/VersionLink';
import './HomePage.css';

const scenarios = [
  {name:'Study for an exam', minutes:60, label:'Study', tone:'sage'},
  {name:'Read a book', minutes:20, label:'Hobby', tone:'yellow'},
  {name:'Go for a walk', minutes:30, label:'Hobby', tone:'rose'},
  {name:'Finish a project', minutes:45, label:'Work', tone:'blue'},
];
const initialEvents = [
  {id:'meeting', title:'Team meeting', start:540, end:600, label:'Work', tone:'blue'},
  {id:'lunch', title:'Lunch with a friend', start:720, end:780, label:'Personal', tone:'rose'},
  {id:'focus', title:'Focus time', start:900, end:960, label:'Work', tone:'sage'},
];
function clock(minute) {return String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');}
export function demoSlot(events, duration) {
  for(let start=600;start+duration<=1260;start+=15) {
    if(!events.some(e=>start<e.end&&start+duration>e.start))return start;
  }
  return null;
}

function PlannerDemo() {
  const [events,setEvents]=useState(initialEvents),[selected,setSelected]=useState(scenarios[0]),[duration,setDuration]=useState(scenarios[0].minutes);
  const [message,setMessage]=useState(''),[done,setDone]=useState([]),[mode,setMode]=useState('plan'),[reflection,setReflection]=useState(''),[savedReflection,setSavedReflection]=useState('');
  const add=()=>{
    if(events.some(e=>e.title===selected.name)){setMessage('That activity is already on your demo calendar.');return;}
    const start=demoSlot(events,duration);
    if(start===null){setMessage('There’s no open time for that activity. Choose a shorter duration.');return;}
    const event={id:selected.name,title:selected.name,start,end:start+duration,label:selected.label,tone:selected.tone};
    setEvents(old=>[...old,event].sort((a,b)=>a.start-b.start));setMessage(`${selected.name} fits at ${clock(start)}–${clock(start+duration)}.`);
  };
  const reset=()=>{setEvents(initialEvents);setDone([]);setMessage('');setSelected(scenarios[0]);setDuration(scenarios[0].minutes);setMode('plan');setReflection('');setSavedReflection('');};
  const extra=events.filter(e=>!initialEvents.some(x=>x.id===e.id));
  return <div className="pw-demo" aria-label="Interactive PlanWise preview">
    <div className="pw-phone">
      <section className="pw-phone-page pw-phone-left">
        <div className="pw-phone-top"><span>PlanWise</span><button type="button" onClick={reset} className="pw-demo-reset">Reset demo</button></div>
        <div className="pw-demo-date"><span>Monday</span><h2>My day.</h2><p>{events.length} events · {done.length} completed</p></div>
        <div className="pw-demo-agenda">{events.map(e=><button type="button" key={e.id} onClick={()=>setDone(old=>old.includes(e.id)?old.filter(x=>x!==e.id):[...old,e.id])} aria-pressed={done.includes(e.id)} className={'pw-demo-event '+e.tone+(done.includes(e.id)?' complete':'')}>
          <time>{clock(e.start)}</time><div><strong>{e.title}</strong><small>{e.label} · {e.end-e.start} min</small></div><span className="pw-demo-check" aria-hidden="true">{done.includes(e.id)?'✓':'○'}</span>
        </button>)}</div>
        <div className="pw-paper-note"><span>Make space for the good stuff.</span></div>
      </section>
      <section className="pw-phone-page pw-phone-right">
        <div className="pw-phone-top"><span>Your planner</span><span className="pw-demo-indicator">Demo</span></div>
        <div role="group" aria-label="Preview sections" className="pw-demo-tabs">
          <button type="button" aria-pressed={mode==='plan'} onClick={()=>setMode('plan')}>Plan</button>
          <button type="button" aria-pressed={mode==='habits'} onClick={()=>setMode('habits')}>Habits</button>
          <button type="button" aria-pressed={mode==='journal'} onClick={()=>setMode('journal')}>Journal</button>
        </div>
        {mode==='plan' && <div className="pw-demo-content"><h3>What should we make time for?</h3><div className="pw-demo-options">{scenarios.map(s=><button type="button" key={s.name} aria-pressed={selected.name===s.name} onClick={()=>{setSelected(s);setDuration(s.minutes);setMessage('');}}>{s.name}</button>)}</div>
          <label className="pw-demo-duration">Time needed<select value={duration} onChange={e=>{setDuration(Number(e.target.value));setMessage('');}}>{[15,20,30,45,60,90].map(n=><option key={n} value={n}>{n} min</option>)}</select></label>
          <button type="button" className="pw-demo-primary" onClick={add}>Find time & add to calendar <span aria-hidden="true">→</span></button>
          <div role="status" className="pw-demo-feedback">{message||'Choose an activity to see where it fits in your day.'}</div>
        </div>}
        {mode==='habits' && <div className="pw-demo-content"><h3>A little every day.</h3><p className="pw-demo-caption">Check in after you finish a hobby.</p>{extra.filter(e=>e.label==='Hobby').length?extra.filter(e=>e.label==='Hobby').map(e=><button key={e.id} type="button" className="pw-demo-habit" aria-pressed={done.includes(e.id)} onClick={()=>setDone(old=>old.includes(e.id)?old.filter(x=>x!==e.id):[...old,e.id])}><span>{e.title}</span><span>{done.includes(e.id)?'✓ Completed':'Mark done'}</span></button>):<button className="pw-demo-habit" type="button" onClick={()=>{setSelected(scenarios[1]);setDuration(20);setMode('plan');}}>Choose a reading habit <span>→</span></button>}
        <div className="pw-demo-week">{['M','T','W','T','F','S','S'].map((d,i)=><div className={i===0&&extra.some(e=>e.label==='Hobby'&&done.includes(e.id))?'done':''} key={i}><small>{d}</small><span>{i===0&&extra.some(e=>e.label==='Hobby'&&done.includes(e.id))?'✓':'–'}</span></div>)}</div></div>}
        {mode==='journal' && <form className="pw-demo-content" onSubmit={e=>{e.preventDefault();setSavedReflection(reflection.trim());}}><h3>How did today go?</h3><textarea aria-label="Demo journal entry" value={reflection} onChange={e=>setReflection(e.target.value)} placeholder="A small win, something to remember…" rows={4} maxLength={240}/><button className="pw-demo-primary" type="submit" disabled={!reflection.trim()}>Save demo reflection</button>{savedReflection&&<div className="pw-demo-feedback" role="status">Saved in this demo: {savedReflection}</div>}</form>}
        <p className="pw-demo-privacy">Interactive preview · nothing is sent or saved to your account.</p>
      </section>
    </div>
  </div>;
}

function HomePage({user}) {
  return <div className="pw-home">
    <header className="pw-home-nav"><Link to="/" className="pw-home-brand" aria-label="PlanWise home"><span className="pw-home-brand-mark">P</span>PlanWise</Link><nav aria-label="Homepage navigation"><Link to="/changelog" className="pw-home-nav-link">Changelog</Link>{user?<Link className="pw-home-login" to="/smart-event-entry">Open workspace <span aria-hidden="true">→</span></Link>:<Link className="pw-home-login" to="/login">Login <span aria-hidden="true">→</span></Link>}</nav></header>
    <main className="pw-home-main">
      <div className="pw-home-headline"><h1>Make time for <em>what matters.</em></h1><p>Plan your day, build habits and reflect on life — in one place.</p></div>
      <PlannerDemo/>
      <div className="pw-home-cta">{user?<Link className="pw-home-primary" to="/smart-event-entry">Back to my calendar <span aria-hidden="true">→</span></Link>:<Link className="pw-home-primary" to="/create-account">Create Account <span aria-hidden="true">→</span></Link>}<Link className="pw-home-news" to="/changelog">What’s new?</Link></div>
    </main>
    <footer className="pw-legal-footer"><div className="pw-home-footer-meta"><span>© {new Date().getFullYear()} PlanWise</span><VersionLink /></div><LegalLinks/></footer>
  </div>;
}

export default HomePage;
