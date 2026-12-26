import { createClient } from '@supabase/supabase-js';

const url = process.env.REACT_APP_SUPABASE_URL;
const publicKey = process.env.REACT_APP_SUPABASE_PUBLISHABLE_KEY || process.env.REACT_APP_SUPABASE_ANON_KEY;
export const supabase = url && publicKey ? createClient(url, publicKey) : null;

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
  const [eventRows, journalRows] = await Promise.all([
    allRows('planwise_events', userId, 'event_id'),
    allRows('planwise_journal', userId, 'journal_date'),
  ]);
  return {
    events: eventRows.map(row => ({ ...row.data, id: row.event_id })),
    journalEntries: journalRows.map(row => ({ ...row.data, date: row.journal_date })).reverse(),
  };
}

export async function insertEvents(userId, events) {
  if (!events.length) return;
  const rows = events.map(event => ({ user_id: userId, event_id: event.id, data: event }));
  const { error } = await requireClient().from('planwise_events').insert(rows);
  if (error) throw error;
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
