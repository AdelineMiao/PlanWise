import axios from 'axios';
import { supabase } from './supabase';

const API_URL = process.env.REACT_APP_API_BASE_URL || 'http://localhost:4000/api';
const http = axios.create({ timeout: 120000 });
http.interceptors.request.use(async config => {
  if (!supabase) throw new Error('Cloud authentication is not configured.');
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.access_token) throw new Error('Please sign in again.');
  config.headers.Authorization = 'Bearer ' + session.access_token;
  return config;
});

function localIso(date = new Date()) {
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60 * 1000);
  return local.toISOString().slice(0, 19);
}

function timezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'local';
  } catch (error) {
    return 'local';
  }
}

function serializeEvent(event) {
  const serialize = (value) => {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return localIso(date);
  };

  return {
    id: event.id,
    title: event.title,
    start: serialize(event.start),
    end: serialize(event.end),
    kind: event.kind || 'event',
    priority: event.priority || 'medium',
    location: event.location || '',
    notes: event.notes || '',
  };
}

const planRequest = async (text, events = []) => {
  const response = await http.post(`${API_URL}/plan-request`, {
    text,
    events: events.map(serializeEvent),
    referenceLocal: localIso(),
    timezone: timezone(),
  });

  return response.data;
};

const getDailySuggestions = async ({ events, today }) => {
  const response = await http.post(`${API_URL}/daily-suggestions`, {
    events: events.map(serializeEvent),
    today,
    referenceLocal: localIso(),
    timezone: timezone(),
  });

  return response.data;
};

const createCheckoutSession = async (plan) => {
  const response = await http.post(`${API_URL}/create-checkout-session`, { plan });
  return response.data;
};

const verifyCheckoutSession = async (sessionId) => {
  const response = await http.get(`${API_URL}/checkout-session/${sessionId}`);
  return response.data;
};

const health = async () => {
  const response = await http.get(`${API_URL}/health`);
  return response.data;
};

const getMembership = async () => (await http.get(API_URL + '/membership')).data;

const adminAccess = async () => (await http.get(API_URL + '/admin/access')).data;
const adminOverview = async () => (await http.get(API_URL + '/admin/overview')).data;
const adminUsers = async params => (await http.get(API_URL + '/admin/users', { params })).data;
const adminPayments = async page => (await http.get(API_URL + '/admin/payments', { params: { page } })).data;
const recordActivity = async () => { await http.post(API_URL + '/activity', {}); };

const ouraStatus = async () => (await http.get(API_URL + '/oura/status')).data;
const ouraConnect = async () => (await http.post(API_URL + '/oura/connect', {})).data;
const ouraComplete = async (code,state) => (await http.post(API_URL + '/oura/complete', {code,state})).data;
const ouraDaily = async (start,end) => (await http.get(API_URL + '/oura/daily', {params:{start,end}})).data;
const ouraDisconnect = async () => (await http.delete(API_URL + '/oura/disconnect')).data;
const getPlanningProfile = async () => (await http.get(API_URL + '/planning-profile')).data;
const savePlanningProfile = async (profile) => (await http.put(API_URL + '/planning-profile', profile)).data;
const deletePlanningProfile = async () => (await http.delete(API_URL + '/planning-profile')).data;
const journalReflect = async (messages) => (await http.post(API_URL + '/journal/reflect', {messages})).data;

const api = {
  ouraStatus, ouraConnect, ouraComplete, ouraDaily, ouraDisconnect, journalReflect, getPlanningProfile, savePlanningProfile, deletePlanningProfile,
  adminAccess, adminOverview, adminUsers, adminPayments, recordActivity,
  getMembership,
  planRequest,
  getDailySuggestions,
  createCheckoutSession,
  verifyCheckoutSession,
  health,
};

export default api;

