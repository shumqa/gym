import { readJSON, writeJSON } from './storage.js';

export const SETS_KEY = 'gym_sets_v1';
export const BODY_WEIGHT_KEY = 'gym_body_weight_history_v1';

function makeId(prefix) {
  return globalThis.crypto?.randomUUID?.() || [prefix, Date.now(), Math.random().toString(16).slice(2)].join('-');
}

function localDateISO(date = new Date()) {
  const d = new Date(date);
  if (!Number.isFinite(d.getTime())) return '';
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

function validDay(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && localDateISO(value + 'T12:00:00') === value;
}

function numeric(value) {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string' || !/^\d+(?:[.,]\d+)?$/.test(value.trim())) return NaN;
  return Number(value.trim().replace(',', '.'));
}

// Index a single snapshot for every exercise rendered together. Release it after
// the synchronous render so another tab or an imported backup is picked up.
let snapshot;

function journal() {
  if (snapshot) return snapshot;
  const raw = readJSON(SETS_KEY, []);
  const entries = Array.isArray(raw) ? raw.filter(item => item && typeof item === 'object'
    && typeof item.exerciseId === 'string' && item.sessionId && item.id
    && Number.isFinite(numeric(item.weightKg)) && Number.isFinite(new Date(item.date).getTime())) : [];
  const byExercise = new Map();
  for (const entry of entries) {
    if (!byExercise.has(entry.exerciseId)) byExercise.set(entry.exerciseId, []);
    byExercise.get(entry.exerciseId).push(entry);
  }
  for (const records of byExercise.values()) {
    records.sort((a, b) => String(a.date).localeCompare(String(b.date)) || Number(a.setNumber) - Number(b.setNumber));
  }
  snapshot = { entries, byExercise, raw };
  queueMicrotask(() => { snapshot = undefined; });
  return snapshot;
}

export function loadSetEntries() {
  return journal().entries.slice();
}

function saveSetEntries(entries) {
  const { raw, entries: visible } = journal();
  snapshot = undefined;
  if (!Array.isArray(raw)) return false;
  // Keep unrecognized records intact if a legacy or newer client wrote them.
  if (visible.length !== raw.length) {
    const known = new Set(visible);
    entries = entries.concat(raw.filter(item => !known.has(item)));
  }
  return writeJSON(SETS_KEY, entries);
}

function saveSet(input, editId) {
  if (!input?.exerciseId || !input.exerciseName || !input.sessionId) {
    return { ok: false, error: 'Не удалось определить упражнение или тренировку' };
  }

  const weightKg = numeric(input.weightKg);
  const timed = input.durationSec != null;
  const reps = timed ? null : numeric(input.reps);
  const durationSec = timed ? numeric(input.durationSec) : null;
  const effortType = input.effortType === 'rir' ? 'rir' : 'rpe';
  const effortValue = numeric(input.effortValue);
  if (!Number.isFinite(weightKg) || weightKg < 0 || weightKg > 1500) {
    return { ok: false, error: 'Укажи вес от 0 до 1500 кг' };
  }
  if (timed && (!Number.isInteger(durationSec) || durationSec < 1 || durationSec > 86400)) {
    return { ok: false, error: 'Укажи длительность от 1 до 86 400 секунд' };
  }
  if (!timed && (!Number.isInteger(reps) || reps < 1 || reps > 1000)) {
    return { ok: false, error: 'Укажи целое число повторений от 1 до 1000' };
  }
  if (effortType === 'rir' && (!Number.isInteger(effortValue) || effortValue < 0 || effortValue > 10)) {
    return { ok: false, error: 'Укажи целое число повторений в запасе от 0 до 10' };
  }
  if (effortType === 'rpe' && (!Number.isFinite(effortValue) || effortValue < 1 || effortValue > 10)) {
    return { ok: false, error: 'Укажи RPE от 1 до 10' };
  }

  const entries = loadSetEntries();
  const sessionId = String(input.sessionId);
  const exerciseId = String(input.exerciseId);
  const sessionSets = getSetsForExercise(exerciseId, sessionId);
  const original = editId == null ? null : sessionSets.find(item => String(item.id) === String(editId));
  if (editId != null && !original) return { ok: false, error: 'Подход уже удалён' };
  const date = original?.date ?? input.date ?? new Date().toISOString();
  const day = original?.day || localDateISO(date);
  if (!validDay(day)) return { ok: false, error: 'Проверь дату подхода' };

  // Entries created by older clients can have gaps after a deletion.
  const nextNumber = sessionSets.reduce((max, item) => Math.max(max, Number(item.setNumber) || 0), 0) + 1;
  const record = {
    ...original,
    id: original?.id || makeId('set'),
    sessionId,
    workoutId: String(input.workoutId || ''),
    exerciseId,
    exerciseName: String(input.exerciseName),
    setNumber: original?.setNumber ?? nextNumber,
    weightKg, reps, durationSec, effortType, effortValue, date, day
  };
  if (original) entries[entries.indexOf(original)] = record;
  else entries.push(record);
  const ok = saveSetEntries(entries);
  return ok ? { ok: true, record } : { ok: false, error: 'Не удалось сохранить подход в браузере' };
}

export function addSetEntry(input) {
  return saveSet(input, null);
}

export function updateSetEntry(id, input) {
  if (!id) return { ok: false, error: 'Не найден подход для изменения' };
  return saveSet(input, id);
}

export function deleteSetEntry(id) {
  const entries = loadSetEntries();
  const original = entries.find(item => String(item.id) === String(id));
  if (!original) return false;
  const remaining = getSetsForExercise(original.exerciseId, original.sessionId).filter(item => item !== original);
  const order = new Map(remaining.map((item, index) => [item, index + 1]));
  return saveSetEntries(entries.filter(item => item !== original)
    .map(item => order.has(item) ? { ...item, setNumber: order.get(item) } : item));
}

export function clearSessionSets(sessionId) {
  if (!sessionId) return true;
  const entries = loadSetEntries();
  const remaining = entries.filter(item => item.sessionId !== sessionId);
  return remaining.length === entries.length || saveSetEntries(remaining);
}

export function getSetsForExercise(exerciseId, sessionId = null) {
  const entries = journal().byExercise.get(exerciseId) || [];
  return sessionId ? entries.filter(item => item.sessionId === sessionId) : entries.slice();
}

export function getLastSet(exerciseId, excludeSessionId = null) {
  const entries = journal().byExercise.get(exerciseId) || [];
  for (let i = entries.length - 1; i >= 0; i--) {
    if (!excludeSessionId || entries[i].sessionId !== excludeSessionId) return entries[i];
  }
  return null;
}

export function getLoggedExerciseIds() {
  return [...journal().byExercise.keys()];
}

export function getExerciseLoadHistory(exerciseId) {
  const grouped = new Map();
  for (const item of getSetsForExercise(exerciseId)) {
    const date = validDay(item.day) ? item.day : localDateISO(item.date);
    const current = grouped.get(date);
    const weightKg = numeric(item.weightKg);
    if (!current || weightKg > current.weightKg || (weightKg === current.weightKg
      && (Number(item.reps) > current.reps || Number(item.durationSec) > current.durationSec))) {
      grouped.set(date, { date, weightKg, reps: Number(item.reps) || null, durationSec: Number(item.durationSec) || null });
    }
  }
  return [...grouped.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function getBodyWeightHistory() {
  const entries = readJSON(BODY_WEIGHT_KEY, []);
  return Array.isArray(entries)
    ? entries.filter(item => item && validDay(item.date) && numeric(item.weightKg) > 0).sort((a, b) => a.date.localeCompare(b.date))
    : [];
}

export function addBodyWeightEntry(weightKg, date = localDateISO()) {
  const weight = numeric(weightKg);
  if (!Number.isFinite(weight) || weight < 20 || weight > 350 || !validDay(date) || date > localTodayISO()) return false;
  const next = getBodyWeightHistory().filter(item => item.date !== date);
  next.push({ id: makeId('weight'), date, weightKg: weight, createdAt: new Date().toISOString() });
  next.sort((a, b) => a.date.localeCompare(b.date));
  return writeJSON(BODY_WEIGHT_KEY, next);
}

export function localTodayISO() {
  return localDateISO();
}
