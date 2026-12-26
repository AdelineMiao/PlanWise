// Browser-only, descriptive context for the user's review. Never returned to
// the planning API, written to calendar events, stored, or used as an AI input.
import {shiftDay} from './journalData';
const numeric = value => typeof value==='number' && Number.isFinite(value);
const average = values => values.length ? Math.round(values.reduce((a,b)=>a+b,0)/values.length) : null;
export function summarizeOura(days,today) {
  const current=days.find(d=>d.day===today);
  const prior=days.filter(d=>d.day>=shiftDay(today,-7)&&d.day<today);
  const lastWeek=days.filter(d=>d.day>=shiftDay(today,-6)&&d.day<=today);
  const readiness=prior.map(d=>d.readinessScore).filter(numeric);
  const sleep=prior.map(d=>d.sleepScore).filter(numeric);
  const stress=prior.map(d=>d.stressSeconds).filter(numeric);
  const workoutSessions=lastWeek.flatMap(d=>Array.isArray(d.workouts)?d.workouts:[]);
  return {current,readinessAverage:average(readiness),readinessDays:readiness.length,
    sleepAverage:average(sleep),sleepDays:sleep.length,stressAverage:average(stress),stressDays:stress.length,
    workouts:workoutSessions.length,workoutSeconds:workoutSessions.reduce((sum,w)=>sum+(numeric(w.durationSeconds)?w.durationSeconds:0),0)};
}
