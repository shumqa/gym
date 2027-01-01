import { WORKOUT_DATA } from './workouts.js';

const MUSCLE_AND_STRENGTH = 'https://www.muscleandstrength.com/exercises';

// Existing guides belong only to the corresponding original exercise.
const RESOURCE_BY_ID = {
  mon1: { guide: 'https://www.muscleandstrength.com/exercises/barbell-bench-press.html', source: 'Muscle & Strength' },
  mon2: { guide: 'https://www.muscleandstrength.com/exercises/incline-dumbbell-bench-press.html', source: 'Muscle & Strength' },
  mon3: { guide: 'https://www.muscleandstrength.com/exercises/dumbbell-flys.html', source: 'Muscle & Strength' },
  mon5: { guide: 'https://www.muscleandstrength.com/exercises/dumbbell-lateral-raise.html', source: 'Muscle & Strength', video: 'https://www.youtube.com/watch?v=4hTUCDUQaNA' },
  mon6: { guide: 'https://www.muscleandstrength.com/exercises/tricep-extension.html', source: 'Muscle & Strength' },
  wed1: { guide: 'https://www.muscleandstrength.com/exercises/lat-pull-down.html', source: 'Muscle & Strength' },
  wed2: { guide: 'https://www.muscleandstrength.com/exercises/bent-over-barbell-row.html', source: 'Muscle & Strength' },
  wed3: { guide: 'https://www.muscleandstrength.com/exercises/one-arm-dumbbell-row.html', source: 'Muscle & Strength' },
  wed4: { guide: 'https://www.muscleandstrength.com/exercises/seated-row.html', source: 'Muscle & Strength' },
  wed7: { guide: 'https://www.muscleandstrength.com/exercises/standing-hammer-curl.html', source: 'Muscle & Strength' },
  fri1: { guide: 'https://www.muscleandstrength.com/exercises/squat.html', source: 'Muscle & Strength' },
  fri3: { guide: 'https://www.acefitness.org/continuing-education/certified/may-2025/8865/the-ace-do-it-better-series-the-romanian-deadlift/', source: 'ACE Fitness', video: 'https://www.youtube.com/watch?v=tsyQHhrCJvY' },
  fri5: { guide: 'https://www.muscleandstrength.com/exercises/leg-curl.html', source: 'Muscle & Strength' },
  tue2: { guide: 'https://www.muscleandstrength.com/exercises/barbell-hip-thrust', source: 'Muscle & Strength' },
  tue3: { guide: 'https://www.muscleandstrength.com/exercises/leg-extension.html', source: 'Muscle & Strength' },
  thu6: { guide: 'https://www.muscleandstrength.com/exercises/wide-grip-upright-rows.html', source: 'Muscle & Strength' },
  extra_db_bench: { guide: 'https://www.muscleandstrength.com/exercises/dumbbell-bench-press.html', source: 'Muscle & Strength' },
  extra_db_row: { guide: 'https://www.muscleandstrength.com/exercises/bent-over-dumbbell-row.html', source: 'Muscle & Strength' },
  extra_db_pullover: { guide: 'https://www.muscleandstrength.com/exercises/dumbbell-pullover.html', source: 'Muscle & Strength' },
  extra_military_press: { guide: 'https://www.muscleandstrength.com/exercises/military-press.html', source: 'Muscle & Strength' },
  extra_arnold_press: { guide: 'https://www.muscleandstrength.com/exercises/seated-arnold-press.html', source: 'Muscle & Strength' },
  extra_db_deadlift: { guide: 'https://www.muscleandstrength.com/exercises/dumbbell-deadlift.html', source: 'Muscle & Strength' },
  extra_stiff_deadlift: { guide: 'https://www.muscleandstrength.com/exercises/stiff-leg-deadlift-aka-romanian-deadlift.html', source: 'Muscle & Strength' }
};

// Additional commonly used gym movements. These are catalogue/log options and
// do not silently change the user's prescribed weekly workout plan.
const EXTRA_EXERCISES = [
  { id: 'extra_db_bench', name: 'Жим гантелей лёжа', category: 'chest', muscles: ['Большая грудная', 'Передняя дельта', 'Трицепс'], equipment: 'Гантели', note: 'Держи запястья над локтями и плавно опускай гантели.' },
  { id: 'extra_cable_crossover', name: 'Сведение рук в кроссовере', category: 'chest', muscles: ['Большая грудная', 'Передняя дельта'], equipment: 'Кроссовер', note: 'Своди руки перед корпусом без рывка и не превращай движение в жим.' },
  { id: 'extra_pushups', name: 'Отжимания от пола', category: 'chest', muscles: ['Грудные', 'Трицепс', 'Передняя дельта', 'Кор'], equipment: 'Собственный вес', note: 'Сохраняй прямую линию корпуса, опускайся подконтрольно и не проваливай поясницу.' },
  { id: 'extra_dips', name: 'Отжимания на брусьях', category: 'chest', muscles: ['Грудные', 'Трицепс', 'Передняя дельта'], equipment: 'Брусья', note: 'Выбери комфортную для плеч глубину. При необходимости используй гравитрон.' },
  { id: 'extra_db_pullover', name: 'Пуловер с гантелью', category: 'chest', muscles: ['Грудные', 'Широчайшие', 'Передняя зубчатая'], equipment: 'Гантель и скамья', note: 'Опускай вес в комфортной амплитуде, сохраняя лёгкий сгиб локтей и стабильный корпус.' },
  { id: 'extra_military_press', name: 'Жим штанги стоя (армейский жим)', category: 'shoulders', muscles: ['Передняя дельта', 'Средняя дельта', 'Трицепс', 'Кор'], equipment: 'Штанга', note: 'Напряги ягодицы и пресс, не переразгибай поясницу и веди гриф близко к лицу.' },
  { id: 'extra_arnold_press', name: 'Жим Арнольда сидя', category: 'shoulders', muscles: ['Передняя дельта', 'Средняя дельта', 'Трицепс'], equipment: 'Гантели', note: 'Выполняй поворот предплечий плавно, без боли и чрезмерной амплитуды в плечах.' },
  { id: 'extra_face_pull', name: 'Тяга каната к лицу (Face Pull)', category: 'shoulders', muscles: ['Задняя дельта', 'Ромбовидные', 'Средняя трапеция'], equipment: 'Верхний блок', note: 'Тяни канат к лицу и разводи кисти. Сохраняй поясницу неподвижной.' },
  { id: 'extra_reverse_cable_fly', name: 'Обратные махи в кроссовере', category: 'shoulders', muscles: ['Задняя дельта', 'Ромбовидные'], equipment: 'Кроссовер', note: 'Работай с небольшим весом и контролируй движение лопаток.' },
  { id: 'extra_db_row', name: 'Тяга гантелей в наклоне', category: 'back', muscles: ['Широчайшие', 'Ромбовидные', 'Задняя дельта', 'Бицепс'], equipment: 'Гантели', note: 'Держи позвоночник нейтрально и тяни локти к тазу без раскачивания.' },
  { id: 'extra_tbar_row', name: 'Тяга Т-грифа', category: 'back', muscles: ['Широчайшие', 'Трапеция', 'Ромбовидные', 'Бицепс'], equipment: 'Т-гриф', note: 'Сохраняй жёсткий корпус и тяни рукоять к нижней части груди или животу.' },
  { id: 'extra_chinups', name: 'Подтягивания обратным хватом', category: 'back', muscles: ['Широчайшие', 'Бицепс', 'Большая круглая'], equipment: 'Турник', note: 'Начинай движение сведением лопаток и избегай раскачивания.' },
  { id: 'extra_deadlift', name: 'Становая тяга классическая', category: 'legs', muscles: ['Ягодицы', 'Бицепс бедра', 'Разгибатели спины', 'Трапеция'], equipment: 'Штанга', note: 'Зафиксируй корпус и веди гриф близко к голеням. Сохраняй нейтральное положение спины.' },
  { id: 'extra_db_deadlift', name: 'Становая тяга с гантелями', category: 'legs', muscles: ['Ягодицы', 'Бицепс бедра', 'Разгибатели спины'], equipment: 'Гантели', note: 'Отводи таз назад, веди гантели вдоль ног и сохраняй нейтральное положение позвоночника.' },
  { id: 'extra_stiff_deadlift', name: 'Тяга на прямых ногах', category: 'legs', muscles: ['Бицепс бедра', 'Ягодицы', 'Разгибатели спины'], equipment: 'Штанга', note: 'Слегка согни колени. Отводи таз назад и сохраняй спину прямой.' },
  { id: 'extra_goblet_squat', name: 'Гоблет-приседания', category: 'legs', muscles: ['Квадрицепс', 'Ягодицы', 'Кор'], equipment: 'Гантель или гиря', note: 'Держи снаряд у груди, сохраняй опору всей стопой и контролируй колени.' },
  { id: 'extra_bulgarian_split', name: 'Болгарские сплит-приседания', category: 'legs', muscles: ['Квадрицепс', 'Ягодицы', 'Бицепс бедра'], equipment: 'Гантели / собственный вес', note: 'Подбери удобную длину шага и опускайся плавно, удерживая баланс.' },
  { id: 'extra_barbell_curl', name: 'Сгибания рук со штангой', category: 'arms', muscles: ['Бицепс', 'Брахиалис', 'Предплечья'], equipment: 'Штанга', note: 'Удерживай локти около корпуса и не помогай себе раскачиванием туловища.' },
  { id: 'extra_preacher_curl', name: 'Сгибания рук на скамье Скотта', category: 'arms', muscles: ['Бицепс', 'Брахиалис'], equipment: 'Скамья Скотта / EZ-гриф', note: 'Не бросай вес в нижней точке и не выпрямляй локоть резко.' },
  { id: 'extra_rope_overhead', name: 'Разгибание рук над головой с канатом', category: 'arms', muscles: ['Трицепс'], equipment: 'Нижний блок / канат', note: 'Удерживай плечи относительно стабильными и разгибай локти без рывков.' },
  { id: 'extra_cable_crunch', name: 'Скручивания на верхнем блоке', category: 'core', muscles: ['Прямая мышца живота', 'Косые мышцы'], equipment: 'Верхний блок', note: 'Сгибай корпус за счёт мышц живота, не превращая повторение в наклон таза.' },
  { id: 'extra_hanging_knee_raise', name: 'Подъём коленей в висе', category: 'core', muscles: ['Прямая мышца живота', 'Подвздошно-поясничная'], equipment: 'Турник', note: 'Подкручивай таз вверх и избегай инерционного раскачивания.' },
  { id: 'extra_russian_twist', name: 'Русские скручивания', category: 'core', muscles: ['Косые мышцы живота', 'Прямая мышца живота'], equipment: 'Собственный вес / диск', note: 'Плавно поворачивай корпус без рывков.' },
  { id: 'extra_treadmill', name: 'Беговая дорожка', category: 'cardio', muscles: ['Сердечно-сосудистая система', 'Ноги'], equipment: 'Беговая дорожка', note: 'Начни с разминки. Подбери комфортную скорость и наклон дорожки.' }
];

const CATEGORIES = [
  { id: 'chest', label: 'Грудь' },
  { id: 'back', label: 'Спина' },
  { id: 'shoulders', label: 'Плечи' },
  { id: 'arms', label: 'Руки' },
  { id: 'legs', label: 'Ноги и ягодицы' },
  { id: 'core', label: 'Кор' },
  { id: 'cardio', label: 'Кардио' },
  { id: 'other', label: 'Другое' }
];

// Keep the initial catalogue independent of later edits to the weekly plan.
const builtIns = new Map(Object.values(WORKOUT_DATA)
  .flatMap(day => day.exercises.map(item => [item.id, { ...item, workout: day.day }])));
for (const item of EXTRA_EXERCISES) {
  builtIns.set(item.id, {
    ...item,
    sets: item.category === 'cardio' ? '20 мин' : '3 × 10–12 повт',
    primary: item.muscles.slice(0, 1),
    secondary: item.muscles.slice(1)
  });
}

const labels = new Map(CATEGORIES.map(item => [item.id, item.label]));
const byName = new Intl.Collator('ru', { sensitivity: 'base' });
const normalize = text => text.trim().toLocaleLowerCase('ru').replace(/ё/g, 'е');

function classify(exercise) {
  const name = normalize(exercise.name);
  const primary = normalize((exercise.primary || []).join(' '));
  const text = name + ' ' + primary;
  if (/кардио|hiit|берпи|ходьба|плаван|боевые канаты|велотренаж|беговая дорож|сердечно-сосудист/.test(text)) return 'cardio';
  if (/живот|косые мышц|планка|скручив|подъем ног|абдомин|\babs\b/.test(text) || primary === 'кор') return 'core';
  if (/груд/.test(primary) || /жим (штанги |гантелей )?лежа|жим гантелей на наклонной|разведение гантелей лежа|отжимани/.test(name)) return 'chest';
  if (/дельт|плеч/.test(primary) || /жим арнольда|армейский|махи гантелей|обратные разведения|тяга штанги к подбородку/.test(name)) return 'shoulders';
  if (/трицепс|брахиалис|брахиорадиалис|бицепс(?! бедра)|французский жим/.test(text)) return 'arms';
  if (/квадрицепс|ягодиц|ягодич|бедра|икронож|камбаловид|приводящ|присед|выпад|жим ногами|сгибан.*ног|разгибан.*ног|подъем на носки|становая|румынская/.test(text)) return 'legs';
  if (/широчайш|спин|трапец|ромбовид|подтягив|тяг[аи]|гиперэкстенз/.test(text)) return 'back';
  return 'other';
}

function equipment(exercise) {
  const name = normalize(exercise.name);
  if (/велотренаж/.test(name)) return 'Велотренажёр';
  if (/кардио-тренаж|гребля|боевые канаты|ходьба|плавание|hiit/.test(name)) return 'Кардио';
  if (/штанг|ez|трэп-бар/.test(name)) return /гантел/.test(name) ? 'Гантели или штанга' : 'Штанга';
  if (/гантел|жим арнольда|молотковый подъем|концентрированный подъем/.test(name)) return 'Гантели';
  if (/блок|тренажер|pec deck|римском стуле/.test(name)) return 'Тренажёр / блок';
  if (/перекладин|подтягив|планка|берпи|выпады|скручив|ходьба|подъем ног|отжимани/.test(name)) return 'Собственный вес';
  return '';
}

function libraryEntry(exercise) {
  const original = builtIns.get(exercise.id);
  const same = original && normalize(original.name) === normalize(exercise.name);
  const resource = same ? RESOURCE_BY_ID[exercise.id] || {} : {};
  const category = (same && original.category) || classify(exercise);
  const primary = exercise.primary || [];
  const secondary = exercise.secondary || [];
  return {
    ...exercise, primary, secondary,
    muscles: [...new Set([...primary, ...secondary])],
    category,
    categoryLabel: labels.get(category),
    equipment: (same && original.equipment) || equipment(exercise),
    guideUrl: resource.guide || MUSCLE_AND_STRENGTH,
    guideLabel: resource.guide ? 'Техника' : 'Справочник',
    guideSource: resource.source || 'Muscle & Strength',
    videoUrl: resource.video || 'https://www.youtube.com/results?search_query=' + encodeURIComponent(exercise.name + ' техника выполнения'),
    videoLabel: resource.video ? 'Видео' : 'Найти видео'
  };
}

export function getExerciseLibrary(activeWorkoutId = null) {
  const items = new Map();
  const ids = new Set();
  function insert(item) {
    const key = normalize(item.name);
    if (!key || items.has(key) || ids.has(item.id)) return;
    items.set(key, libraryEntry(item));
    ids.add(item.id);
  }
  // With duplicate names across days, logging from the catalogue should bind
  // to the current workout and prefill its most recent set.
  const days = Object.values(WORKOUT_DATA);
  const active = days.find(day => day.id === activeWorkoutId);
  const ordered = active ? [active, ...days.filter(day => day !== active)] : days;
  for (const day of ordered) {
    for (const exercise of day.exercises) insert({ ...exercise, workout: day.day });
  }
  for (const exercise of builtIns.values()) insert(exercise);
  return [...items.values()].sort((a, b) => byName.compare(a.name, b.name));
}

export const EXERCISE_CATEGORIES = CATEGORIES;
