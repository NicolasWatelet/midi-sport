// Google Calendar : OAuth côté navigateur (Google Identity Services) + API REST.
// Seule la portée `calendar.events` est demandée. Le jeton reste en mémoire.
import { displayTitle, endOf, reminderMinutes } from "./session.js";

const API = "https://www.googleapis.com/calendar/v3";
const SCOPE = "https://www.googleapis.com/auth/calendar.events";
const GSI_SRC = "https://accounts.google.com/gsi/client";

/** Corps d'événement : alerte « popup » à 12h00 le jour même. */
export function eventBody(session, timeZone) {
  const start = new Date(session.start);
  return {
    summary: displayTitle(session),
    start: { dateTime: start.toISOString(), timeZone },
    end: { dateTime: endOf(start).toISOString(), timeZone },
    reminders: { useDefault: false, overrides: [{ method: "popup", minutes: reminderMinutes(start) }] },
  };
}

let token = null; // { value, expiresAt }
let tokenClient = null;

function loadGsi() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = GSI_SRC;
    s.async = true;
    s.onload = resolve;
    s.onerror = () => reject(new Error("Impossible de charger Google (hors ligne ?)"));
    document.head.appendChild(s);
  });
}

async function accessToken(clientId, { interactive }) {
  if (token && token.expiresAt > Date.now() + 30000) return token.value;
  await loadGsi();
  return new Promise((resolve, reject) => {
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      callback: (res) => {
        if (res.error) return reject(new Error(res.error_description || res.error));
        token = { value: res.access_token, expiresAt: Date.now() + (res.expires_in ?? 3600) * 1000 };
        resolve(token.value);
      },
      error_callback: (err) => reject(new Error(err.type || "Connexion Google annulée")),
    });
    tokenClient.requestAccessToken({ prompt: interactive ? "" : "none" });
  });
}

async function call(cfg, method, path, body) {
  const bearer = await accessToken(cfg.clientId, { interactive: cfg.interactive !== false });
  const res = await fetch(`${API}/calendars/${encodeURIComponent(cfg.calendarId || "primary")}${path}`, {
    method,
    headers: { Authorization: `Bearer ${bearer}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401) token = null;
  if (res.status === 404 && method !== "POST") return null; // événement déjà supprimé côté Google
  if (!res.ok) throw new Error(`Google Calendar ${res.status}`);
  return res.status === 204 ? null : res.json();
}

const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export async function createEvent(cfg, session) {
  return (await call(cfg, "POST", "/events", eventBody(session, timeZone()))).id;
}

export async function updateEvent(cfg, session) {
  if (!session.gcalId) return createEvent(cfg, session);
  // Titre, horaire et alerte : couvre aussi bien « fait » que « déplacé ».
  const res = await call(cfg, "PATCH", `/events/${encodeURIComponent(session.gcalId)}`, eventBody(session, timeZone()));
  return res ? session.gcalId : createEvent(cfg, session);
}

export async function deleteEvent(cfg, session) {
  if (session.gcalId) await call(cfg, "DELETE", `/events/${encodeURIComponent(session.gcalId)}`);
}
