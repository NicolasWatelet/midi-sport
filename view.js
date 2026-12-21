// Logique d'affichage pure : regroupement par jour (style « À venir » de Things)
// et résumé de la semaine. Aucun accès au DOM.

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const dayDiff = (a, b) => Math.round((startOfDay(a) - startOfDay(b)) / 86400000);
const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

const longDay = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const longDayYear = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export function dayLabel(date, now = new Date()) {
  const diff = dayDiff(date, now);
  if (diff === 0) return "Aujourd'hui";
  if (diff === 1) return "Demain";
  if (diff === -1) return "Hier";
  return capitalize((date.getFullYear() === now.getFullYear() ? longDay : longDayYear).format(date));
}

/**
 * Séances non faites, groupées par jour. Les séances passées non cochées vont
 * dans un groupe « En retard » placé en tête.
 * @returns {{key: string, label: string, overdue: boolean, items: object[]}[]}
 */
export function groupByDay(sessions, now = new Date()) {
  const pending = sessions.filter((s) => !s.done).sort((a, b) => new Date(a.start) - new Date(b.start));
  const today = startOfDay(now);
  const groups = [];
  const overdue = pending.filter((s) => startOfDay(new Date(s.start)) < today);
  if (overdue.length) groups.push({ key: "overdue", label: "En retard", overdue: true, items: overdue });
  for (const s of pending) {
    const date = new Date(s.start);
    if (startOfDay(date) < today) continue;
    const key = dayKey(date);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(s);
    else groups.push({ key, label: dayLabel(date, now), overdue: false, items: [s] });
  }
  return groups;
}

/** Lundi → dimanche de la semaine de `now`, avec le nombre de séances et celles faites. */
export function weekSummary(sessions, now = new Date()) {
  const today = startOfDay(now);
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const inDay = sessions.filter((s) => dayKey(new Date(s.start)) === dayKey(date));
    return {
      date,
      count: inDay.length,
      done: inDay.filter((s) => s.done).length,
      isToday: dayKey(date) === dayKey(today),
    };
  });
  const total = days.reduce((n, d) => n + d.count, 0);
  const done = days.reduce((n, d) => n + d.done, 0);
  return { days, total, done };
}

export function weekText({ total, done }) {
  if (total === 0) return "Aucune séance cette semaine";
  return `${done} sur ${total} ${total > 1 ? "séances faites" : "séance faite"} cette semaine`;
}

// --- Calendrier (semaine / mois) ---------------------------------------------------

const pad = (n) => String(n).padStart(2, "0");
/** Clé de jour stable « AAAA-MM-JJ » (heure locale), utilisée dans le DOM. */
export const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function fromIsoDay(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key ?? "");
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) || isoDay(d) !== key ? null : d;
};

const mondayOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
const monthFmt = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });
const rangeFmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });

/** done = faite ; missed = jour passé sans être cochée ; planned = à venir (ou aujourd'hui). */
export function sessionState(s, now = new Date()) {
  if (s.done) return "done";
  return startOfDay(new Date(s.start)) < startOfDay(now) ? "missed" : "planned";
}

export function sessionsOn(sessions, date) {
  const key = dayKey(date);
  return sessions
    .filter((s) => dayKey(new Date(s.start)) === key)
    .sort((a, b) => new Date(a.start) - new Date(b.start));
}

function cell(sessions, date, today, inMonth, now) {
  const items = sessionsOn(sessions, date).map((s) => ({ id: s.id, type: s.type ?? "other", state: sessionState(s, now) }));
  return {
    key: isoDay(date),
    date,
    inMonth,
    isToday: dayKey(date) === dayKey(today),
    items,
    count: items.length,
    done: items.filter((i) => i.state === "done").length,
  };
}

/** Grille du mois de `anchor` : toujours 6 semaines (42 cases) pour que la taille ne bouge jamais. */
export function monthGrid(sessions, anchor, now = new Date()) {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const start = mondayOf(first);
  const today = startOfDay(now);
  const cells = Array.from({ length: 42 }, (_, i) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    return cell(sessions, date, today, date.getMonth() === first.getMonth(), now);
  });
  return { label: capitalize(monthFmt.format(first)), cells };
}

/** Semaine (lundi → dimanche) contenant `anchor`. */
export function weekGrid(sessions, anchor, now = new Date()) {
  const monday = mondayOf(anchor);
  const today = startOfDay(now);
  const cells = Array.from({ length: 7 }, (_, i) =>
    cell(sessions, new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i), today, true, now));
  const label = rangeFmt.formatRange(cells[0].date, cells[6].date);
  return { label: cells[0].date.getFullYear() === now.getFullYear() ? label : `${label} ${cells[0].date.getFullYear()}`, cells };
}

/** Période précédente (-1) ou suivante (+1) selon le mode « week » ou « month ». */
export function shiftAnchor(anchor, mode, dir) {
  return mode === "month"
    ? new Date(anchor.getFullYear(), anchor.getMonth() + dir, 1)
    : new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() + 7 * dir);
}

/** Le jour affiché (`date`) est-il visible dans la période de `anchor` ? */
export function isInPeriod(date, anchor, mode) {
  if (mode === "month") return date.getFullYear() === anchor.getFullYear() && date.getMonth() === anchor.getMonth();
  return dayKey(mondayOf(date)) === dayKey(mondayOf(anchor));
}
