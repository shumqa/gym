import { getExerciseLibrary, EXERCISE_CATEGORIES } from '../data/exercise-library.js';
import { getActiveSessionContext } from './training.js';
import { renderSetLogger, initSetLog } from './set-log.js';
import { readJSON, writeJSON } from '../core/storage.js';
import { icon, equipmentImage, escapeHTML, plural } from '../core/ui.js';

const FAVORITES_KEY = 'gym_favorites_v1';
const PAGE_SIZE = 12;
const normalize = value => String(value).toLocaleLowerCase('ru').replace(/ё/g, 'е')
  .replace(/[^\p{L}\d]+/gu, ' ').trim();

let root;
let searchTerm = '';
let selectedCategory = 'all';
let onlyFavorites = false;
let favorites = new Set();
let limit = PAGE_SIZE;
let entries = [];
let session = null;
const cards = new Map();

function favoriteLabel(item) {
  return (favorites.has(item.id) ? 'Убрать из избранного' : 'Добавить в избранное') + ' «' + item.name + '»';
}

function cardFor(item) {
  if (cards.has(item.id)) return cards.get(item.id);
  const card = document.createElement('article');
  card.className = 'catalog-card';
  card.dataset.exercise = item.id;
  const muscles = item.muscles.slice(0, 4).map(escapeHTML).join(' · ');
  const addLabel = escapeHTML(`Добавить «${item.name}» в план`);
  card.innerHTML = `
    <div class="catalog-card-top">
      ${equipmentImage(item)}
      <div>
        <span class="catalog-category">${escapeHTML(item.categoryLabel)}</span>
        ${item.equipment ? `<span class="catalog-equipment">${escapeHTML(item.equipment)}</span>` : ''}
      </div>
      <button class="catalog-star" data-catalog-action="favorite" type="button" aria-pressed="${favorites.has(item.id)}"
        aria-label="${escapeHTML(favoriteLabel(item))}" title="${escapeHTML(favoriteLabel(item))}">${icon('star', 19)}</button>
    </div>
    <h2>${escapeHTML(item.name)}</h2>
    ${item.note ? `<p class="catalog-note">${escapeHTML(item.note)}</p>` : ''}
    ${muscles ? `<p class="catalog-muscles">${muscles}</p>` : ''}
    <div class="catalog-links">
      <a href="${escapeHTML(item.guideUrl)}" target="_blank" rel="noopener noreferrer" title="${escapeHTML(item.guideSource)}">${escapeHTML(item.guideLabel)} ${icon('external', 13)}</a>
      <a href="${escapeHTML(item.videoUrl)}" target="_blank" rel="noopener noreferrer" title="YouTube">${escapeHTML(item.videoLabel)} ${icon('external', 13)}</a>
      <button type="button" data-catalog-action="add" aria-label="${addLabel}">${icon('plus', 15)} В план</button>
    </div>
    ${session ? renderSetLogger(item, session.sessionId, session.workoutId, { open: false }) : ''}`;
  cards.set(item.id, card);
  return card;
}

function renderCards() {
  const words = normalize(searchTerm).split(' ').filter(Boolean);
  const list = entries.filter(({ item, index }) =>
    (!onlyFavorites || favorites.has(item.id)) &&
    (selectedCategory === 'all' || item.category === selectedCategory) &&
    words.every(word => index.includes(word))
  );
  const target = root.querySelector('#catalog-results');
  const more = root.querySelector('[data-catalog-action="more"]');
  const count = root.querySelector('#catalog-count');
  count.textContent = `${list.length} ${plural(list.length, ['упражнение', 'упражнения', 'упражнений'])}`;
  more.hidden = limit >= list.length;
  if (!more.hidden) more.textContent = 'Показать ещё ' + Math.min(PAGE_SIZE, list.length - limit);
  if (!list.length) {
    const emptyFavorites = onlyFavorites && !favorites.size;
    target.innerHTML = `<div class="catalog-empty">
      ${icon(emptyFavorites ? 'star' : 'search', 29)}
      <strong>${emptyFavorites ? 'Здесь будут избранные упражнения' : 'Ничего не найдено'}</strong>
      <span>${emptyFavorites ? 'Нажми на звезду рядом с упражнением, чтобы сохранить его.' : 'Измени запрос или выбери другую группу мышц.'}</span>
      <button data-catalog-action="reset" type="button" class="btn btn-outline">Показать все упражнения</button>
    </div>`;
    return;
  }
  target.replaceChildren(...list.slice(0, limit).map(({ item }) => cardFor(item)));
}

function filterChanged() {
  limit = PAGE_SIZE;
  renderCards();
}

function catalogAction(event) {
  const button = event.target.closest('[data-catalog-action]');
  if (!button) return;
  switch (button.dataset.catalogAction) {
    case 'reset':
      searchTerm = '';
      selectedCategory = 'all';
      onlyFavorites = false;
      root.querySelector('#catalog-search').value = '';
      root.querySelector('#catalog-category').value = 'all';
      root.querySelector('[data-catalog-action="filter"]').setAttribute('aria-pressed', 'false');
      filterChanged();
      root.querySelector('#catalog-search').focus();
      return;
    case 'more': {
      const firstNew = limit;
      limit += PAGE_SIZE;
      renderCards();
      const next = root.querySelector('#catalog-results').children[firstNew];
      next?.querySelector('.catalog-star')?.focus({ preventScroll: true });
      next?.scrollIntoView({ block: 'nearest' });
      return;
    }
    case 'filter':
      onlyFavorites = !onlyFavorites;
      button.setAttribute('aria-pressed', String(onlyFavorites));
      return filterChanged();
  }

  const id = button.closest('[data-exercise]')?.dataset.exercise;
  const item = entries.find(entry => entry.item.id === id)?.item;
  if (!item) return;
  if (button.dataset.catalogAction === 'add') return window.addToPlan(item);
  if (button.dataset.catalogAction === 'favorite') {
    const next = new Set(favorites);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    if (!writeJSON(FAVORITES_KEY, [...next])) return window.showToast?.('Не удалось сохранить избранное');
    favorites = next;
    button.setAttribute('aria-pressed', String(favorites.has(id)));
    button.setAttribute('aria-label', favoriteLabel(item));
    button.title = favoriteLabel(item);
    if (onlyFavorites) renderCards();
    window.showToast?.(favorites.has(id) ? 'Добавлено в избранное' : 'Убрано из избранного');
  }
}

export function renderCatalog() {
  if (!root) return;
  const stored = readJSON(FAVORITES_KEY, []);
  favorites = new Set(Array.isArray(stored) ? stored : []);
  cards.clear();
  session = getActiveSessionContext();
  entries = getExerciseLibrary(session?.workoutId).map(item => ({
    item, index: normalize([item.name, item.categoryLabel, item.equipment, ...item.muscles].join(' '))
  }));
  const categories = EXERCISE_CATEGORIES.filter(category => entries.some(entry => entry.item.category === category.id));
  if (!categories.some(item => item.id === selectedCategory)) selectedCategory = 'all';

  root.innerHTML = `
    <div class="catalog-heading">
      <h1 class="page-title">Каталог упражнений</h1>
      <span class="catalog-results-count" id="catalog-count" role="status" aria-live="polite"></span>
    </div>
    <div class="catalog-toolbar" role="search">
      <label class="catalog-search">
        ${icon('search', 19)}
        <input id="catalog-search" type="search" aria-label="Найти упражнение, мышцу или оборудование"
          autocomplete="off" placeholder="Упражнение, мышца или инвентарь" value="${escapeHTML(searchTerm)}">
      </label>
      <select id="catalog-category" aria-label="Группа мышц">
        <option value="all">Все группы мышц</option>
        ${categories.map(item => `<option value="${item.id}" ${selectedCategory === item.id ? 'selected' : ''}>${item.label}</option>`).join('')}
      </select>
      <button class="catalog-favorites" data-catalog-action="filter" type="button" aria-pressed="${onlyFavorites}">${icon('star', 17)} Избранное</button>
    </div>
    <div class="catalog-grid" id="catalog-results"></div>
    <button class="btn btn-outline catalog-more" type="button" data-catalog-action="more" hidden></button>
    <p class="catalog-disclaimer">Техника и справочник открываются на сайтах Muscle &amp; Strength или ACE Fitness, видео — на YouTube.</p>`;
  renderCards();
}

export function initCatalog() {
  root = document.getElementById('catalog-content');
  if (!root || root.dataset.catalogInitialized === 'true') return;
  root.dataset.catalogInitialized = 'true';
  initSetLog(root);
  root.addEventListener('click', catalogAction);
  root.addEventListener('input', event => {
    if (event.target.id !== 'catalog-search') return;
    searchTerm = event.target.value;
    filterChanged();
  });
  root.addEventListener('change', event => {
    if (event.target.id !== 'catalog-category') return;
    selectedCategory = event.target.value;
    filterChanged();
  });
}
