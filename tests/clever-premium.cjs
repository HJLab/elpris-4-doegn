const assert = require("node:assert/strict");
const { cleverHourApplies, cleverRate, cleverMonthToDate, explanationLines, rateHistory } = require("../clever.js");
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
// v32: Clever One Business Premium regnes over hele døgnet; Business er uændret.
{
  assert.equal(cleverHourApplies(new Date(2026, 11, 2, 18), "premium"), true);
  assert.equal(cleverHourApplies(new Date(2026, 11, 2, 18)), false);
  assert.equal(cleverHourApplies(new Date(2026, 11, 2, 18), "business"), false);
  const mk = (night, day) => {
    const m = new Map();
    for (let d = 1; d <= 4; d += 1) for (let h = 0; h < 24; h += 1) m.set(`${d}-${h}`, { date: new Date(2026, 11, d, h), spotExVat: h < 6 ? night : day });
    return m;
  };
  const data = { DK1: mk(1, 2), DK2: mk(1.2, 2.4) };
  const now = new Date(2026, 11, 3, 16);
  const business = cleverMonthToDate(data, now);
  near(business.spot, 1.1); assert.equal(business.hours, 12);
  const premium = cleverMonthToDate(data, now, "premium");
  near(premium.spot, ((1 * 6 + 2 * 18) / 24 + (1.2 * 6 + 2.4 * 18) / 24) / 2);
  assert.equal(premium.hours, 48); assert.equal(premium.expectedHours, 48); assert.equal(premium.lastDay.getDate(), 2);
  assert.ok(cleverRate(premium.spot, "premium", now).rate > cleverRate(business.spot, "business", now).rate);
}
// v33: Premium-bjælken har sin egen forklaring: hele døgnet, egen sats og forskellen til Business.
{
  const p = explanationLines("premium", 2.14, new Date(2026, 11, 3), 1.72);
  assert.equal(p.title, "Sådan regnes Clever Premium-satsen");
  assert.ok(p.steps[0].includes("i hele døgnet"));
  assert.ok(!p.steps[0].includes("00–06"));
  assert.equal(p.rate, "December indtil nu: 2,14 kr. pr. kWh");
  assert.equal(p.example, "Du får: ladede kWh × satsen. Lader du fx 100 kWh, får du 214 kr. Det er 42 kr. mere end med Clever One Business.");
  // Om sommeren er Premium stadig hele døgnet.
  assert.ok(explanationLines("premium", 2, new Date(2026, 6, 10)).steps[0].includes("i hele døgnet"));
  // Uden Business-sats (eller hvis Premium ikke er højere) vises ingen sammenligning.
  assert.equal(explanationLines("premium", 2.14, new Date(2026, 11, 3)).example, "Du får: ladede kWh × satsen. Lader du fx 100 kWh, får du 214 kr.");
  assert.equal(explanationLines("premium", 1.5, new Date(2026, 11, 3), 1.72).example, "Du får: ladede kWh × satsen. Lader du fx 100 kWh, får du 150 kr.");
  // Business-boksen nævner ikke Premium.
  assert.ok(!JSON.stringify(explanationLines("business", 1.72, new Date(2026, 11, 3))).includes("Premium"));
}
// v34: påmindelse om ladebrik/app kun for Premium, og 12 måneders historik med skøn for den igangværende.
{
  assert.ok(explanationLines("premium", 2, new Date(2027, 0, 1)).warning.includes("ladebrik"));
  assert.equal(explanationLines("business", 2, new Date(2027, 0, 1)).warning, null);
  const rows = rateHistory(new Date(2027, 0, 1), 1.5);
  assert.equal(rows.length, 12); assert.equal(rows[10].rate, 2.474); assert.equal(rows[10].estimate, false);
  assert.equal(rows[11].rate, 1.5); assert.equal(rows[11].estimate, true);
  assert.equal(rateHistory(new Date(2027, 0, 1), null).length, 11);
}
console.log("Clever Premium bestået.");
