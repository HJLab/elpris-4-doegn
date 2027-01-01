const assert = require("node:assert/strict");
const { cleverHourApplies, cleverRate, cleverMonthToDate, rowsToHours } = require("../clever.js");
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

// Clevers egne opstillinger for erhverv, december 2026: Business 1,595 og Premium 2,474 kr./kWh; Premium november 2,983.
{
  const dec = new Date(2026, 11, 15);
  const b = cleverRate(1.017, "business", dec);
  assert.equal(b.spot, 1.042); assert.equal(b.vat, 0.319); assert.equal(b.rate, 1.595);
  const p = cleverRate(1.381, "premium", dec);
  assert.equal(p.spot, 1.456); assert.equal(p.vat, 0.495); assert.equal(p.rate, 2.474);
  assert.equal(cleverRate(1.788, "premium", new Date(2026, 10, 15)).rate, 2.983);
  assert.equal(cleverRate(null), null);
  // Energinets tarif faldt 1 øre 1. januar 2027 (1,25 øre med moms).
  near(Math.round((p.rate - cleverRate(1.381, "premium", new Date(2027, 0, 15)).rate) * 1000) / 1000, 0.013);
  // Sommer: månedsgennemsnit af spot april–september 2026 giver Clevers Premium-satser inden for 0,3 øre.
  [[3, 0.6073, 1.257], [4, 0.7457, 1.431], [5, 0.8187, 1.523], [6, 0.7648, 1.455], [7, 0.9425, 1.678], [8, 1.0623, 1.826]]
    .forEach(([m, spot, rate]) => assert.ok(Math.abs(cleverRate(spot, "premium", new Date(2026, m, 15)).rate - rate) < 0.003, `måned ${m + 1}`));
}
// Clevers timer (Business).
{
  assert.equal(cleverHourApplies(new Date(2026, 10, 5, 5)), true);
  assert.equal(cleverHourApplies(new Date(2026, 10, 5, 6)), false);
  assert.equal(cleverHourApplies(new Date(2026, 10, 5, 12)), false); // vinter: ingen dagtimer
  assert.equal(cleverHourApplies(new Date(2026, 3, 1, 11)), true);   // april
  assert.equal(cleverHourApplies(new Date(2026, 8, 30, 16)), true);  // september
  assert.equal(cleverHourApplies(new Date(2026, 8, 30, 17)), false);
  assert.equal(cleverHourApplies(new Date(2026, 9, 1, 12)), false);  // oktober
}
// Måneden indtil nu: 1. til og med i går, gennemsnit af DK1 og DK2, kun Clevers timer.
{
  const mk = (nightByDay, day) => {
    const m = new Map();
    for (let d = 1; d <= 5; d += 1) for (let h = 0; h < 24; h += 1) {
      const date = new Date(2026, 11, d, h);
      m.set(`${d}-${h}`, { date, spotExVat: h < 6 ? nightByDay[d - 1] : day, kind: "actual" });
    }
    m.set("nov", { date: new Date(2026, 10, 30, 3), spotExVat: 99, kind: "actual" });
    return m;
  };
  const data = { DK1: mk([1, 2, 9, 9, 9], 7), DK2: mk([2, 3, 9, 9, 9], 7) };
  const r = cleverMonthToDate(data, new Date(2026, 11, 3, 15, 30)); // 3. december: bruger 1. og 2.
  near(r.spot, (1.5 + 2.5) / 2); assert.equal(r.hours, 12); assert.equal(r.lastDay.getDate(), 2);
  const first = cleverMonthToDate(data, new Date(2026, 11, 1, 9)); // den 1.: dagens egne timer
  near(first.spot, 1.5); assert.equal(first.hours, 6); assert.equal(first.lastDay.getDate(), 1);
  assert.equal(cleverMonthToDate({ DK1: mk([1, 1, 1, 1, 1], 1), DK2: new Map() }, new Date(2026, 11, 3)).spot, null);
}
console.log("Clever-sats bestået.");
// Robusthed: manglende døgn i ét område, forventet antal timer og månedsskift.
{
  const fill = (from, to, value, skipDay = 0) => {
    const m = new Map();
    for (let t = from.getTime(); t < to.getTime(); t += 3600000) {
      const date = new Date(t);
      if (date.getDate() === skipDay) continue;
      const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}-${date.getHours()}`;
      m.set(key, { date, spotExVat: typeof value === "function" ? value(date) : value, kind: "actual" });
    }
    return m;
  };
  const from = new Date(2026, 11, 1), to = new Date(2026, 11, 11);
  // DK1 mangler den 3.: den dag udelades for begge områder, og manglen kan ses på timetallet.
  const data = { DK1: fill(from, to, (d) => d.getDate(), 3), DK2: fill(from, to, (d) => d.getDate() + 1) };
  const r = cleverMonthToDate(data, new Date(2026, 11, 6, 8));
  assert.equal(r.hours, 24); assert.equal(r.expectedHours, 30); assert.equal(r.lastDay.getDate(), 5);
  near(r.spot, ((1 + 2 + 4 + 5) / 4) + 0.5);
  // Nytårsdag 2027: kun januars egne timer, intet fra december.
  const jan = { DK1: fill(new Date(2026, 11, 30), new Date(2027, 0, 2), (d) => d.getMonth() === 0 ? 1 : 50), DK2: fill(new Date(2026, 11, 30), new Date(2027, 0, 2), (d) => d.getMonth() === 0 ? 3 : 50) };
  const j = cleverMonthToDate(jan, new Date(2027, 0, 1, 7));
  near(j.spot, 2); assert.equal(j.hours, 6); assert.equal(j.expectedHours, 6);
  // Sommer (juli): kl. 00–06 og 11–17 tæller, 12 timer pr. døgn.
  const jul = { DK1: fill(new Date(2026, 6, 1), new Date(2026, 6, 4), (d) => d.getHours() < 6 ? 1 : d.getHours() >= 11 && d.getHours() < 17 ? 0.2 : 9), DK2: fill(new Date(2026, 6, 1), new Date(2026, 6, 4), (d) => d.getHours() < 6 ? 1 : d.getHours() >= 11 && d.getHours() < 17 ? 0.2 : 9) };
  const s = cleverMonthToDate(jul, new Date(2026, 6, 3, 10));
  near(s.spot, 0.6); assert.equal(s.hours, 24); assert.equal(s.expectedHours, 24);
  // Skift til sommertid 28-03-2027 (kl. 02 findes ikke) og vintertid 25-10-2026 må ikke vælte beregningen.
  const mar = { DK1: fill(new Date(2027, 2, 1), new Date(2027, 2, 31), 1), DK2: fill(new Date(2027, 2, 1), new Date(2027, 2, 31), 1) };
  const m = cleverMonthToDate(mar, new Date(2027, 2, 30, 12));
  near(m.spot, 1); assert.equal(m.lastDay.getDate(), 29); assert.ok(m.expectedHours - m.hours <= 1 && m.hours >= 29 * 6 - 1);
  const okt = { DK1: fill(new Date(2026, 9, 1), new Date(2026, 9, 31), 1), DK2: fill(new Date(2026, 9, 1), new Date(2026, 9, 31), 1) };
  const o = cleverMonthToDate(okt, new Date(2026, 9, 27, 12));
  near(o.spot, 1); assert.equal(o.lastDay.getDate(), 26); assert.ok(o.expectedHours - o.hours <= 1);
}
// Rigtige tal fra 1. december 2026 (elprisenligenu.dk): DK2 og DK1 kl. 00–06.
{
  const dk2 = [1.26137, 1.27647, 1.2048, 1.12191, 0.98357, 0.95479], dk1 = [1.28537, 1.30046, 1.22774, 1.17109, 1.14239, 1.12542];
  const mk = (v) => new Map(v.map((x, h) => [`h${h}`, { date: new Date(2026, 11, 1, h), spotExVat: x, kind: "actual" }]));
  const r = cleverMonthToDate({ DK1: mk(dk1), DK2: mk(dk2) }, new Date(2026, 11, 2, 15));
  near(Math.round(r.spot * 1e5) / 1e5, 1.17128);
  assert.equal(cleverRate(r.spot, "business", new Date(2026, 11, 2)).rate, 1.788);
}
// Rækker fra kilden: time- og kvartersopløsning, ugyldige rækker og tomme svar.
{
  const hourly = rowsToHours([{ DKK_per_kWh: 1.5, time_start: "2026-12-01T00:00:00+01:00" }, { DKK_per_kWh: "x", time_start: "2026-12-01T01:00:00+01:00" }, { DKK_per_kWh: 2, time_start: "2026-12-01T23:00:00+01:00" }]);
  assert.equal(hourly.length, 24); assert.equal(hourly[0], 1.5); assert.equal(hourly[1], null); assert.equal(hourly[23], 2);
  const quarter = rowsToHours([0, 15, 30, 45].map((m, i) => ({ DKK_per_kWh: 1 + i, time_start: `2026-12-01T03:${String(m).padStart(2, "0")}:00+01:00` })));
  near(quarter[3], 2.5);
  assert.equal(rowsToHours([]), null); assert.equal(rowsToHours(null), null);
}
console.log("Clever-sats, robusthed bestået.");
