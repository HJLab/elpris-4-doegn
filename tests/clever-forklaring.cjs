const assert = require("node:assert/strict");
const { explanationLines } = require("../clever.js");
// v31/v33: forklaringen ved langt tryk – samme tal som bjælken, trin-for-trin-beregning, sommer/vinter-timer.
{
  const dec = explanationLines("business", 1.725, new Date(2026, 11, 2));
  assert.equal(dec.title, "Sådan regnes Clever-satsen");
  assert.equal(dec.steps.length, 3);
  assert.ok(dec.steps[0].includes("om natten kl. 00–06"));
  assert.ok(dec.steps[0].includes("Øst- og Vestdanmark"));
  assert.ok(dec.steps[2].includes("25 % moms"));
  assert.equal(dec.rate, "December indtil nu: 1,73 kr. pr. kWh");
  assert.equal(dec.example, "Du får: ladede kWh × satsen. Lader du fx 100 kWh, får du 173 kr.");
  const jul = explanationLines("business", 0.999, new Date(2026, 6, 10));
  assert.ok(jul.steps[0].includes("kl. 00–06 og kl. 11–17"));
  assert.equal(jul.rate, "Juli indtil nu: 1,00 kr. pr. kWh");
  assert.ok(jul.example.endsWith("får du 100 kr."));
  const none = explanationLines("business", null, new Date(2026, 11, 2));
  assert.equal(none.rate, null); assert.equal(none.example, "Du får: ladede kWh × satsen.");
}
console.log("Clever-forklaring bestået.");
