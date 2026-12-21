// Export iCalendar (.ics) avec alarme à 12h00 : fallback sans compte Google,
// ouvrable par Calendrier (macOS/iOS) et la plupart des agendas Android.
import { displayTitle, endOf, reminderMinutes } from "./session.js";

const pad = (n) => String(n).padStart(2, "0");
const utc = (d) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;

function escapeText(s) {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

// Lignes > 75 octets : repliées avec CRLF + espace (RFC 5545).
function fold(line) {
  const bytes = new TextEncoder();
  if (bytes.encode(line).length <= 75) return line;
  const parts = [];
  let current = "";
  for (const ch of line) {
    if (bytes.encode(current + ch).length > (parts.length ? 74 : 75)) {
      parts.push(current);
      current = "";
    }
    current += ch;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

export function buildIcs(sessions, now = new Date()) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Midi//FR", "CALSCALE:GREGORIAN"];
  for (const s of sessions) {
    const start = new Date(s.start);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${s.id}@midi-sport`,
      `DTSTAMP:${utc(now)}`,
      `DTSTART:${utc(start)}`,
      `DTEND:${utc(endOf(start))}`,
      `SUMMARY:${escapeText(displayTitle(s))}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeText(displayTitle(s))}`,
      `TRIGGER:-PT${reminderMinutes(start)}M`,
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
