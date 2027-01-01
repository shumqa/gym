import { readJSON, writeJSON } from '../core/storage.js';
import {
  addBodyWeightEntry, getBodyWeightHistory, loadSetEntries, localTodayISO, BODY_WEIGHT_KEY
} from '../core/training-log.js';
import { icon, escapeHTML, plural, confirmDialog } from '../core/ui.js';
import { WORKOUT_DATA } from '../data/workouts.js';
import { initAchievements, renderAchievementsSection, openRecordEditor, isCalendarDay } from './achievements.js';

export { openRecordEditor };

const PROFILE_KEY = 'gym_profile_v1';
const numberFormat = new Intl.NumberFormat('ru', { maximumFractionDigits: 2 });
const shortDate = new Intl.DateTimeFormat('ru', {day: 'numeric', month: 'short'});
const longDate = new Intl.DateTimeFormat('ru', {day: 'numeric', month: 'short', year: 'numeric'});
const fmt = value => numberFormat.format(value);
const labelDate = (day, year = false) => (year ? longDate : shortDate).format(new Date(day + 'T12:00:00'));
const units = {weightKg: 'кг', reps: 'повт.', durationSec: 'с'};
let selectedId = '';
let selectedMetric = '';
let progressPageRoot;

// Data points are spaced by calendar day, including gaps between sessions.
// A table provides the actual values for touch and keyboard users.
function chart(points, key, title, mode) {
  const unit = units[key];
  const first = points[0];
  const latest = points.at(-1);
  const delta = latest[key] - first[key];
  const change = points.length > 1
    ? `<span class="chart-delta">${delta > 0 ? '+' : ''}${fmt(delta)} ${unit} с ${labelDate(first.date, true)}</span>`
    : '<span class="chart-delta">Первая запись</span>';
  const dates = points.map(p => Date.parse(p.date));
  const values = points.map(p => Number(p[key]));
  const min = values.reduce((a, b) => Math.min(a, b));
  const max = values.reduce((a, b) => Math.max(a, b));
  const range = max - min;
  const xy = values.map((value, i) => {
    const x = points.length === 1 ? 230 : 8 + 444 * (dates[i] - dates[0]) / (dates.at(-1) - dates[0]);
    const y = range ? 118 - 104 * (value - min) / range : 66;
    return [x.toFixed(2), y.toFixed(2)];
  });
  const path = xy.map(([x, y]) => x + ',' + y).join(' ');
  const dots = xy.map(([x, y], i) => {
    if (xy.length > 65 && i > 0 && i < xy.length - 1) return '';
    return `<circle cx="${x}" cy="${y}" r="${i === xy.length - 1 ? 5 : 3.5}"><title>${labelDate(points[i].date, true)} · ${fmt(values[i])} ${unit}</title></circle>`;
  }).join('');
  const graph = points.length > 1 ? `<div class="chart-plot">
    <div><span>${fmt(max)}</span>${range ? `<span>${fmt(min)}</span>` : ''}</div>
    <svg viewBox="0 0 460 132" role="img" aria-label="${escapeHTML(title)}. От ${fmt(min)} до ${fmt(max)} ${unit}">
      <defs><linearGradient id="chart-${mode}" x2="0" y2="1">
        <stop stop-color="currentColor" stop-opacity=".2"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/>
      </linearGradient></defs>
      <path d="M8 14H452 M8 66H452 M8 118H452" stroke="var(--border)" stroke-dasharray="4 5"/>
      <polygon points="8,132 ${path} 452,132" fill="url(#chart-${mode})"/>
      <polyline points="${path}" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="3"/>
      ${dots}
    </svg>
    <footer><span>${labelDate(first.date)}</span><span>${labelDate(latest.date)}</span></footer>
  </div>` : `<p class="chart-day">Следующая запись за другой день появится на графике.</p>`;
  const count = points.length;
  const rows = [...points].reverse().map(point => {
    const additional = key !== 'weightKg' ? (point.weightKg ? ` · ${fmt(point.weightKg)} кг` : '') :
      point.durationSec ? ` · ${Number(point.durationSec)} с` : point.reps ? ` × ${Number(point.reps)}` : '';
    const action = mode === 'body' ? `<button class="pr-action" type="button" aria-label="Изменить измерение за ${labelDate(point.date, true)}" data-measurement="${point.date}" data-value="${Number(point.weightKg)}">${icon('edit', 16)}</button>
      <button class="pr-action remove" type="button" aria-label="Удалить измерение за ${labelDate(point.date, true)}" data-remove-measurement="${point.date}">${icon('trash', 16)}</button>` :
      point.reps ? `<button class="pr-action" type="button" title="Записать в рекорды" aria-label="Записать в рекорды результат за ${labelDate(point.date, true)}" data-result="${point.date}" data-kg="${Number(point.weightKg)}" data-reps="${Number(point.reps)}">${icon('trophy', 17)}</button>` : '';
    return `<li><span>${labelDate(point.date, true)}</span><strong>${fmt(point[key])} ${unit}${additional}</strong>${action}</li>`;
  }).join('');
  return `<div class="chart-figure"><strong>${fmt(latest[key])} ${unit}</strong><span>${labelDate(latest.date, true)}</span></div>
    ${change}${graph}
    <details class="chart-details"><summary>История · ${count} ${plural(count, ['запись', 'записи', 'записей'])}</summary><ul>${rows}</ul></details>`;
}

function loadGroups() {
  const names = new Map();
  for (const workout of Object.values(WORKOUT_DATA)) {
    for (const exercise of workout.exercises) names.set(exercise.id, exercise.name);
  }
  const groups = new Map();
  for (const set of loadSetEntries()) {
    if (!set.exerciseId || !Number.isFinite(Number(set.weightKg))) continue;
    const day = set.day || String(set.date || '').slice(0, 10);
    if (!isCalendarDay(day)) continue;
    const id = String(set.exerciseId);
    if (!groups.has(id)) groups.set(id, {id, sets: []});
    const group = groups.get(id);
    // Retain results even when the exercise was removed from the current plan.
    group.name = names.get(id) || set.exerciseName || 'Упражнение из истории';
    group.sets.push({...set, date: day});
  }
  return groups;
}

export function renderExerciseLoadChart(exerciseId, groups = loadGroups()) {
  const group = groups.get(exerciseId);
  if (!group) return `<div class="chart-empty">${icon('chart', 32)}<strong>Нет записанных подходов</strong><p>Запиши подход во время тренировки. Здесь появятся твои лучшие результаты по дням.</p></div>`;
  const keys = Object.keys(units).filter(key => group.sets.some(set => Number(set[key]) > 0));
  if (!keys.length) return '<p class="chart-day">Нет данных для сравнения</p>';
  if (!keys.includes(selectedMetric)) selectedMetric = keys[0];
  const key = selectedMetric;
  const days = new Map();
  for (const set of group.sets) {
    if (set[key] == null) continue;
    const prev = days.get(set.date);
    const secondary = key === 'weightKg' ? (set.durationSec ? 'durationSec' : 'reps') : 'weightKg';
    if (!prev || Number(set[key]) > Number(prev[key]) ||
        (Number(set[key]) === Number(prev[key]) && Number(set[secondary]) > Number(prev[secondary]))) {
      days.set(set.date, set);
    }
  }
  const points = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  const labels = {weightKg: 'Вес', reps: 'Повторы', durationSec: 'Время'};
  const picker = keys.length > 1 ? `<div class="chart-picker" role="group" aria-label="Показатель">${keys.map(k =>
    `<button type="button" data-chart-key="${k}" aria-pressed="${key === k}">${labels[k]}</button>`).join('')}</div>` : '';
  return picker + chart(points, key, labels[key] + ' · ' + group.name, 'exercise');
}

export function renderProgressSection() {
  const profile = readJSON(PROFILE_KEY, {}) || {};
  const weightsByDay = new Map();
  for (const entry of getBodyWeightHistory()) {
    if (isCalendarDay(entry.date) && Number.isFinite(Number(entry.weightKg))) weightsByDay.set(entry.date, entry);
  }
  const weights = [...weightsByDay.values()];
  const groups = loadGroups();
  if (!groups.has(selectedId)) {
    selectedId = groups.keys().next().value || '';
    selectedMetric = '';
  }
  const options = [...groups.values()].sort((a, b) => String(a.name).localeCompare(String(b.name), 'ru'))
    .map(g => `<option value="${escapeHTML(g.id)}" ${selectedId === g.id ? 'selected' : ''}>${escapeHTML(g.name)}</option>`).join('');
  return `<section class="progress-chart-grid">
    <article class="panel pr-panel">
      <h2>Рабочие веса</h2><p class="chart-day">Максимальный результат за день</p>
      ${groups.size ? `<select id="load-exercise-select" aria-label="Упражнение">${options}</select>` : ''}
      <div id="load-progress-chart">${renderExerciseLoadChart(selectedId, groups)}</div>
    </article>
    <article class="panel pr-panel">
      <h2>Вес тела</h2><p class="chart-day">Измерения по датам</p>
      ${weights.length ? chart(weights, 'weightKg', 'Вес тела', 'body') : ''}
      <form id="bodyweight-form" class="bodyweight-form">
        <label>Вес, кг<input type="number" inputmode="decimal" name="weightKg" min="20" max="350" step="0.1" required placeholder="75" value="${escapeHTML(profile.weightKg ?? '')}"></label>
        <label>Дата<input type="date" name="date" required max="${localTodayISO()}" value="${localTodayISO()}"></label>
        <button class="btn btn-outline" type="submit">${icon('plus', 17)} Сохранить измерение</button>
      </form>
      <p class="chart-day">Запись заменит измерение за выбранную дату. Сегодняшний вес обновится и в профиле.</p>
    </article>
  </section>`;
}

export function initProgress(root, onChanged) {
  if (!root || root.dataset.progressInitialized === 'true') return;
  root.dataset.progressInitialized = 'true';

  root.addEventListener('submit', event => {
    if (event.target.id !== 'bodyweight-form') return;
    event.preventDefault();
    const data = new FormData(event.target);
    const weightKg = Number(data.get('weightKg'));
    const date = data.get('date');
    if (!isCalendarDay(date) || date > localTodayISO()) return window.showToast?.('Проверь дату измерения');
    if (!addBodyWeightEntry(weightKg, date)) return window.showToast?.('Не удалось сохранить измерение');
    const profile = readJSON(PROFILE_KEY, {});
    const synced = date !== localTodayISO() || writeJSON(PROFILE_KEY, {...profile, weightKg, updatedAt: new Date().toISOString()});
    window.showToast?.(synced ? 'Измерение сохранено' : 'Измерение записано, но профиль не обновился');
    onChanged?.();
  });

  function refreshChart() {
    root.querySelector('#load-progress-chart').innerHTML = renderExerciseLoadChart(selectedId);
  }

  root.addEventListener('change', event => {
    if (event.target.id !== 'load-exercise-select') return;
    selectedId = event.target.value;
    selectedMetric = '';
    refreshChart();
  });

  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const {measurement, removeMeasurement, value, chartKey, result, kg, reps} = button.dataset;
    if (measurement) {
      const fields = root.querySelector('#bodyweight-form').elements;
      fields.date.value = measurement;
      fields.weightKg.value = value;
      fields.weightKg.focus();
      fields.weightKg.select();
    } else if (removeMeasurement) {
      const description = `Запись за ${labelDate(removeMeasurement, true)} исчезнет с графика. Вес в профиле останется прежним.`;
      confirmDialog('Удалить измерение?', description, 'Удалить', () => {
        const remaining = getBodyWeightHistory().filter(entry => entry.date !== removeMeasurement);
        if (!writeJSON(BODY_WEIGHT_KEY, remaining)) return window.showToast?.('Не удалось удалить измерение');
        onChanged?.();
        window.showToast?.('Измерение удалено');
      }, true);
    } else if (chartKey) {
      selectedMetric = chartKey;
      refreshChart();
      root.querySelector('.chart-picker [aria-pressed="true"]')?.focus({preventScroll: true});
    } else if (result) {
      const select = root.querySelector('#load-exercise-select');
      openRecordEditor({exercise: select.selectedOptions[0].textContent, date: result, weight: kg, reps});
    }
  });
}

export function renderProgressPage() {
  if (!progressPageRoot) return;
  if (!progressPageRoot.dataset.migrated) {
    const profile = readJSON(PROFILE_KEY, {});
    // An empty array indicates the user intentionally removed the last entry.
    if (profile?.weightKg && readJSON(BODY_WEIGHT_KEY) === null) {
      const date = typeof profile.updatedAt === 'string' ? profile.updatedAt.slice(0, 10) : '';
      addBodyWeightEntry(profile.weightKg, isCalendarDay(date) && date <= localTodayISO() ? date : localTodayISO());
    }
    progressPageRoot.dataset.migrated = 'true';
  }
  progressPageRoot.innerHTML = `<h1 class="page-title">Прогресс</h1>${renderAchievementsSection()}${renderProgressSection()}`;
}

export function initProgressPage() {
  progressPageRoot = document.getElementById('progress-content');
  if (!progressPageRoot || progressPageRoot.dataset.pageInitialized) return;
  progressPageRoot.dataset.pageInitialized = 'true';
  initProgress(progressPageRoot, renderProgressPage);
  initAchievements(progressPageRoot, () => {
    // Keep an unfinished measurement intact when adding or editing a record.
    const records = progressPageRoot.querySelector('.pr-panel');
    if (records) records.outerHTML = renderAchievementsSection();
  });
}
