// Analyse d'une phrase libre en français : « muscu jambes vendredi 18h ».
// Pur et sans dépendance : testable avec `node --test`.

export const TYPES = {
  run: { emoji: "🏃", label: "Course" },
  strength: { emoji: "🏋️", label: "Musculation" },
};

// Mots qui désignent le type de séance. `label: true` = mot générique
// (retiré du détail) ; sinon il reste dans le détail (« jambes », « vma »).
const TYPE_WORDS = [
  ["run", "cours a pied", true],
  ["run", "course a pied", true],
  ["run", "courses", true],
  ["run", "course", true],
  ["run", "courir", true],
  ["run", "running", true],
  ["run", "run", true],
  ["run", "footing", true],
  ["run", "jogging", true],
  ["run", "jog", true],
  ["run", "trail", false],
  ["run", "vma", false],
  ["run", "fractionne", false],
  ["run", "endurance", false],
  ["run", "sortie", false],
  ["strength", "musculation", true],
  ["strength", "muscu", true],
  ["strength", "gym", true],
  ["strength", "renforcement", false],
  ["strength", "renfo", false],
  ["strength", "fonte", true],
  ["strength", "jambes", false],
  ["strength", "jambe", false],
  ["strength", "pecs", false],
  ["strength", "pec", false],
  ["strength", "dos", false],
  ["strength", "bras", false],
  ["strength", "epaules", false],
  ["strength", "epaule", false],
  ["strength", "abdos", false],
  ["strength", "push", false],
  ["strength", "pull", false],
  ["strength", "haut du corps", false],
  ["strength", "bas du corps", false],
];

const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MONTHS = [
  ["janvier", "janv", "jan"], ["fevrier", "fevr", "fev"], ["mars"], ["avril", "avr"],
  ["mai"], ["juin"], ["juillet", "juil"], ["aout"], ["septembre", "sept"],
  ["octobre", "oct"], ["novembre", "nov"], ["decembre", "dec"],
];
const FILLERS = new Set(["le", "la", "les", "a", "au", "de", "du", "des", "d", "l", "ce", "cet", "cette", "pour", "et", "un", "une", "avec", "en", "sur", "seance", "ma", "mon"]);

export const DEFAULT_HOUR = 12;

// Minuscules sans accents, longueur identique à l'original (index 1:1).
function fold(text) {
  let out = "";
  for (const unit of text.normalize("NFC")) {
    const base = unit.normalize("NFD")[0].toLowerCase();
    out += base.length === unit.length ? base : unit;
  }
  return out;
}

function atNoon(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), DEFAULT_HOUR, 0, 0, 0);
}

function addDays(date, n) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n, DEFAULT_HOUR, 0, 0, 0);
}

function validDate(y, m, d) {
  const date = new Date(y, m, d, DEFAULT_HOUR, 0, 0, 0);
  return date.getFullYear() === y && date.getMonth() === m && date.getDate() === d ? date : null;
}

// Jour sans année : l'année en cours, ou la suivante si la date est passée.
function resolveDayMonth(day, month, year, today) {
  if (year != null) return validDate(year < 100 ? 2000 + year : year, month, day);
  const thisYear = validDate(today.getFullYear(), month, day);
  if (thisYear && thisYear >= atNoon(today)) return thisYear;
  return validDate(today.getFullYear() + 1, month, day);
}

function monthIndex(word) {
  return MONTHS.findIndex((names) => names.includes(word));
}

/**
 * @param {string} input
 * @param {Date} [now]
 * @returns {{type: 'run'|'strength'|null, title: string, detail: string, start: Date,
 *            hasTime: boolean, hasDate: boolean}}
 */
export function parseSession(input, now = new Date()) {
  const text = String(input ?? "").normalize("NFC");
  const norm = fold(text);
  const used = new Array(text.length).fill(false);
  const take = (match) => {
    for (let i = match.index; i < match.index + match[0].length; i++) used[i] = true;
  };
  const free = (match) => {
    for (let i = match.index; i < match.index + match[0].length; i++) if (used[i]) return false;
    return true;
  };
  const find = (regex) => {
    for (const m of norm.matchAll(regex)) if (free(m)) return m;
    return null;
  };

  const today = atNoon(now);
  let date = null;
  let hour = null;
  let minute = 0;

  // Heure : « 18h », « 18h30 », « 18:30 », « à 7h ».
  const time = find(/(?:\ba\s+)?(?<![\d/.:-])(\d{1,2})\s*(?:h|:)\s*(\d{2})?(?![\d/])/g);
  if (time && Number(time[1]) < 24 && (time[2] == null || Number(time[2]) < 60)) {
    hour = Number(time[1]);
    minute = time[2] ? Number(time[2]) : 0;
    take(time);
  }

  // Date : 28/12, 28/12/2026, 28-12.
  const numeric = find(/(?<![\d/])(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?(?![\d/])/g);
  if (numeric && !date) {
    const resolved = resolveDayMonth(Number(numeric[1]), Number(numeric[2]) - 1, numeric[3] ? Number(numeric[3]) : null, today);
    if (resolved) { date = resolved; take(numeric); }
  }

  // Date : « le 3 janvier », « 24 déc 2027 ».
  if (!date) {
    const monthNames = MONTHS.flat().sort((a, b) => b.length - a.length).join("|");
    const textual = find(new RegExp(`(?:\\ble\\s+)?(?<!\\d)(\\d{1,2})(?:er)?\\s+(${monthNames})\\b\\.?(?:\\s+(\\d{4}))?`, "g"));
    if (textual) {
      const resolved = resolveDayMonth(Number(textual[1]), monthIndex(textual[2]), textual[3] ? Number(textual[3]) : null, today);
      if (resolved) { date = resolved; take(textual); }
    }
  }

  // Relatif : après-demain, demain, aujourd'hui, ce soir, dans 3 jours.
  if (!date) {
    const patterns = [
      [/\bapres[\s-]*demain\b/g, () => addDays(today, 2)],
      [/\bdemain\b/g, () => addDays(today, 1)],
      [/\b(?:aujourd'?\s*hui|ajd|ce\s+(?:matin|soir|midi)|cet\s+apres[\s-]*midi)\b/g, () => today],
      [/\bdans\s+(\d{1,2})\s+jours?\b/g, (m) => addDays(today, Number(m[1]))],
      [/\bdans\s+une\s+semaine\b/g, () => addDays(today, 7)],
    ];
    for (const [regex, build] of patterns) {
      const m = find(regex);
      if (m) { date = build(m); take(m); break; }
    }
  }

  // Jour de semaine : prochaine occurrence, aujourd'hui exclu.
  if (!date) {
    const weekday = find(new RegExp(`\\b(${WEEKDAYS.join("|")})\\b(?:\\s+prochain)?`, "g"));
    if (weekday) {
      const target = WEEKDAYS.indexOf(weekday[1]);
      const delta = ((target - today.getDay() + 7) % 7) || 7;
      date = addDays(today, delta);
      take(weekday);
    }
  }

  // Type : le mot le plus tôt dans la phrase l'emporte.
  let type = null;
  let typeAt = Infinity;
  for (const [candidate, word] of TYPE_WORDS) {
    const m = find(new RegExp(`\\b${word.replace(/ /g, "\\s+")}\\b`, "g"));
    if (m && m.index < typeAt) { type = candidate; typeAt = m.index; }
  }
  for (const [candidate, word, generic] of TYPE_WORDS) {
    if (!generic || candidate !== type) continue;
    const m = find(new RegExp(`\\b${word.replace(/ /g, "\\s+")}\\b`, "g"));
    if (m) take(m);
  }

  // Détail : ce qui reste, sans mots de liaison aux extrémités.
  const words = [];
  for (const m of text.matchAll(/\S+/g)) {
    const keep = [...m[0]].some((_, i) => !used[m.index + i]);
    if (keep) words.push(m[0].replace(/^[,;:.\-–—]+|[,;:.\-–—]+$/g, ""));
  }
  const cleaned = words.filter(Boolean);
  while (cleaned.length && FILLERS.has(fold(cleaned[0]).replace(/['’]$/, ""))) cleaned.shift();
  while (cleaned.length && FILLERS.has(fold(cleaned[cleaned.length - 1]).replace(/['’]$/, ""))) cleaned.pop();
  const detail = cleaned.join(" ");

  const base = date ?? today;
  const start = new Date(base.getFullYear(), base.getMonth(), base.getDate(), hour ?? DEFAULT_HOUR, hour != null ? minute : 0, 0, 0);
  return { type, title: buildTitle(type, detail), detail, start, hasTime: hour != null, hasDate: date != null };
}

export function buildTitle(type, detail) {
  const meta = type ? TYPES[type] : null;
  const head = meta ? `${meta.emoji} ${meta.label}` : "📅 Séance";
  return detail ? `${head} — ${detail}` : head;
}
