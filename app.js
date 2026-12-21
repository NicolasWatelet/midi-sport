import { parseSession, buildTitle, TYPES } from "./parse.js";
import { makeSession, splitSessions, moveStart } from "./session.js";
import { buildIcs } from "./ics.js";
import { dayLabel, groupByDay, weekSummary, weekText, monthGrid, weekGrid, shiftAnchor, isInPeriod, sessionsOn, isoDay, fromIsoDay } from "./view.js";
import { enableDrag } from "./drag.js";
import * as gcal from "./gcal.js";

const KEY = "midi:v1";
const SETTINGS_KEY = "midi:settings";
const VIEW_KEY = "midi:view";
const SUGGESTIONS = ["Course demain", "Muscu ce soir", "Footing samedi 9h"];
const CHECK_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8"/></svg>';
const $ = (id) => document.getElementById(id);

const load = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
// Les données viennent du localStorage : on ne leur fait pas confiance (corruption, ancienne version).
const isSession = (s) =>
  s && typeof s === "object" && typeof s.id === "string" && typeof s.title === "string" &&
  typeof s.start === "string" && !Number.isNaN(Date.parse(s.start));
const storedSessions = load(KEY, []);
let sessions = Array.isArray(storedSessions) ? storedSessions.filter(isSession) : [];
const storedSettings = load(SETTINGS_KEY, null);
let settings = {
  clientId: typeof storedSettings?.clientId === "string" ? storedSettings.clientId : "",
  calendarId: typeof storedSettings?.calendarId === "string" && storedSettings.calendarId ? storedSettings.calendarId : "primary",
};
let forcedType = null;   // type choisi à la main quand la phrase n'en contient pas
let removed = null;      // { session, timer } : suppression annulable
let viewMode = localStorage.getItem(VIEW_KEY) === "month" ? "month" : "week";
let anchor = new Date();  // jour de référence de la période affichée
let selected = null;      // jour choisi dans le calendrier (null = aujourd'hui)
const dayOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

const save = () => localStorage.setItem(KEY, JSON.stringify(sessions));
const googleOn = () => Boolean(settings.clientId);
const cfg = () => ({ clientId: settings.clientId, calendarId: settings.calendarId || "primary" });

const timeFmt = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });
const shortDayFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short" });
const longDayFmt = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const capitalize = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const stripEmoji = (title) => title.replace(/^(🏃|🏋️|📅)\s*/u, "");

// --- Notification (avec « Annuler » facultatif) ----------------------------------

let toastTimer = null;
function toast(message, { action, onAction, error = false, ms = 3500 } = {}) {
  clearTimeout(toastTimer);
  const el = $("toast");
  el.classList.toggle("error", error);
  $("toast-text").textContent = message;
  const btn = $("toast-action");
  btn.hidden = !action;
  btn.textContent = action ?? "";
  btn.onclick = () => { hideToast(); onAction?.(); };
  el.hidden = false;
  toastTimer = setTimeout(hideToast, action ? Math.max(ms, 6000) : ms);
}
function hideToast() { clearTimeout(toastTimer); $("toast").hidden = true; }

// --- Synchronisation Google (facultative) ---------------------------------------

async function syncOne(session, action) {
  if (!googleOn()) return;
  session.sync = "pending";
  save(); render();
  try {
    if (action === "delete") await gcal.deleteEvent(cfg(), session);
    else if (!session.gcalId) session.gcalId = await gcal.createEvent(cfg(), session);
    else session.gcalId = await gcal.updateEvent(cfg(), session);
    session.sync = "synced";
    session.syncError = null;
  } catch (err) {
    session.sync = "error";
    session.syncError = err.message;
    toast(`Google Calendar : ${err.message}`, { error: true, ms: 5000 });
  }
  save(); render();
}

async function syncAll() {
  const todo = sessions.filter((s) => s.sync !== "synced");
  for (const s of todo) await syncOne(s, "upsert");
  if (todo.length && sessions.every((s) => s.sync === "synced")) toast("Tout est synchronisé avec Google Calendar.");
}

// --- Actions --------------------------------------------------------------------

function currentParse() {
  let parsed = parseSession($("add-input").value);
  if (!parsed.type && forcedType) parsed = { ...parsed, type: forcedType, title: buildTitle(forcedType, parsed.detail) };
  // Sans date dans la phrase, on prend le jour choisi dans le calendrier.
  if (!parsed.hasDate && selected) {
    const t = parsed.start;
    parsed = { ...parsed, hasDate: true, start: new Date(selected.getFullYear(), selected.getMonth(), selected.getDate(), t.getHours(), t.getMinutes()) };
  }
  return parsed;
}

function addSession(parsed) {
  const session = makeSession(parsed);
  sessions.push(session);
  save();
  toast(`Ajouté : ${stripEmoji(parsed.title)}, ${dayLabel(parsed.start).toLowerCase()} à ${timeFmt.format(parsed.start)}`);
  render();
  void syncOne(session, "upsert");
}

function toggleDone(id, row) {
  const s = sessions.find((x) => x.id === id);
  if (!s) return;
  row?.classList.toggle("is-done", !s.done); // retour visuel immédiat
  setTimeout(() => {
    s.done = !s.done;
    save(); render();
    if (s.gcalId) void syncOne(s, "upsert");
  }, 220);
}

/** Déplace une séance vers un autre jour en gardant son heure ; l'événement Google suit s'il existe. */
function moveSession(id, date, { undo = true } = {}) {
  const s = sessions.find((x) => x.id === id);
  if (!s) return;
  const previous = s.start;
  const next = moveStart(previous, date);
  if (next === previous) return;
  s.start = next;
  s.sync = "off";
  selected = dayOf(date);
  if (!isInPeriod(date, anchor, viewMode)) anchor = dayOf(date);
  save(); render();
  if (googleOn()) void syncOne(s, "upsert");
  toast(`Déplacée au ${longDayFmt.format(date)}`, {
    action: undo ? "Annuler" : undefined,
    onAction: () => {
      const back = new Date(previous);
      moveSession(id, dayOf(back), { undo: false });
    },
  });
}

function finalizeRemoval() {
  if (!removed) return;
  clearTimeout(removed.timer);
  const { session } = removed;
  removed = null;
  if (session.gcalId && googleOn()) void gcal.deleteEvent(cfg(), session).catch(() => {});
}

function removeSession(id) {
  const session = sessions.find((x) => x.id === id);
  if (!session) return;
  finalizeRemoval();
  sessions = sessions.filter((x) => x.id !== id);
  save(); render();
  removed = { session, timer: setTimeout(finalizeRemoval, 6000) };
  toast("Séance supprimée", {
    action: "Annuler",
    onAction: () => {
      clearTimeout(removed.timer);
      sessions.push(removed.session);
      removed = null;
      save(); render();
    },
  });
}

async function exportIcs() {
  const { upcoming } = splitSessions(sessions);
  if (!upcoming.length) return toast("Aucune séance à ajouter.", { error: true });
  const file = new File([buildIcs(upcoming)], "midi.ics", { type: "text/calendar" });
  // Feuille de partage native si elle accepte le fichier (iPhone : « Calendrier »), sinon téléchargement.
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: "Séances de sport" }); return; }
    catch (err) { if (err.name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast("Fichier .ics téléchargé : ouvre-le pour l'ajouter à Calendrier.");
}

// --- Rendu : liste --------------------------------------------------------------

function syncMeta(s) {
  if (!googleOn() || s.sync === "synced") return null;
  const el = document.createElement("span");
  if (s.sync === "error") { el.className = "err"; el.textContent = "Non synchronisée"; el.title = s.syncError ?? ""; }
  else el.textContent = s.sync === "pending" ? "Synchronisation…" : "À synchroniser";
  return el;
}

function row(s, now) {
  const li = document.createElement("li");
  li.className = `session t-${s.type ?? "other"}${s.done ? " is-done" : ""}`;
  li.dataset.dragId = s.id;

  const check = document.createElement("button");
  check.type = "button";
  check.className = "check";
  check.innerHTML = CHECK_SVG;
  check.setAttribute("role", "checkbox");
  check.setAttribute("aria-checked", String(s.done));
  check.setAttribute("aria-label", `Séance faite : ${stripEmoji(s.title)}`);
  check.addEventListener("click", () => toggleDone(s.id, li));

  const badge = document.createElement("span");
  badge.className = `badge ${s.type ?? "other"}`;
  badge.textContent = (TYPES[s.type]?.emoji) ?? "📅";
  badge.setAttribute("aria-hidden", "true");

  const main = document.createElement("div");
  main.className = "s-main";
  const title = document.createElement("div");
  title.className = "s-title";
  title.textContent = stripEmoji(s.title);
  main.append(title);
  const start = new Date(s.start);
  const meta = document.createElement("div");
  meta.className = "s-meta";
  meta.textContent = s.done ? shortDayFmt.format(start) : "";
  const tag = syncMeta(s);
  if (tag) meta.append(meta.textContent ? " · " : "", tag);
  if (meta.textContent || meta.childNodes.length) main.append(meta);

  const time = document.createElement("span");
  time.className = "s-time";
  time.textContent = timeFmt.format(start);

  const del = document.createElement("button");
  del.type = "button";
  del.className = "row-btn";
  del.textContent = "✕";
  del.setAttribute("aria-label", `Supprimer ${stripEmoji(s.title)}`);
  del.addEventListener("click", () => removeSession(s.id));

  const move = document.createElement("button");
  move.type = "button";
  move.className = "row-btn";
  move.textContent = "📅";
  move.setAttribute("aria-label", `Changer le jour de ${stripEmoji(s.title)}`);
  move.addEventListener("click", () => openMovePicker(s));

  li.append(check, badge, main, time, move, del);
  return li;
}

function render() {
  const now = new Date();
  const groups = groupByDay(sessions, now);
  const container = $("groups");
  container.replaceChildren(...groups.map((g) => {
    const section = document.createElement("section");
    section.className = `group${g.overdue ? " is-overdue" : ""}`;
    const h = document.createElement("h2");
    h.textContent = g.label;
    const ul = document.createElement("ul");
    ul.className = "sessions";
    ul.append(...g.items.map((s) => row(s, now)));
    section.append(h, ul);
    return section;
  }));

  const { done } = splitSessions(sessions);
  $("done").replaceChildren(...done.slice(0, 20).map((s) => row(s, now)));
  $("done-section").hidden = done.length === 0;
  $("done-summary").textContent = `Faites (${done.length})`;
  $("empty").hidden = groups.length > 0 || done.length > 0;

  renderCalendar(now);
  renderDay(now);
  renderSyncState();
}

const PIP_MAX = 3;

function pip(item) {
  const el = document.createElement("span");
  el.className = `pip ${item.type} s-${item.state}`;
  return el;
}

function cellLabel(c) {
  const d = capitalize(longDayFmt.format(c.date));
  if (!c.count) return `${d} : rien de prévu`;
  return `${d} : ${c.count} ${c.count > 1 ? "séances" : "séance"}, ${c.done} faite${c.done > 1 ? "s" : ""}`;
}

function renderCalendar(now) {
  const grid = viewMode === "month" ? monthGrid(sessions, anchor, now) : weekGrid(sessions, anchor, now);
  $("cal").classList.toggle("is-week", viewMode === "week");
  $("mode-week").setAttribute("aria-pressed", String(viewMode === "week"));
  $("mode-month").setAttribute("aria-pressed", String(viewMode === "month"));
  $("cal-label").textContent = grid.label;
  $("cal-today").hidden = isInPeriod(now, anchor, viewMode) && (!selected || isoDay(selected) === isoDay(now));
  $("week-text").textContent = weekText(weekSummary(sessions, now));

  const selectedKey = selected ? isoDay(selected) : isoDay(now);
  $("cal-grid").replaceChildren(...grid.cells.map((c) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `cell${c.isToday ? " today" : ""}${c.inMonth ? "" : " out"}${c.key === selectedKey ? " selected" : ""}`;
    btn.dataset.date = c.key;
    btn.setAttribute("aria-label", cellLabel(c));
    btn.setAttribute("aria-pressed", String(c.key === selectedKey));
    const num = document.createElement("span");
    num.className = "cell-num";
    num.textContent = String(c.date.getDate());
    const pips = document.createElement("span");
    pips.className = "pips";
    if (c.count > PIP_MAX) {
      const more = document.createElement("span");
      more.className = "more";
      more.textContent = `+${c.count - 2}`;
      pips.append(...c.items.slice(0, 2).map(pip), more);
    } else {
      pips.append(...c.items.map(pip));
    }
    btn.append(num, pips);
    return btn;
  }));
}

function renderDay(now) {
  const day = selected ?? dayOf(now);
  const isToday = isoDay(day) === isoDay(now);
  $("day-title").textContent = `${isToday ? "Aujourd'hui · " : ""}${capitalize(longDayFmt.format(day))}`;
  const items = sessionsOn(sessions, day);
  $("day-list").replaceChildren(...items.map((s) => row(s, now)));
  $("day-empty").hidden = items.length > 0;
}

function renderSyncState() {
  const chip = $("sync-chip");
  const behind = sessions.some((s) => s.sync !== "synced");
  chip.hidden = false;
  chip.className = "chip-status";
  if (!googleOn()) { chip.textContent = "Local"; chip.classList.add("warn"); }
  else if (behind && sessions.length) { chip.textContent = "À synchroniser"; chip.classList.add("warn"); }
  else chip.textContent = "Google ✓";
  $("sync-btn").hidden = !googleOn() || !behind;
}

// --- Rendu : saisie (puces d'aperçu à la Fantastical) ------------------------------

function chip(text, cls = "", { onClick } = {}) {
  const el = document.createElement(onClick ? "button" : "span");
  el.className = `chip ${cls}`.trim();
  el.textContent = text;
  if (onClick) { el.type = "button"; el.addEventListener("click", onClick); }
  return el;
}

function renderComposer() {
  const text = $("add-input").value.trim();
  $("add-btn").disabled = !text;
  const chips = $("chips");
  const suggestions = $("suggestions");

  if (!text) {
    chips.replaceChildren();
    suggestions.replaceChildren(...SUGGESTIONS.map((s) => chip(s, "", { onClick: () => {
      $("add-input").value = s;
      $("add-input").focus();
      renderComposer();
    } })));
    return;
  }
  suggestions.replaceChildren();

  const p = currentParse();
  const list = [];
  if (p.type) {
    list.push(chip(`${TYPES[p.type].emoji} ${TYPES[p.type].label}`, p.type));
  } else {
    list.push(chip("Type ?", "ask"));
    for (const [key, meta] of Object.entries(TYPES)) {
      list.push(chip(`${meta.emoji} ${meta.label}`, "", { onClick: () => { forcedType = key; renderComposer(); $("add-input").focus(); } }));
    }
  }
  const near = dayLabel(p.start);
  const dateText = /^(Aujourd'hui|Demain|Hier)$/.test(near) ? `${near} · ${shortDayFmt.format(p.start)}` : shortDayFmt.format(p.start);
  list.push(chip(dateText, p.hasDate ? "" : "muted"));
  list.push(chip(timeFmt.format(p.start), p.hasTime ? "" : "muted"));
  if (p.detail) list.push(chip(p.detail, "muted"));
  chips.replaceChildren(...list);
}

// --- Événements -----------------------------------------------------------------

$("add-input").addEventListener("input", () => {
  if (!$("add-input").value.trim()) forcedType = null;
  renderComposer();
});

$("composer").addEventListener("submit", (e) => {
  e.preventDefault();
  if (!$("add-input").value.trim()) return;
  const parsed = currentParse();
  if (!parsed.type) return toast("Choisis le type de séance (course ou musculation).", { error: true });
  addSession(parsed);
  forcedType = null;
  $("add-input").value = "";
  renderComposer();
});

// Calendrier : bascule semaine / mois, navigation, choix d'un jour.
function setMode(mode) {
  viewMode = mode;
  localStorage.setItem(VIEW_KEY, mode);
  anchor = selected ?? new Date();
  render();
}
$("mode-week").addEventListener("click", () => setMode("week"));
$("mode-month").addEventListener("click", () => setMode("month"));
$("cal-prev").addEventListener("click", () => { anchor = shiftAnchor(anchor, viewMode, -1); render(); });
$("cal-next").addEventListener("click", () => { anchor = shiftAnchor(anchor, viewMode, 1); render(); });
$("cal-today").addEventListener("click", () => { anchor = new Date(); selected = null; render(); });
$("cal-grid").addEventListener("click", (e) => {
  const date = fromIsoDay(e.target.closest("[data-date]")?.dataset.date);
  if (!date) return;
  selected = date;
  if (!isInPeriod(date, anchor, viewMode)) anchor = date; // case grisée d'un autre mois
  render();
  renderComposer();
  // En vue mois, le détail est sous la grille : on le fait apparaître au-dessus de la barre de saisie.
  $("day-panel").scrollIntoView({ block: "nearest", behavior: "smooth" });
});
$("day-add").addEventListener("click", () => $("add-input").focus());

// Sélecteur de date natif (Android, iPhone) pour « Changer le jour ».
let moving = null;
function openMovePicker(session) {
  moving = session.id;
  const input = $("move-date");
  input.value = isoDay(new Date(session.start));
  try { input.showPicker(); } catch { input.click(); }
}
$("move-date").addEventListener("change", (e) => {
  const date = fromIsoDay(e.target.value);
  if (date && moving) moveSession(moving, date);
  moving = null;
});

// Glisser-déposer d'une séance sur un jour.
enableDrag({
  itemSelector: "[data-drag-id]",
  targetSelector: "[data-date]",
  label: (item) => item.querySelector(".s-title")?.textContent ?? "Séance",
  onDrop: (id, key) => { const date = fromIsoDay(key); if (date) moveSession(id, date); },
});

$("sync-btn").addEventListener("click", () => void syncAll());
$("ics-btn").addEventListener("click", () => void exportIcs());

const dialog = $("settings");
$("settings-btn").addEventListener("click", () => {
  $("client-id").value = settings.clientId;
  $("calendar-id").value = settings.calendarId;
  dialog.showModal();
});
$("settings-cancel").addEventListener("click", () => dialog.close());
$("settings-form").addEventListener("submit", () => {
  settings = { clientId: $("client-id").value.trim(), calendarId: $("calendar-id").value.trim() || "primary" };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  render();
  toast(googleOn() ? "Google Calendar configuré : appuie sur « Synchroniser »." : "Mode local (sans Google).");
});

// Au retour dans l'app (autre jour, par exemple), on recalcule « Aujourd'hui », « Demain », la semaine.
document.addEventListener("visibilitychange", () => { if (!document.hidden) render(); });
window.addEventListener("pagehide", finalizeRemoval);

render();
renderComposer();

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
