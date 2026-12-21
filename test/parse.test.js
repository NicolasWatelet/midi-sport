import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSession } from "../parse.js";

// Dimanche 20 décembre 2026, 10h00 (heure locale).
const NOW = new Date(2026, 11, 20, 10, 0, 0);

const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ` +
  `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

const cases = [
  ["course demain", "run", "2026-12-21 12:00", "🏃 Course"],
  ["muscu jambes vendredi", "strength", "2026-12-25 12:00", "🏋️ Musculation — jambes"],
  ["footing 28/12 à 18h30", "run", "2026-12-28 18:30", "🏃 Course"],
  ["course le 3 janvier", "run", "2027-01-03 12:00", "🏃 Course"],
  ["muscu", "strength", "2026-12-20 12:00", "🏋️ Musculation"],
  ["séance dos après-demain", "strength", "2026-12-22 12:00", "🏋️ Musculation — dos"],
  ["course à pied lundi", "run", "2026-12-21 12:00", "🏃 Course"],
  ["dans 3 jours course", "run", "2026-12-23 12:00", "🏃 Course"],
  ["course samedi 7h", "run", "2026-12-26 07:00", "🏃 Course"],
  ["course 5/1", "run", "2027-01-05 12:00", "🏃 Course"],
  ["course dimanche", "run", "2026-12-27 12:00", "🏃 Course"],
  ["ce soir muscu", "strength", "2026-12-20 12:00", "🏋️ Musculation"],
  ["Muscu épaules le 24 décembre", "strength", "2026-12-24 12:00", "🏋️ Musculation — épaules"],
  ["trail mardi prochain", "run", "2026-12-22 12:00", "🏃 Course — trail"],
  ["course 28/12/2027 à 6h15", "run", "2027-12-28 06:15", "🏃 Course"],
  ["COURSE DEMAIN", "run", "2026-12-21 12:00", "🏃 Course"],
];

for (const [input, type, when, title] of cases) {
  test(`« ${input} »`, () => {
    const r = parseSession(input, NOW);
    assert.equal(r.type, type);
    assert.equal(iso(r.start), when);
    assert.equal(r.title, title);
  });
}

test("type inconnu : null, date reconnue", () => {
  const r = parseSession("yoga demain", NOW);
  assert.equal(r.type, null);
  assert.equal(iso(r.start), "2026-12-21 12:00");
  assert.equal(r.title, "📅 Séance — yoga");
});

test("sans date : aujourd'hui, hasDate faux", () => {
  const r = parseSession("course", NOW);
  assert.equal(r.hasDate, false);
  assert.equal(r.hasTime, false);
});

test("date impossible (31/02) : ignorée", () => {
  const r = parseSession("course 31/02", NOW);
  assert.equal(r.hasDate, false);
});

test("entrée vide", () => {
  const r = parseSession("   ", NOW);
  assert.equal(r.type, null);
  assert.equal(iso(r.start), "2026-12-20 12:00");
});
