// Modèle d'une séance + règles de rappel. Pur, sans accès au navigateur.

export const DURATION_MIN = 60;
export const REMINDER_HOUR = 12;
const DONE_PREFIX = "✅ ";

/** Minutes avant le début pour une alerte à 12h00 le jour même (0 si la séance est avant midi). */
export function reminderMinutes(start) {
  const noon = new Date(start.getFullYear(), start.getMonth(), start.getDate(), REMINDER_HOUR, 0, 0, 0);
  return Math.max(0, Math.round((start - noon) / 60000));
}

export function endOf(start) {
  return new Date(start.getTime() + DURATION_MIN * 60000);
}

export function displayTitle(session) {
  return session.done ? DONE_PREFIX + session.title : session.title;
}

export function makeSession(parsed, id = crypto.randomUUID()) {
  return {
    id,
    type: parsed.type,
    title: parsed.title,
    start: parsed.start.toISOString(),
    hasTime: parsed.hasTime,
    done: false,
    gcalId: null,
    sync: "off", // off | pending | synced | error
    syncError: null,
  };
}

/** Même heure, autre jour (heure locale) : sert au déplacement d'une séance. */
export function moveStart(startIso, date) {
  const d = new Date(startIso);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), d.getHours(), d.getMinutes()).toISOString();
}

/** Prochaines d'abord ; les séances faites sont classées à part, plus récentes d'abord. */
export function splitSessions(sessions) {
  const byStart = (a, b) => new Date(a.start) - new Date(b.start);
  return {
    upcoming: sessions.filter((s) => !s.done).sort(byStart),
    done: sessions.filter((s) => s.done).sort((a, b) => byStart(b, a)),
  };
}
