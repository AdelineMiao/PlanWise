import { createClient } from '@supabase/supabase-js';
import { authOptions } from './mobilePlatform';

const url = process.env.REACT_APP_SUPABASE_URL;
const publicKey = process.env.REACT_APP_SUPABASE_PUBLISHABLE_KEY || process.env.REACT_APP_SUPABASE_ANON_KEY;
export const supabase = url && publicKey ? createClient(url, publicKey, authOptions()) : null;

function requireClient() {
  if (!supabase) throw new Error('Cloud authentication has not been configured.');
  return supabase;
}

async function allRows(table, userId, order) {
  const client = requireClient();
  const rows = [];
  for (let start = 0;; start += 500) {
    const { data, error } = await client.from(table).select('*')
      .eq('user_id', userId).order(order, { ascending: true }).range(start, start + 499);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 500) return rows;
  }
}

export async function loadWorkspace(userId) {
  const [eventRows, journalRows, categoryRows] = await Promise.all([
    allRows('planwise_events', userId, 'event_id'),
    allRows('planwise_journal', userId, 'journal_date'),
    allRows('planwise_categories', userId, 'category_id'),
  ]);
  return {
    events: eventRows.map(row => ({ ...row.data, id: row.event_id, categoryId: row.category_id || null })),
    categories: categoryRows.map(row => ({id:row.category_id,name:row.name,color:row.color})).sort((a,b)=>a.name.localeCompare(b.name)),
    journalEntries: journalRows.map(row => ({ ...row.data, date: row.journal_date })).reverse(),
  };
}

export async function insertEvents(userId, events) {
  if (!events.length) return [];
  // RPC derives the actual account from auth.uid() and writes categories/events
  // atomically. userId is retained in the public signature for callers.
  const { data, error } = await requireClient().rpc('planwise_insert_categorized_events',{p_events:events});
  if (error) throw error;
  return data || [];
}

function categoryName(value) {
  const name=String(value||'').normalize('NFKC').trim().replace(/\s+/g,' ');
  if(!name||name.length>40||/^(uncategorized|未分类)$/i.test(name))throw new Error('Enter a unique category name of 1–40 characters.');
  return name;
}
function categoryColor(value) {
  if(!/^#[0-9a-f]{6}$/i.test(value||''))throw new Error('Choose a valid category color.');
  return value;
}
function categoryResult(row) { return {id:row.category_id,name:row.name,color:row.color}; }
export async function createCategory(userId,category) {
  const {data,error}=await requireClient().from('planwise_categories').insert({
    user_id:userId,name:categoryName(category.name),color:categoryColor(category.color),
  }).select('category_id,name,color').single();
  if(error)throw error;
  return categoryResult(data);
}
export async function updateCategory(userId,id,category) {
  const {data,error}=await requireClient().from('planwise_categories').update({
    name:categoryName(category.name),color:categoryColor(category.color),
  }).eq('user_id',userId).eq('category_id',id).select('category_id,name,color').single();
  if(error)throw error;
  return categoryResult(data);
}
export async function deleteCategory(userId,id) {
  const {error}=await requireClient().from('planwise_categories').delete()
    .eq('user_id',userId).eq('category_id',id).select('category_id').single();
  if(error)throw error;
}
export async function changeEventCategory(userId,eventId,categoryId) {
  const {error}=await requireClient().from('planwise_events').update({
    category_id:categoryId||null,updated_at:new Date().toISOString(),
  }).eq('user_id',userId).eq('event_id',eventId).select('event_id').single();
  if(error)throw error;
}

export async function deleteEvents(userId, eventIds) {
  const client = requireClient();
  for (let i = 0; i < eventIds.length; i += 100) {
    const { error } = await client.from('planwise_events').delete()
      .eq('user_id', userId).in('event_id', eventIds.slice(i, i + 100));
    if (error) throw error;
  }
}

export async function saveJournalEntry(userId, entry) {
  const { error } = await requireClient().from('planwise_journal').upsert({
    user_id: userId,
    journal_date: entry.date,
    data: entry,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'user_id,journal_date' });
  if (error) throw error;
}

export async function rescheduleEventTime(event,start,end,ackIds=[]) {
  const {data,error}=await requireClient().rpc('planwise_reschedule_event',{
    p_event_id:event.id,p_expected_start:event.start.toISOString(),p_expected_end:event.end.toISOString(),
    p_start:start.toISOString(),p_end:end.toISOString(),p_acknowledged_conflict_ids:ackIds,
  });
  if(error)throw error;
  return data;
}

// Habits are loaded separately so a missing migration never blocks the calendar.
function habitResult(row) {
  return { id: row.habit_id, name: row.name, minutes: row.minutes, startedOn: row.started_on, archived: row.archived };
}
export async function loadHabits(userId) {
  const [habits, checkins] = await Promise.all([
    allRows('planwise_habits', userId, 'habit_id'),
    // Include a unique secondary key so page boundaries are deterministic.
    (async () => {
      const result = [];
      for (let start = 0;; start += 500) {
        const { data, error } = await requireClient().from('planwise_habit_checkins').select('habit_id,day')
          .eq('user_id', userId).order('habit_id').order('day').range(start, start + 499);
        if (error) throw error;
        result.push(...data);
        if (data.length < 500) return result;
      }
    })(),
  ]);
  return { habits: habits.map(habitResult), checkins: checkins.map(row => ({ habitId: row.habit_id, day: row.day })) };
}
export async function createHabit(userId, { name, minutes, startedOn }) {
  const clean = String(name || '').trim().replace(/\s+/g, ' ');
  if (!clean || clean.length > 60 || !Number.isInteger(minutes) || minutes < 5 || minutes > 120) throw new Error('Enter a habit and 5–120 minutes.');
  const { data, error } = await requireClient().from('planwise_habits').insert({
    user_id: userId, name: clean, minutes, started_on: startedOn,
  }).select('*').single();
  if (error) throw error;
  return habitResult(data);
}
export async function archiveHabit(userId, id, archived) {
  const { data, error } = await requireClient().from('planwise_habits').update({ archived })
    .eq('user_id', userId).eq('habit_id', id).select('*').single();
  if (error) throw error;
  return habitResult(data);
}
export async function setHabitCheckin(userId, id, day, completed) {
  const table = requireClient().from('planwise_habit_checkins');
  const result = completed
    ? await table.upsert({ user_id: userId, habit_id: id, day }, { onConflict: 'user_id,habit_id,day', ignoreDuplicates: true })
    : await table.delete().eq('user_id', userId).eq('habit_id', id).eq('day', day);
  if (result.error) throw result.error;
}
