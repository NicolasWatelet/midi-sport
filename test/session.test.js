import { test } from "node:test";
import assert from "node:assert/strict";
import { reminderMinutes, makeSession, splitSessions, displayTitle, endOf } from "../session.js";
import { buildIcs } from "../ics.js";
import { eventBody } from "../gcal.js";
import { parseSession } from "../parse.js";

const NOW = new Date(2026, 11, 20, 10, 0, 0);

test("rappel à 12h00 : séance à midi => 0 min", () => {
  assert.equal(reminderMinutes(new Date(2026, 11, 21, 12, 0)), 0);
});

test("rappel à 12h00 : séance à 18h => 360 min avant", () => {
  assert.equal(reminderMinutes(new Date(2026, 11, 21, 18, 0)), 360);
});

test("rappel : séance avant midi => 0 (pas de rappel dans le futur du début)", () => {
  assert.equal(reminderMinutes(new Date(2026, 11, 21, 7, 0)), 0);
});

test("durée d'une heure", () => {
  const s = new Date(2026, 11, 21, 12, 0);
  assert.equal(endOf(s) - s, 3600000);
});

test("séance faite : titre préfixé par ✅", () => {
  const s = makeSession(parseSession("course demain", NOW), "id1");
  assert.equal(displayTitle(s), "🏃 Course");
  s.done = true;
  assert.equal(displayTitle(s), "✅ 🏃 Course");
});

test("tri : à venir croissant, faites décroissant", () => {
  const a = makeSession(parseSession("course demain", NOW), "a");
  const b = makeSession(parseSession("muscu vendredi", NOW), "b");
  const c = makeSession(parseSession("course lundi", NOW), "c");
  c.done = true;
  const { upcoming, done } = splitSessions([b, a, c]);
  assert.deepEqual(upcoming.map((s) => s.id), ["a", "b"]);
  assert.deepEqual(done.map((s) => s.id), ["c"]);
});

test("ics : alarme -PT360M pour une séance à 18h", () => {
  const s = makeSession(parseSession("course demain 18h", NOW), "id2");
  const ics = buildIcs([s], new Date(Date.UTC(2026, 11, 20, 9, 0)));
  assert.match(ics, /BEGIN:VALARM/);
  assert.match(ics, /TRIGGER:-PT360M/);
  assert.match(ics, /UID:id2@midi-sport/);
  assert.ok(ics.endsWith("\r\n"));
  for (const line of ics.split("\r\n")) assert.ok(new TextEncoder().encode(line).length <= 75, line);
});

test("ics : virgules et points-virgules échappés", () => {
  const s = makeSession(parseSession("muscu demain", NOW), "id3");
  s.title = "Muscu, jambes; dos";
  assert.match(buildIcs([s]), /SUMMARY:Muscu\\, jambes\\; dos/);
});

test("google : corps d'événement avec alerte popup", () => {
  const s = makeSession(parseSession("course demain 18h", NOW), "id4");
  const body = eventBody(s, "Europe/Paris");
  assert.equal(body.summary, "🏃 Course");
  assert.deepEqual(body.reminders, { useDefault: false, overrides: [{ method: "popup", minutes: 360 }] });
  assert.equal(new Date(body.end.dateTime) - new Date(body.start.dateTime), 3600000);
  assert.equal(body.start.timeZone, "Europe/Paris");
});
