import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CalendarWorkspace from './CalendarWorkspace';
import './CalendarWorkspace.css';
import SmartEventEntryHeader from './SmartEventEntryHeader';
import VersionLink from '../Changelog/VersionLink';
import useHabits from './useHabits';
import { HabitDialog } from './Habits';
import { journalDay } from './journalData';
import DailyJournal from './DailyJournal';
import TodayPlan from './TodayPlan';
import api from '../../Services/openAIservice';
import { isIOS, newEventId } from '../../Services/mobilePlatform';
import { loadWorkspace, insertEvents, deleteEvents, saveJournalEntry, createCategory, updateCategory, deleteCategory, changeEventCategory, rescheduleEventTime } from '../../Services/supabase';

function toCalendarEvent(event, fallbackId) {
  return {
    id: event.id || fallbackId || Date.now().toString(),
    title: event.title || 'Untitled',
    start: event.start instanceof Date ? event.start : new Date(event.start),
    end: event.end instanceof Date ? event.end : new Date(event.end),
    kind: event.kind || 'event',
    priority: event.priority || 'medium',
    location: event.location || '',
    notes: event.notes || '',
    conflict: Boolean(event.conflict),
    source: event.source || 'user',
    categoryId: event.categoryId || null,
    categoryName: event.categoryName || '',
    ...(event.habitId ? { habitId: event.habitId } : {}),
  };
}

function SmartEventEntry({ user, membership, logoutUser, isAdmin }) {
  const userId = user.id;
  const habitStore = useHabits(userId);
  const [habitDialog, setHabitDialog] = useState(null);
  const openHabits = useCallback(id => setHabitDialog({id}), []);
  const closeHabits = useCallback(() => setHabitDialog(null), []);
  const loadSequence = useRef(0);
  const [cloudReady, setCloudReady] = useState(false);
  const [cloudError, setCloudError] = useState('');
  const [syncBusy, setSyncBusy] = useState(false);
  const chatThreadRef = useRef(null);

  const [events, setEvents] = useState([]);
  const [categories, setCategories] = useState([]);
  const [journalEntries, setJournalEntries] = useState([]);
  const [inputText, setInputText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [chatHistory, setChatHistory] = useState([
    {
      sender: 'assistant',
      text: 'Tell me what is on your plate. I can plan appointments and tasks, respect deadlines, and automatically organize them into your categories.',
    },
  ]);
  const [view, setView] = useState(() => isIOS() ? 'day' : 'week');
  const [date, setDate] = useState(new Date());
  const [currentFeature, setCurrentFeature] = useState(() => new URLSearchParams(window.location.hash.slice(1)).has('oura_callback') ? 'journal' : 'calendar');
  const [chatOpen, setChatOpen] = useState(!isIOS());

  const refreshCloud = useCallback(async () => {
    const sequence = ++loadSequence.current;
    try {
      const data = await loadWorkspace(userId);
      if (loadSequence.current !== sequence) return;
      setEvents(data.events.map(event => toCalendarEvent(event)));
      setJournalEntries(data.journalEntries);
      setCategories(data.categories);
      setCloudReady(true);
      setCloudError('');
    } catch (error) {
      if (loadSequence.current !== sequence) return;
      setCloudError('Could not sync your data. Check your connection and retry.');
    }
  }, [userId]);

  const invalidateCloud = useCallback(() => { ++loadSequence.current; }, []);

  useEffect(() => {
    refreshCloud();
    const timer = window.setInterval(refreshCloud, 20000);
    window.addEventListener('focus', refreshCloud);
    return () => {
      invalidateCloud();
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshCloud);
    };
  }, [refreshCloud, invalidateCloud]);

  useEffect(() => {
    if (chatThreadRef.current) chatThreadRef.current.scrollTop = chatThreadRef.current.scrollHeight;
  }, [chatHistory, isProcessing, chatOpen]);

  const learnedDays = useMemo(
    () => new Set(journalEntries.map((entry) => entry.date).filter(Boolean)).size,
    [journalEntries]
  );

  const addEvents = async (incoming) => {
    const normalized = incoming
      .map(event => toCalendarEvent({ ...event, id: newEventId() }))
      .filter(event => !Number.isNaN(event.start.getTime()) && !Number.isNaN(event.end.getTime()));
    if (!normalized.length) return [];
    setSyncBusy(true);
    try {
      const assignments = await insertEvents(userId, normalized);
      const saved = normalized.map(event => {
        const assignment = assignments.find(row=>row.event_id===event.id);
        return {...event,categoryId:assignment?.category_id||null,categoryName:assignment?.category_name||''};
      });
      ++loadSequence.current;
      setEvents(previous => {
        const ids = new Set(previous.map(event => event.id));
        return [...previous, ...saved.filter(event => !ids.has(event.id))];
      });
      setCloudError('');
      await refreshCloud();
      return saved;
    } finally { setSyncBusy(false); }
  };

  const saveJournal = async (entry) => {
    await saveJournalEntry(userId, entry);
    ++loadSequence.current;
    setJournalEntries(previous => [entry, ...previous.filter(item => item.date !== entry.date)]
      .sort((a, b) => String(b.date).localeCompare(String(a.date))));
    await refreshCloud();
  };

  const cancelMatching = async (query) => {
    const normalized = query.toLowerCase().trim();
    if (!normalized) return 0;
    const matching = events.filter(event => event.title.toLowerCase().includes(normalized) ||
      normalized.includes(event.title.toLowerCase()));
    if (!matching.length) return 0;
    const ids = new Set(matching.map(event => event.id));
    await deleteEvents(userId, [...ids]);
    ++loadSequence.current;
    setEvents(previous => previous.filter(event => !ids.has(event.id)));
    await refreshCloud();
    return matching.length;
  };

  const handleSubmit = async () => {
    const message = inputText.trim();
    if (!message || isProcessing || syncBusy || !cloudReady) return;

    setChatHistory((previous) => [...previous, { sender: 'user', text: message }]);
    setInputText('');
    setIsProcessing(true);

    try {
      const result = await api.planRequest(message, events);

      if (result.planner_mode === 'fallback' && result.ai_error) {
        console.warn('PlanWise AI request fell back to local parsing:', result.ai_error);
      }

      if (result.action === 'cancel') {
        const count = await cancelMatching(result.cancellation_query || message);
        setChatHistory((previous) => [
          ...previous,
          {
            sender: 'assistant',
            text: count
              ? `Removed ${count} matching calendar item(s).`
              : `I could not find a calendar item matching "${result.cancellation_query || message}".`,
          },
        ]);
      } else {
        const scheduled = (result.scheduled_events || []).slice().sort(
          (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime()
        );
        const saved = await addEvents(scheduled);
        if (scheduled.length && !Number.isNaN(new Date(scheduled[0].start).getTime())) setDate(new Date(scheduled[0].start));

        const scheduleSummary = saved.length
          ? saved
              .map((item) => {
                const start = new Date(item.start);
                return `• ${item.title} — ${start.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${start.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} [${item.categoryName || 'Uncategorized'}]`;
              })
              .join('\n')
          : '';

        const extra = [
          result.conflicts?.length ? `${result.conflicts.length} conflict(s) need attention.` : '',
          result.unscheduled?.length ? `${result.unscheduled.length} item(s) could not be placed automatically.` : '',
        ].filter(Boolean).join(' ');

        setChatHistory((previous) => [
          ...previous,
          {
            sender: 'assistant',
            text: [result.assistant_message, scheduleSummary, extra].filter(Boolean).join('\n'),
          },
        ]);
      }
    } catch (error) {
      console.error('Plan request failed:', error);
      setChatHistory((previous) => [
        ...previous,
        {
          sender: 'assistant',
          text: error.response?.data?.error || 'I could not process that request. Please try again.',
        },
      ]);
    } finally {
      setIsProcessing(false);
    }
  };

  const clearAllEvents = async () => {
    if (!events.length || syncBusy || isProcessing || !window.confirm('Delete all currently loaded calendar events from your account?')) return;
    setSyncBusy(true);
    try {
      const ids = new Set(events.map(event => event.id));
      await deleteEvents(userId, [...ids]);
      ++loadSequence.current;
      setEvents(previous => previous.filter(event => !ids.has(event.id)));
      setChatHistory(previous => [...previous, { sender: 'assistant', text: 'Calendar items cleared.' }]);
      await refreshCloud();
    } catch (error) {
      setCloudError('Could not clear all items. Refresh your calendar and try again.');
      await refreshCloud();
    } finally { setSyncBusy(false); }
  };

  const deleteSingleEvent = async id => {
    setSyncBusy(true);
    try {
      await deleteEvents(userId, [id]);
      ++loadSequence.current;
      setEvents(previous => previous.filter(event => event.id !== id));
      await refreshCloud();
    } finally { setSyncBusy(false); }
  };

  const saveCategory = async (id, details) => {
    setSyncBusy(true);
    try {
      const category = id ? await updateCategory(userId, id, details) : await createCategory(userId, details);
      ++loadSequence.current;
      setCategories(prev=>[...prev.filter(c=>c.id!==category.id),category].sort((a,b)=>a.name.localeCompare(b.name)));
      await refreshCloud();
      return category;
    } finally { setSyncBusy(false); }
  };

  const removeCategory = async id => {
    setSyncBusy(true);
    try {
      await deleteCategory(userId,id);
      ++loadSequence.current;
      setCategories(prev=>prev.filter(c=>c.id!==id));
      setEvents(prev=>prev.map(e=>e.categoryId===id?{...e,categoryId:null,categoryName:''}:e));
      await refreshCloud();
    } finally { setSyncBusy(false); }
  };

  const assignCategory = async (eventId,categoryId) => {
    setSyncBusy(true);
    try {
      await changeEventCategory(userId,eventId,categoryId);
      ++loadSequence.current;
      setEvents(prev=>prev.map(e=>e.id===eventId?{...e,categoryId:categoryId||null}:e));
      await refreshCloud();
    } finally { setSyncBusy(false); }
  };

  const changeEventTime = async (event,start,end,ackIds) => {
    setSyncBusy(true);
    try {
      const result=await rescheduleEventTime(event,start,end,ackIds);
      if(result.status==='saved'){
        ++loadSequence.current;
        setEvents(prev=>prev.map(e=>e.id===event.id?{...e,start:new Date(result.start),end:new Date(result.end),conflict:result.conflicts?.length>0}:e));
      }
      await refreshCloud();
      return result;
    } catch(error) { await refreshCloud(); throw error; }
    finally {setSyncBusy(false);}
  };

  const addEventsForHabits = incoming => addEvents(incoming);
  const renderCalendar = () => (
    <main className={'pwc-layout'+(chatOpen?'':' no-chat')}>
      <CalendarWorkspace user={user} events={events} categories={categories} date={date} view={view}
        setDate={setDate} setView={setView} learnedDays={learnedDays} membership={membership}
        onShowHabits={() => openHabits(null)} chatOpen={chatOpen} toggleChat={()=>setChatOpen(open=>!open)}
        onAdd={event=>addEvents([event])} onDelete={deleteSingleEvent} onClear={clearAllEvents}
        onSaveCategory={saveCategory} onDeleteCategory={removeCategory} onAssignCategory={assignCategory} onReschedule={changeEventTime}
        busy={syncBusy||isProcessing}/>
      {chatOpen&&<aside className="pwc-chat" aria-label="AI scheduling assistant">
        <header className="pwc-chat-head"><div className="pwc-chat-avatar">✦</div><div><h2>PlanWise AI</h2><p>Your scheduling assistant</p></div><button type="button" className="pwc-icon-btn" onClick={()=>setChatOpen(false)} aria-label="Hide AI assistant">×</button></header>
        <div className="pwc-chat-scroll" ref={chatThreadRef}>
          <div className="pwc-chat-intro">{new Date().toLocaleDateString([], {month:'short',day:'numeric'})}</div>
          {chatHistory.map((message,index)=><div key={index} className={'pwc-chat-message '+message.sender}>
            {message.sender==='assistant'&&<div className="pwc-chat-avatar">✦</div>}
            <div className="pwc-chat-bubble">{message.text}</div>
          </div>)}
          {chatHistory.length===1&&!isProcessing&&<div className="pwc-suggestions">
            {['Schedule my statistics homework tomorrow for 2 hours','My essay submission deadline is Friday at 5 PM','Add lunch with friends on Friday at noon'].map(prompt=><button key={prompt} type="button" onClick={()=>setInputText(prompt)}>{prompt}</button>)}
          </div>}
          {isProcessing&&<div className="pwc-chat-message assistant" role="status" aria-label="Planning"><div className="pwc-chat-avatar">✦</div><div className="pwc-chat-bubble"><div className="pwc-thinking-dots"><span/><span/><span/></div></div></div>}
        </div>
        <div className="pwc-chat-compose"><div className="pwc-chat-input-wrap">
          <textarea rows={3} aria-label="Describe your schedule" placeholder="Describe what you need to do…" value={inputText} onChange={event=>setInputText(event.target.value)}
            onKeyDown={event=>{if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();handleSubmit();}}} disabled={isProcessing}/>
          <div className="pwc-chat-input-footer"><small>Enter to send · Shift+Enter for a new line</small><button type="button" onClick={handleSubmit} disabled={isProcessing||syncBusy||!inputText.trim()||!cloudReady} aria-label="Send plan request">↑</button></div>
        </div></div>
      </aside>}
    </main>
  );

  return (
    <div className="pwc-app">
      <SmartEventEntryHeader
        user={user}
        logoutUser={logoutUser}
        isAdmin={isAdmin}
        membership={membership}
        currentFeature={currentFeature}
        onFeatureChange={setCurrentFeature}
      />

      {(cloudError || !cloudReady) && <div className="bg-amber-50 p-3 text-sm text-amber-900">{cloudError || 'Loading your cloud calendar and journal…'} <button className="underline" onClick={refreshCloud}>Retry sync</button></div>}
      {cloudReady && currentFeature === 'calendar' && renderCalendar()}
      {cloudReady && currentFeature === 'journal' && (
        <DailyJournal key={userId} entries={journalEntries} events={events} onSave={saveJournal} />
      )}
      {cloudReady && currentFeature === 'today' && (
        <TodayPlan
          key={userId}
          events={events}
          journalEntries={journalEntries}
          onAddEvents={addEvents}
          membership={membership}
          habitStore={habitStore}
          onOpenHabits={openHabits}
        />
      )}
      {habitDialog && <HabitDialog store={habitStore} today={journalDay()} initialId={habitDialog.id} onClose={closeHabits} events={events} onAddEvents={addEventsForHabits}/>}
      <footer className="pwc-version-footer" aria-label="PlanWise version"><VersionLink newTab /></footer>
    </div>
  );
}

export default SmartEventEntry;

