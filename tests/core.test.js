"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../js/core.js");

test("redondeo monetario evita drift de floats", () => {
  assert.equal(core.roundMoney(0.1 + 0.2), 0.3);
  assert.equal(core.roundMoney(10.005), 10.01);
  assert.equal(core.toCents(19.99), 1999);
  assert.equal(core.fromCents(1999), 19.99);
  assert.equal(core.roundMoney("x"), 0);
  assert.equal(core.roundMoney("19.99"), 19.99);
  assert.equal(core.toCents("19.99"), 1999);
});

test("parseAmount acepta formatos y valida límites", () => {
  assert.equal(core.parseAmount("1.234,56").value, 1234.56);
  assert.equal(core.parseAmount("1234.56").value, 1234.56);
  assert.equal(core.parseAmount("$ 500").value, 500);
  assert.equal(core.parseAmount("").ok, false);
  assert.equal(core.parseAmount("-1").ok, false);
  assert.equal(core.parseAmount("999", { max: 100 }).ok, false);
  assert.equal(core.parseAmount("0").ok, true);
});

test("fechas válidas, bisiestos y suma de días", () => {
  assert.equal(core.isValidDateStr("2024-02-29"), true);
  assert.equal(core.isValidDateStr("2023-02-29"), false);
  assert.equal(core.isValidDateStr("2024-2-09"), false);
  assert.equal(core.addDays("2024-02-28", 1), "2024-02-29");
  assert.equal(core.addDays("2024-12-31", 1), "2025-01-01");
});

test("fechaOperativa respeta corte de las 9", () => {
  assert.equal(core.fechaOperativa(new Date(2024, 4, 10, 8, 59), 9), "2024-05-09");
  assert.equal(core.fechaOperativa(new Date(2024, 4, 10, 9, 0), 9), "2024-05-10");
});

test("períodos devuelven rangos inclusivos y ordenados", () => {
  const custom = core.fechasDePeriodo("custom", "2024-01-01", "2024-01-03", "2024-01-10");
  assert.deepEqual(custom, ["2024-01-01", "2024-01-02", "2024-01-03"]);
  const semana = core.fechasDePeriodo("semana", "", "", "2024-01-10");
  assert.equal(semana.length, 7);
  assert.equal(semana[6], "2024-01-10");
  assert.equal(core.fechasDePeriodo("custom", "2024-01-03", "2024-01-01", "2024-01-10").length, 0);
});

test("semanasEntre arranca en lunes y recorta extremos", () => {
  const semanas = core.semanasEntre("2024-01-03", "2024-01-16");
  assert.equal(semanas[0].desde, "2024-01-03");
  assert.equal(semanas[semanas.length - 1].hasta, "2024-01-16");
  assert.equal(semanas[0].label, "SEM 1");
  assert.equal(semanas.length, 3);
});

test("CSV escapa comillas, comas y saltos", () => {
  assert.equal(core.csvEscape('a"b'), '"a""b"');
  assert.equal(core.csvEscape("a,b"), '"a,b"');
  assert.equal(core.toCSV([["a", "b"], [1, "x,y"]]), "a,b\r\n1,\"x,y\"");
});

test("auditoría guarda y limita registros", () => {
  const mem = {};
  globalThis.localStorage = {
    getItem: (k) => (k in mem ? mem[k] : null),
    setItem: (k, v) => { mem[k] = String(v); }
  };
  for (let i = 0; i < 205; i++) core.audit("test", i);
  const list = core.getAudit();
  assert.equal(list.length, 200);
  assert.equal(list[0].detail, 204);
  assert.equal(core.audit("otro", "x"), true);
  assert.equal(core.getAudit()[0].action, "otro");
  delete globalThis.localStorage;
});

test("salesInsights calcula total, promedio, mejor día, meta y comparación", () => {
  const hoy = "2024-04-10";
  const datos = { [hoy]: 15000 };
  for (let i = 1; i <= 3; i++) datos[core.addDays(hoy, -i)] = 10000;
  for (let i = 5; i <= 20; i++) datos[core.addDays(hoy, -i)] = 10000;
  for (let i = 30; i <= 39; i++) datos[core.addDays(hoy, -i)] = 10000;

  const r = core.salesInsights(datos, { days: 30, hoy });
  assert.equal(r.total, 205000);
  assert.equal(r.activeDays, 20);
  assert.equal(r.average, 10250);
  assert.equal(r.best.fecha, hoy);
  assert.equal(r.best.total, 15000);
  assert.equal(r.todayTotal, 15000);
  assert.equal(r.previousTotal, 100000);
  assert.equal(r.delta, 105);
  assert.equal(r.meta, 11000);
});

test("salesInsights soporta períodos sin datos", () => {
  const vacio = core.salesInsights({}, { days: 7, hoy: "2024-04-10" });
  assert.equal(vacio.total, 0);
  assert.equal(vacio.average, 0);
  assert.equal(vacio.activeDays, 0);
  assert.equal(vacio.meta, 0);
  assert.equal(vacio.delta, null);

  const datos = {};
  datos[core.addDays("2024-04-10", -1)] = 5000;
  const r = core.salesInsights(datos, { days: 7, hoy: "2024-04-10" });
  assert.equal(r.todayTotal, 0);
  assert.equal(r.total, 5000);
});
