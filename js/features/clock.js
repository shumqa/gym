import { readJSON, writeJSON } from '../core/storage.js';
import { icon } from '../core/ui.js';

const KEY = 'gym_clock_v1';
const presets = [[30, '30 с'], [60, '1 мин'], [90, '1:30'], [120, '2 мин']];
const pad = number => String(number).padStart(2, '0');
const newTimer = (duration = 90000) => ({ duration, remaining: duration, until: 0 });
const newWatch = () => ({ elapsed: 0, started: 0, laps: [] });
const validMs = value => Number.isSafeInteger(value) && value >= 0;

let timer, watch, page, widget;
let timerJob, watchFrame, watchVisible = false;
let pendingAlert = false;
let timeError = '';
let timerLink;

function restore() {
  const saved = readJSON(KEY);
  const t = saved?.timer;
  const s = saved?.watch;
  timer = t && validMs(t.duration) && t.duration >= 1000 && t.duration < 86400000
    && validMs(t.remaining) && t.remaining <= t.duration && validMs(t.until)
    ? t : newTimer();
  watch = s && validMs(s.elapsed) && validMs(s.started) && Array.isArray(s.laps)
    && s.laps.every((lap, index, list) => validMs(lap) && (!index || lap >= list[index - 1]))
    ? s : newWatch();
}

function save() {
  if (!writeJSON(KEY, { timer, watch })) {
    window.showToast?.('Не удалось сохранить состояние таймера в браузере');
  }
}

function timeParts(seconds) {
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
}

function format(seconds) {
  const [h, m, s] = timeParts(seconds);
  return (h ? pad(h) + ':' : '') + pad(m) + ':' + pad(s);
}

function precise(ms) {
  return format(Math.floor(ms / 1000)) + '.' + pad(Math.floor(ms / 10) % 100);
}

function presetButtons() {
  return `<div class="clock-presets" role="group" aria-label="Быстрый выбор времени">
    ${presets.map(([seconds, label]) => `<button type="button" data-clock-preset="${seconds}">${label}</button>`).join('')}
  </div>`;
}

function ring(name, label) {
  return `<div class="clock-ring">
    <svg viewBox="0 0 240 240" aria-hidden="true">
      <circle cx="120" cy="120" r="115"></circle>
      <circle cx="120" cy="120" r="115" pathLength="100" stroke-dasharray="100" data-${name}-ring></circle>
    </svg>
    <div role="timer" aria-label="${label}" class="clock-digits" data-${name}-digits></div>
    <div class="clock-state" data-${name}-state></div>
  </div>`;
}

function clockPage() {
  return `<h1 class="page-title">Таймер и секундомер</h1>
    <div class="clock-grid">
      <section class="clock-card panel">
        <h2>${icon('timer', 22)} Таймер отдыха</h2>
        ${ring('timer', 'Осталось времени')}
        <div class="clock-actions">
          <button type="button" class="btn btn-outline" data-clock="reset">${icon('rotate-ccw', 18)} Сброс</button>
          <button type="button" class="btn btn-accent" data-clock="start"></button>
        </div>
        ${presetButtons()}
        <form class="clock-form">
          ${['Часы', 'Минуты', 'Секунды'].map((label, index) => `<label>${label}
            <input data-unit="${index}" type="text" inputmode="numeric" autocomplete="off" maxlength="2" placeholder="00" aria-describedby="clock-error">
          </label>`).join('')}
          <button type="submit" hidden>Старт</button>
        </form>
        <p id="clock-error" role="alert"></p>
      </section>
      <section class="clock-card panel">
        <h2>${icon('flag', 22)} Секундомер</h2>
        ${ring('watch', 'Прошло времени')}
        <div class="clock-actions">
          <button type="button" class="btn btn-outline" data-clock="lap"></button>
          <button type="button" class="btn btn-accent" data-clock="watch"></button>
        </div>
        <div class="clock-laps"></div>
      </section>
    </div>`;
}

export function mountRestTimer() {
  widget = document.getElementById('rest-timer');
  if (!widget) return;
  widget.innerHTML = `<div class="rest-top">
      <h2>${icon('timer', 21)} Таймер отдыха</h2>
      <button type="button" class="rest-expand" data-clock="open" aria-label="Открыть таймер и секундомер" title="Открыть таймер и секундомер">${icon('arrow-up-right', 20)}</button>
    </div>
    <div class="rest-center">
      <div role="timer" aria-label="Осталось времени" class="clock-digits" data-timer-digits></div>
      <button type="button" class="rest-btn" data-clock="reset" aria-label="Сбросить таймер" title="Сбросить таймер">${icon('rotate-ccw', 19)}</button>
      <button type="button" class="rest-btn rest-primary" data-clock="start"></button>
    </div>
    ${presetButtons()}`;
  widget.onclick = handleAction;
  if (page) updateTimer();
}

function updateTimer(syncFields = false) {
  const running = Boolean(timer.until);
  const finished = !running && timer.remaining === 0;
  const paused = !running && !finished && timer.remaining < timer.duration;
  const action = running ? 'Пауза' : finished ? 'Повторить' : paused ? 'Продолжить' : 'Старт';
  const symbol = icon(running ? 'pause' : 'play', 19);

  if (syncFields) {
    timeError = '';
    const values = timeParts(Math.round(timer.duration / 1000));
    for (const field of page.querySelectorAll('[data-unit]')) {
      field.value = pad(values[field.dataset.unit]);
      field.removeAttribute('aria-invalid');
    }
  }
  page.querySelector('#clock-error').textContent = timeError;
  page.querySelector('[data-timer-state]').textContent = running
    ? 'Осталось' : paused ? 'Пауза' : finished ? 'Время вышло' : 'Длительность';
  for (const field of page.querySelectorAll('[data-unit]')) field.disabled = running || paused;

  for (const root of [page, widget]) {
    if (!root) continue;
    const start = root.querySelector('[data-clock="start"]');
    start.innerHTML = root === page ? symbol + ' ' + action : symbol;
    start.setAttribute('aria-label', action);
    start.title = action;
    start.disabled = root === page && Boolean(timeError);
    root.querySelector('[data-clock="reset"]').disabled = !running && !paused && !finished && !timeError;
    for (const button of root.querySelectorAll('[data-clock-preset]')) {
      button.disabled = running || paused;
      button.setAttribute('aria-pressed', Number(button.dataset.clockPreset) * 1000 === timer.duration ? 'true' : 'false');
    }
  }
  tick();
}

// The deadline, not the number of callbacks, determines the remaining time.
// Sleep until the next visible second or the deadline when the tab is hidden.
function tick() {
  clearTimeout(timerJob);
  const left = timer.until ? Math.min(timer.duration, Math.max(0, timer.until - Date.now())) : timer.remaining;
  if (timer.until && left === 0) {
    timer.until = timer.remaining = 0;
    save();
    pendingAlert = true;
    updateTimer();
    return;
  }
  const seconds = Math.ceil(left / 1000);
  const activeRest = timer.until || (left && left < timer.duration);
  const display = format(seconds);
  if (timerLink) {
    timerLink.textContent = activeRest ? display : 'Таймер';
    timerLink.parentElement.setAttribute('aria-label', activeRest ? 'Таймер, осталось ' + display : 'Таймер');
    timerLink.classList.toggle('counting', !!activeRest);
  }
  for (const button of document.querySelectorAll('[data-quick-rest]')) {
    button.querySelector('span').textContent = (timer.until ? 'Пауза' : activeRest ? 'Продолжить' : 'Отдых') + ' · ' + (left ? display : format(timer.duration / 1000));
  }
  for (const root of [page, widget]) {
    if (!root) continue;
    const digits = root.querySelector('[data-timer-digits]');
    digits.textContent = format(seconds);
    digits.classList.toggle('clock-long', seconds >= 3600);
    digits.classList.toggle('clock-done', left === 0);
  }
  page.querySelector('[data-timer-ring]').style.strokeDashoffset = 100 * (1 - left / timer.duration);
  if (timer.until) timerJob = setTimeout(tick, document.hidden ? left : left % 1000 || 1000);
  if (pendingAlert && !document.hidden) {
    pendingAlert = false;
    window.showToast?.('Время вышло!');
    navigator.vibrate?.([180, 90, 180]);
  }
}

function editTime() {
  let duration = 0;
  timeError = '';
  for (const input of page.querySelectorAll('[data-unit]')) {
    const max = input.dataset.unit === '0' ? 23 : 59;
    const invalid = !/^\d{0,2}$/.test(input.value) || Number(input.value) > max;
    input.setAttribute('aria-invalid', String(invalid));
    if (invalid) timeError = 'Часы от 0 до 23, минуты и секунды от 0 до 59';
    duration += Number(input.value) * [3600000, 60000, 1000][input.dataset.unit];
  }
  if (!duration && !timeError) timeError = 'Укажи время хотя бы в одну секунду';
  if (!timeError) {
    timer = newTimer(duration);
    save();
  }
  updateTimer();
}

function toggleTimer() {
  if (timer.until) {
    const remaining = timer.until - Date.now();
    if (remaining <= 0) return tick();
    timer.remaining = Math.min(timer.duration, remaining);
    timer.until = 0;
  } else {
    timer.until = Date.now() + (timer.remaining || timer.duration);
  }
  save();
  updateTimer(true);
}

export function attachRestControl(button) {
  button.onclick = toggleTimer;
  tick();
}

function elapsedTime() {
  return watch.elapsed + (watch.started ? Math.max(0, Date.now() - watch.started) : 0);
}

function paintWatch() {
  const elapsed = elapsedTime();
  const digits = page.querySelector('[data-watch-digits]');
  digits.textContent = precise(elapsed);
  digits.classList.toggle('clock-long', elapsed >= 3600000);
  page.querySelector('[data-watch-ring]').style.strokeDashoffset = 100 * (1 - (elapsed % 60000) / 60000);
  const lap = watch.laps.length;
  page.querySelector('[data-watch-state]').textContent = lap
    ? `Круг ${lap + 1} · ${precise(elapsed - watch.laps[lap - 1])}`
    : watch.started ? 'Идёт отсчёт' : elapsed ? 'Пауза' : 'Время';
  if (watch.started && watchVisible && !document.hidden) watchFrame = requestAnimationFrame(paintWatch);
}

function syncWatch() {
  cancelAnimationFrame(watchFrame);
  paintWatch();
}

function updateWatch() {
  const split = page.querySelector('[data-clock="lap"]');
  split.disabled = !watch.started && !watch.elapsed && !watch.laps.length;
  split.innerHTML = watch.started ? icon('flag', 18) + ' Круг' : icon('rotate-ccw', 18) + ' Сброс';
  page.querySelector('[data-clock="watch"]').innerHTML = watch.started
    ? icon('pause', 18) + ' Пауза' : icon('play', 18) + (watch.elapsed ? ' Продолжить' : ' Старт');

  const result = page.querySelector('.clock-laps');
  const times = watch.laps.map((total, i) => total - (watch.laps[i - 1] || 0));
  const best = times.reduce((value, time) => Math.min(value, time), Infinity);
  result.innerHTML = !times.length ? '<p>Нажми «Круг» во время отсчёта, чтобы сравнить интервалы.</p>' :
    `<table><thead><tr><th>Круг</th><th>Интервал</th><th>Всего</th></tr></thead><tbody>${times.map((time, i) =>
      `<tr><th>${i + 1}</th><td class="${times.length > 1 && time === best ? 'clock-best' : ''}">${precise(time)}</td><td>${precise(watch.laps[i])}</td></tr>`).reverse().join('')}</tbody></table>`;
  syncWatch();
}

function handleAction(event) {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  if (button.dataset.clockPreset) {
    timer = newTimer(Number(button.dataset.clockPreset) * 1000);
    save();
    return updateTimer(true);
  }
  switch (button.dataset.clock) {
    case 'open':
      return window.switchView('timer');
    case 'start':
      return toggleTimer();
    case 'reset':
      timer = newTimer(timer.duration);
      save();
      return updateTimer(true);
    case 'watch':
      if (watch.started) {
        watch.elapsed = elapsedTime();
        watch.started = 0;
      } else {
        watch.started = Date.now();
      }
      break;
    case 'lap':
      if (watch.started) watch.laps.push(elapsedTime());
      else watch = newWatch();
      break;
    default:
      return;
  }
  save();
  updateWatch();
}

export function initClock() {
  timerLink = document.querySelector('#nav-timer span');
  page = document.getElementById('view-timer');
  if (!page || page.querySelector('.clock-grid')) return;
  restore();
  page.innerHTML = clockPage();
  page.addEventListener('click', handleAction);
  const form = page.querySelector('.clock-form');
  form.addEventListener('input', editTime);
  form.addEventListener('focusin', event => event.target.select?.());
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!timeError && !timer.until) toggleTimer();
  });
  document.addEventListener('visibilitychange', () => { tick(); syncWatch(); });
  window.addEventListener('pageshow', () => { tick(); syncWatch(); });
  window.addEventListener('storage', event => {
    if (event.key !== KEY && event.key !== null) return;
    restore();
    updateTimer(true);
    updateWatch();
  });
  if (typeof IntersectionObserver !== 'undefined') {
    new IntersectionObserver(([entry]) => {
      watchVisible = entry.isIntersecting;
      syncWatch();
    }).observe(page.querySelector('[data-watch-digits]'));
  } else {
    watchVisible = true;
  }
  updateTimer(true);
  updateWatch();
}
