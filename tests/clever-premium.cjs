const assert = require("node:assert/strict");
const { cleverHourApplies, cleverRate, cleverMonthToDate, explanationLines } = require("../clever.js");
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
  assert.ok(cleverRate(premium.spot).rate > cleverRate(business.spot).rate);
}
// Forklaringen nævner Premium med forskellen pr. 100 kWh.
{
  const lines = explanationLines(1.725, new Date(2026, 11, 3), 2.05);
  assert.equal(lines.premium, "Med Clever One Business Premium regnes gennemsnittet over hele døgnet: 2,05 kr. pr. kWh, altså 32 kr. mere pr. 100 kWh.");
  assert.equal(explanationLines(1.725, new Date(2026, 11, 3)).premium, null);
}
console.log("Clever Premium bestået.");
