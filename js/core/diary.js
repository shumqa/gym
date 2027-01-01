import { WORKOUT_DATA, DAY_TO_WORKOUT } from '../data/workouts.js';
import { readJSON, writeJSON, removeKey } from './storage.js';
import { clearSessionSets, loadSetEntries } from './training-log.js';
import { showToast } from './ui.js';

const PLAN = 'gym_workout_plan_v1';
const HISTORY = 'gym_history';
const ACTIVE = 'gym_session';
export const order = ['mon', 'tue', 'wed', 'thu', 'fri', 'wknd'];
export const titles = {
  mon: 'Грудь + плечи', tue: 'Ягодицы + кор', wed: 'Спина + бицепс',
  thu: 'Руки + плечи', fri: 'Ноги + кор', wknd: 'Всё тело'
};
export const nowId = () => DAY_TO_WORKOUT[new Date().getDay()];
const initial = Object.fromEntries(order.map(id => [id, WORKOUT_DATA[id].exercises]));
const isId = id => typeof id === 'string' && /^[a-zA-Z0-9._:-]{1,160}$/.test(id);
let session = null;
export const currentSession = () => session;
export const storageError = () => showToast('Не удалось сохранить данные. Проверь свободное место и доступ к хранилищу.');

export function formatTime(ms) {
  const total = Math.floor(Math.max(0, Number(ms) || 0) / 1000);
  const hh = Math.floor(total / 3600);
  const mm = String(Math.floor(total / 60) % 60).padStart(2, '0');
  return (hh ? hh + ':' : '') + mm + ':' + String(total % 60).padStart(2, '0');
}

export function loadHistory() {
  const data = readJSON(HISTORY, []);
  return Array.isArray(data) ? data.filter(row => row && order.includes(row.workoutId) && Number.isFinite(Date.parse(row.date))) : [];
}

export function saveHistory(history) {
  if (writeJSON(HISTORY, history)) return true;
  storageError();
  return false;
}

export function loadSession() {
  const plan = readJSON(PLAN);
  for (const id of order) {
    const seen = new Set();
    WORKOUT_DATA[id].exercises = Array.isArray(plan?.[id]) ? plan[id]
      .filter(ex => ex && isId(ex.id) && typeof ex.name === 'string' && ex.name.trim() &&
        !seen.has(ex.id) && seen.add(ex.id))
      .map(ex => ({
        id: ex.id, name: ex.name, sets: String(ex.sets || ''), note: String(ex.note || ''),
        primary: Array.isArray(ex.primary) ? ex.primary.map(String) : [],
        secondary: Array.isArray(ex.secondary) ? ex.secondary.map(String) : []
      })) : initial[id];
  }
  session = null;
  const data = readJSON(ACTIVE);
  if (!data || !order.includes(data.workoutId) || !Number.isFinite(data.started)) return;
  const sessionId = isId(data.sessionId) ? data.sessionId : String(data.started);
  if (loadHistory().some(h => h.sessionId === sessionId)) { removeKey(ACTIVE); return; }
  const ids = new Set(WORKOUT_DATA[data.workoutId].exercises.map(ex => ex.id));
  const checked = new Set((Array.isArray(data.checked) ? data.checked : []).filter(id => ids.has(id)));
  session = { workoutId: data.workoutId, started: data.started, sessionId, checked };
  if (data.sessionId !== sessionId) persist(session);
}

function persist(next) {
  if (!writeJSON(ACTIVE, { ...next, checked: [...next.checked] })) {
    storageError();
    return false;
  }
  session = next;
  return true;
}

export function changePlan(id, exercises) {
  const next = Object.fromEntries(order.map(key => [key, key === id ? exercises : WORKOUT_DATA[key].exercises]));
  if (!writeJSON(PLAN, next)) { storageError(); return false; }
  WORKOUT_DATA[id].exercises = exercises;
  if (session?.workoutId === id) {
    const ids = new Set(exercises.map(ex => ex.id));
    const checked = new Set([...session.checked].filter(item => ids.has(item)));
    if (checked.size !== session.checked.size) persist({ ...session, checked });
  }
  return true;
}

export function startSession(workoutId) {
  if (session || readJSON(ACTIVE)?.sessionId) {
    if (!session) loadSession();
    if (session) {
      window.switchView('today');
      showToast('Сначала заверши или отмени текущую тренировку');
      return;
    }
  }
  if (!WORKOUT_DATA[workoutId]?.exercises.length) return showToast('Сначала добавь упражнения в программу');
  const started = Date.now();
  if (persist({ started, sessionId: String(started), workoutId, checked: new Set() })) {
    window.switchView('today');
  }
}

export function setChecked(id, value) {
  if (!session || !stillActive(session.sessionId)) return false;
  const saved = readJSON(ACTIVE);
  const checked = new Set(Array.isArray(saved?.checked) ? saved.checked : session.checked);
  if (value) checked.add(id);
  else checked.delete(id);
  return persist({ ...session, checked });
}

export function activeSets() {
  return session ? loadSetEntries().filter(entry => entry.sessionId === session.sessionId) : [];
}

function stillActive(sessionId) {
  if (!session || sessionId !== session.sessionId || readJSON(ACTIVE)?.sessionId !== sessionId) {
    showToast('Текущая тренировка изменилась в другой вкладке');
    return false;
  }
  return true;
}

export function discardSession(sessionId) {
  if (!stillActive(sessionId)) return;
  if (!clearSessionSets(sessionId)) return storageError();
  removeKey(ACTIVE);
  session = null;
  window.switchView('today');
  showToast('Тренировка отменена');
}

export function finishSession(sessionId, note) {
  if (!stillActive(sessionId)) return false;
  const w = WORKOUT_DATA[session.workoutId];
  const checkedNames = w.exercises.filter(ex => session.checked.has(ex.id)).map(ex => ex.name);
  const date = new Date();
  const entry = {
    id: +date, sessionId, workoutId: w.id, workoutType: w.type, workoutLabel: w.label,
    iconClass: w.iconClass, iconText: w.iconText, date: date.toISOString(),
    elapsedMs: Math.max(0, date - session.started), doneCount: checkedNames.length,
    totalCount: w.exercises.length, checkedNames, note: note.trim()
  };
  if (!saveHistory([entry, ...loadHistory().filter(item => item.sessionId !== sessionId)])) return false;
  removeKey(ACTIVE);
  session = null;
  return true;
}
