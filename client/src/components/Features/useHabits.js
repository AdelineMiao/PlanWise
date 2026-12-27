import { useCallback, useEffect, useRef, useState } from 'react';
import { loadHabits, createHabit, archiveHabit, setHabitCheckin } from '../../Services/supabase';
import { journalDay } from './journalData';

const EMPTY = { habits: [], checkins: [] };
export default function useHabits(userId) {
  const [data, setData] = useState(EMPTY), [loading, setLoading] = useState(Boolean(userId)), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const alive = useRef(false), writing = useRef(false), revision = useRef(0);
  const reload = useCallback(async () => {
    if (!userId || writing.current) return;
    const seq = ++revision.current;
    setLoading(true); setError('');
    try { const next = await loadHabits(userId); if (alive.current && seq === revision.current) setData(next); }
    catch (error) { if (alive.current && seq === revision.current) setError(['42P01','PGRST205'].includes(error?.code) ? 'Habits are not available until the database update is complete.' : 'Could not load habits. Try again.'); }
    finally { if (alive.current && seq === revision.current) setLoading(false); }
  }, [userId]);
  useEffect(() => { alive.current = true; setData(EMPTY); reload(); return () => { alive.current = false; }; }, [reload]);
  async function mutate(operation, update) {
    if (writing.current || loading) return false;
    writing.current = true; ++revision.current; setBusy(true); setError('');
    try {
      const result = await operation();
      if (alive.current) setData(old => update(old, result));
      return true;
    } catch { if (alive.current) setError('Could not save habit changes. Check your connection and try again.'); return false; }
    finally { writing.current = false; if (alive.current) setBusy(false); }
  }
  const add = ({name, minutes}) => mutate(() => createHabit(userId, {name, minutes, startedOn: journalDay()}), (old, habit) => ({...old, habits: [...old.habits, habit]}));
  const archive = (id, archived) => mutate(() => archiveHabit(userId, id, archived), (old, habit) => ({...old, habits: old.habits.map(h => h.id === id ? habit : h)}));
  const toggle = (id, day) => {
    const habit = data.habits.find(h => h.id === id);
    if (!habit || habit.archived || day < habit.startedOn || day > journalDay()) return Promise.resolve(false);
    const completed = !data.checkins.some(c => c.habitId === id && c.day === day);
    return mutate(() => setHabitCheckin(userId, id, day, completed), old => ({...old, checkins: completed
      ? [...old.checkins.filter(c => c.habitId !== id || c.day !== day), {habitId: id, day}]
      : old.checkins.filter(c => c.habitId !== id || c.day !== day)}));
  };
  return { ...data, loading, busy, error, reload, add, archive, toggle };
}
