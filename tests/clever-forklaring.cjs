const assert = require("node:assert/strict");
const { explanationLines } = require("../clever.js");
// v31: forklaringen ved langt tryk – samme tal som bjælken, sommer/vinter-timer og uden sats.
{
  const dec = explanationLines(1.725, new Date(2026, 11, 2));
  assert.ok(dec.intro.includes("om natten kl. 00–06"));
  assert.equal(dec.rate, "December indtil nu: 1,73 kr. pr. kWh");
  assert.ok(dec.example.endsWith("Lader du fx 100 kWh, får du 173 kr."));
  const jul = explanationLines(0.999, new Date(2026, 6, 10));
  assert.ok(jul.intro.includes("kl. 00–06 og kl. 11–17"));
  assert.equal(jul.rate, "Juli indtil nu: 1,00 kr. pr. kWh");
  assert.ok(jul.example.endsWith("får du 100 kr."));
  const none = explanationLines(null, new Date(2026, 11, 2));
  assert.equal(none.rate, null); assert.equal(none.example, "Du får: ladede kWh × satsen.");
}
console.log("Clever-forklaring bestået.");
