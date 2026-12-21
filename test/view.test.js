import { test } from "node:test";
import assert from "node:assert/strict";
import { dayLabel, groupByDay, weekSummary, weekText } from "../view.js";

// Dimanche 20 décembre 2026, 10h00.
const NOW = new Date(2026, 11, 20, 10, 0, 0);
const s = (id, y, m, d, h = 12, done = false) => ({ id, start: new Date(y, m - 1, d, h, 0).toISOString(), done });

test("libellés de jour", () => {
  assert.equal(dayLabel(new Date(2026, 11, 20, 18), NOW), "Aujourd'hui");
  assert.equal(dayLabel(new Date(2026, 11, 21, 7), NOW), "Demain");
  assert.equal(dayLabel(new Date(2026, 11, 19, 7), NOW), "Hier");
  assert.equal(dayLabel(new Date(2026, 11, 25), NOW), "Vendredi 25 décembre");
  assert.equal(dayLabel(new Date(2027, 0, 3), NOW), "Dimanche 3 janvier 2027");
});

test("regroupement : retard en tête, puis un groupe par jour, séances faites exclues", () => {
  const groups = groupByDay(
    [s("a", 2026, 12, 25), s("b", 2026, 12, 21, 18), s("c", 2026, 12, 21, 7), s("late", 2026, 12, 18), s("done", 2026, 12, 21, 9, true)],
    NOW,
  );
  assert.deepEqual(groups.map((g) => [g.label, g.overdue, g.items.map((i) => i.id)]), [
    ["En retard", true, ["late"]],
    ["Demain", false, ["c", "b"]],
    ["Vendredi 25 décembre", false, ["a"]],
  ]);
});

test("une séance d'aujourd'hui déjà passée n'est pas en retard", () => {
  const groups = groupByDay([s("x", 2026, 12, 20, 8)], NOW);
  assert.equal(groups[0].label, "Aujourd'hui");
  assert.equal(groups[0].overdue, false);
});

test("semaine du lundi au dimanche, avec progression", () => {
  const week = weekSummary(
    [s("a", 2026, 12, 14, 12, true), s("b", 2026, 12, 18, 12, true), s("c", 2026, 12, 20), s("out", 2026, 12, 21)],
    NOW,
  );
  assert.equal(week.days.length, 7);
  assert.equal(week.days[0].date.getDate(), 14); // lundi 14
  assert.equal(week.days[6].date.getDate(), 20); // dimanche 20
  assert.equal(week.days[6].isToday, true);
  assert.deepEqual([week.total, week.done], [3, 2]);
  assert.equal(weekText(week), "2 sur 3 séances faites cette semaine");
});

test("texte de semaine : vide et singulier", () => {
  assert.equal(weekText({ total: 0, done: 0 }), "Aucune séance cette semaine");
  assert.equal(weekText({ total: 1, done: 0 }), "0 sur 1 séance faite cette semaine");
});

import { monthGrid, weekGrid, sessionState, shiftAnchor, isInPeriod, isoDay, fromIsoDay } from "../view.js";
import { moveStart } from "../session.js";

test("monthGrid : toujours 42 cases, commence un lundi, marque les autres mois", () => {
  const g = monthGrid([], new Date(2026, 11, 15), new Date(2026, 11, 21));
  assert.equal(g.cells.length, 42);
  assert.equal(g.cells[0].date.getDay(), 1);
  assert.equal(g.label, "Décembre 2026");
  assert.equal(g.cells.filter((c) => c.inMonth).length, 31);
  assert.equal(g.cells.filter((c) => c.isToday).length, 1);
});

test("weekGrid : 7 jours lundi → dimanche avec les séances et leur état", () => {
  const now = new Date(2026, 11, 23, 10);
  const sessions = [
    { id: "a", type: "run", done: true, start: new Date(2026, 11, 21, 9).toISOString() },
    { id: "b", type: "strength", done: false, start: new Date(2026, 11, 22, 18).toISOString() },
    { id: "c", type: "run", done: false, start: new Date(2026, 11, 26, 9).toISOString() },
  ];
  const g = weekGrid(sessions, now, now);
  assert.equal(g.cells.length, 7);
  assert.deepEqual(g.cells.map((c) => c.items.map((i) => i.state)), [["done"], ["missed"], [], [], [], ["planned"], []]);
});

test("sessionState : une séance d'aujourd'hui non faite reste « à venir »", () => {
  const now = new Date(2026, 11, 21, 20);
  assert.equal(sessionState({ done: false, start: new Date(2026, 11, 21, 8).toISOString() }, now), "planned");
  assert.equal(sessionState({ done: false, start: new Date(2026, 11, 20, 8).toISOString() }, now), "missed");
});

test("shiftAnchor / isInPeriod / isoDay", () => {
  assert.equal(isoDay(shiftAnchor(new Date(2026, 11, 15), "month", 1)), "2027-01-01");
  assert.equal(isoDay(shiftAnchor(new Date(2026, 11, 21), "week", -1)), "2026-12-14");
  assert.ok(isInPeriod(new Date(2026, 11, 27), new Date(2026, 11, 21), "week"));
  assert.ok(!isInPeriod(new Date(2026, 11, 28), new Date(2026, 11, 21), "week"));
  assert.equal(fromIsoDay("2026-02-30"), null);
  assert.equal(isoDay(fromIsoDay("2026-12-05")), "2026-12-05");
});

test("moveStart garde l'heure locale et change le jour", () => {
  const moved = new Date(moveStart(new Date(2026, 11, 21, 18, 30).toISOString(), new Date(2026, 11, 26)));
  assert.deepEqual([moved.getDate(), moved.getHours(), moved.getMinutes()], [26, 18, 30]);
});
