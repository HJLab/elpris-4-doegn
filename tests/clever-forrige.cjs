"use strict";
const assert = require("node:assert");
const { previousMonth, cleverFullMonth } = require("../clever.js");

const january = previousMonth(new Date(2027, 0, 2, 8));
assert.strictEqual(january.plan, "business");
assert.strictEqual(january.official, 1.595);
const february = previousMonth(new Date(2027, 1, 1, 8));
assert.strictEqual(february.plan, "premium");
assert.strictEqual(february.official, null);

const hours = { DK1: new Map(), DK2: new Map() };
for (let day = 1; day <= 31; day += 1) for (let h = 0; h < 24; h += 1) {
  const item = { date: new Date(2027, 0, day, h), spotExVat: 0.5 };
  hours.DK1.set(`${day}-${h}`, item);
  hours.DK2.set(`${day}-${h}`, item);
}
const full = cleverFullMonth(hours, new Date(2027, 0, 31), "premium");
assert.strictEqual(full.hours, 744);
assert.strictEqual(full.expectedHours, 744);
console.log("Clever forrige måned bestået.");
