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
