import { icon, showToast } from '../core/ui.js';

function applyTheme(theme) {
  const light = theme === 'light';
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  const trigger = document.getElementById('theme-toggle');
  trigger.innerHTML = icon(light ? 'moon' : 'sun', 21);
  trigger.title = light ? 'Включить тёмную тему' : 'Включить светлую тему';
  trigger.setAttribute('aria-label', trigger.title);
  document.querySelector('meta[name=theme-color]').content = light ? '#f5f6f7' : '#0d0e10';
}

export function initTheme() {
  applyTheme(document.documentElement.dataset.theme);
  document.getElementById('theme-toggle').onclick = () => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.classList.add('theme-changing');
    applyTheme(next);
    requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove('theme-changing')));
    try { localStorage.setItem('gym_theme', next); } catch { showToast('Не удалось сохранить тему'); }
  };
}
