"use strict";
// v30: Clever-sats for den igangværende måned – bjælken under månedens gennemsnit.
// v31: hold fingeren på bjælken (eller højreklik) for en kort forklaring af beregningen.
// v32: ekstra bjælke med satsen for Clever One Business Premium (hele døgnet) til sammenligning.
// v33: hver bjælke har sin egen forklaring, og forklaringen viser trin for trin, hvordan Clever regner.
// Selvstændig fil: bruger ingen af appens beregninger, indstillinger eller logs og ændrer dem ikke.
// Clever One Business: sats = (gns. spot ekskl. moms i Clevers timer + nettarif + systemtarif) × 1,25 + elafgiftsrefusion.
// Kontrolleret mod november 2026: gennemsnittet af DK1 og DK2 kl. 00–06 giver spot 1,463 og satsen 2,090 kr./kWh – præcis Clevers tal.
(function () {
  const CLEVER = Object.freeze({ net: 0.091, system: 0.115, refund: 0.004 });
  const hasDocument = typeof document !== "undefined";
  const fmtPrice = new Intl.NumberFormat("da-DK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtMonth = new Intl.DateTimeFormat("da-DK", { month: "long" });

  function startOfDay(date) { return new Date(date.getFullYear(), date.getMonth(), date.getDate()); }
  function startOfMonth(date) { return new Date(date.getFullYear(), date.getMonth(), 1); }
  function pad(value) { return String(value).padStart(2, "0"); }
  function mean(values) { return values.reduce((a, b) => a + b, 0) / values.length; }

  // Business: kl. 00–06 hele året samt kl. 11–17 i april–september. Premium: alle døgnets timer.
  function cleverHourApplies(date, plan = "business") {
    if (plan === "premium") return true;
    const hour = date.getHours();
    if (hour < 6) return true;
    const summer = date.getMonth() >= 3 && date.getMonth() <= 8;
    return summer && hour >= 11 && hour < 17;
  }

  function round3(value) { return Math.round((value + Number.EPSILON) * 1000) / 1000; }

  // Clevers opstilling: hver linje afrundes til 3 decimaler og lægges sammen.
  function cleverRate(spotExVat, config = CLEVER) {
    if (!Number.isFinite(spotExVat)) return null;
    const spot = round3(spotExVat);
    const vat = round3((spot + config.net + config.system) * 0.25);
    return { spot, vat, rate: round3(spot + config.net + config.system + vat + config.refund) };
  }

  // Gennemsnitlig spot i Clevers timer fra den 1. til og med i går (gennemsnit af DK1 og DK2).
  // Den 1. i måneden findes ingen afsluttede døgn; så bruges dagens allerede offentliggjorte timer.
  // Kun timer, der findes for begge områder, tæller med, så et manglende døgn i ét område ikke skævvrider tallet.
  function cleverMonthToDate(hoursByArea, now = new Date(), plan = "business") {
    const monthStart = startOfMonth(now);
    const today = startOfDay(now);
    const firstDay = today.getTime() === monthStart.getTime();
    const end = firstDay ? new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1) : today;
    const dk1 = hoursByArea.DK1 || new Map();
    const dk2 = hoursByArea.DK2 || new Map();
    const values = [];
    for (const [key, item] of dk1) {
      const other = dk2.get(key);
      if (!other || item.date < monthStart || item.date >= end || !cleverHourApplies(item.date, plan)) continue;
      if (!Number.isFinite(item.spotExVat) || !Number.isFinite(other.spotExVat)) continue;
      values.push((item.spotExVat + other.spotExVat) / 2);
    }
    let expectedHours = 0;
    for (let t = monthStart.getTime(); t < end.getTime(); t += 3600000) if (cleverHourApplies(new Date(t), plan)) expectedHours += 1;
    const lastDay = firstDay ? today : new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
    if (!values.length) return { spot: null, hours: 0, expectedHours, lastDay: null };
    return { spot: mean(values), hours: values.length, expectedHours, lastDay };
  }

  // Et døgns officielle spotpriser (kr./kWh ekskl. moms) fra elprisenligenu.dk som 24 timeværdier.
  // Kvartersrækker samles til timer. Dage uden offentliggjorte priser giver null.
  function rowsToHours(rows) {
    if (!Array.isArray(rows)) return null;
    const buckets = Array.from({ length: 24 }, () => []);
    for (const row of rows) {
      const price = Number(row && row.DKK_per_kWh);
      const hour = typeof (row && row.time_start) === "string" ? Number(row.time_start.slice(11, 13)) : NaN;
      if (Number.isFinite(price) && Number.isInteger(hour) && hour >= 0 && hour < 24) buckets[hour].push(price);
    }
    const values = buckets.map((bucket) => bucket.length ? mean(bucket) : null);
    return values.some((v) => v !== null) ? values : null;
  }

  async function fetchDay(area, date) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const url = `https://www.elprisenligenu.dk/api/v1/prices/${date.getFullYear()}/${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${area}.json`;
      const response = await fetch(url, { headers: { Accept: "application/json" }, cache: "no-store", signal: controller.signal });
      if (!response.ok) return null;
      return rowsToHours(await response.json());
    } catch { return null; } finally { clearTimeout(timeout); }
  }

  // Henter månedens timepriser for DK1 og DK2. Hentede døgn gemmes lokalt og hentes ikke igen.
  async function fetchCleverMonth(now = new Date()) {
    const key = `elpris-clever-hours-${now.getFullYear()}-${pad(now.getMonth() + 1)}-v1`;
    let cache = {};
    try { cache = JSON.parse(localStorage.getItem(key)) || {}; } catch { cache = {}; }
    const today = startOfDay(now);
    const jobs = [];
    for (const area of ["DK1", "DK2"]) {
      if (!cache[area] || typeof cache[area] !== "object") cache[area] = {};
      for (let date = startOfMonth(now); date <= today; date = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1)) {
        const stored = cache[area][date.getDate()];
        if (Array.isArray(stored) && stored.filter((v) => Number.isFinite(v)).length >= 23) continue;
        jobs.push({ area, date });
      }
    }
    for (let i = 0; i < jobs.length; i += 12) {
      await Promise.all(jobs.slice(i, i + 12).map(async (job) => {
        const values = await fetchDay(job.area, job.date);
        if (values) cache[job.area][job.date.getDate()] = values;
      }));
    }
    try { localStorage.setItem(key, JSON.stringify(cache)); } catch { /* lagring er valgfri */ }
    const result = { DK1: new Map(), DK2: new Map() };
    for (const area of ["DK1", "DK2"]) {
      for (const [day, stored] of Object.entries(cache[area])) {
        if (!Array.isArray(stored)) continue;
        stored.forEach((spotExVat, hour) => {
          if (!Number.isFinite(spotExVat)) return;
          result[area].set(`${day}-${hour}`, { date: new Date(now.getFullYear(), now.getMonth(), Number(day), hour), spotExVat });
        });
      }
    }
    return result;
  }

  // Satsen i hele øre, så bjælken og forklaringen altid viser samme tal.
  function rateInOre(rate) { return Math.round(rate * 100 + 1e-6); }

  // Kort forklaring til boksen, der åbnes ved langt tryk på en bjælke.
  // plan: "business" (kl. 00–06, om sommeren også 11–17) eller "premium" (hele døgnet).
  // businessRate bruges kun i Premium-boksen til at vise forskellen pr. 100 kWh.
  function explanationLines(plan, rate, now = new Date(), businessRate = null) {
    const premium = plan === "premium";
    const monthName = fmtMonth.format(now);
    const summer = now.getMonth() >= 3 && now.getMonth() <= 8;
    const hours = premium ? "i hele døgnet" : summer ? "kl. 00–06 og kl. 11–17" : "om natten kl. 00–06";
    const lines = {
      title: premium ? "Sådan regnes Clever Premium-satsen" : "Sådan regnes Clever-satsen",
      stepsTitle: "Sådan regner Clever:",
      steps: [
        `De tager strømprisen for hver time ${hours} og finder gennemsnittet for måneden. Prisen er et gennemsnit af Øst- og Vestdanmark.`,
        "De lægger transport af strømmen og afgift til.",
        "De lægger 25 % moms oveni."
      ],
      rate: null,
      example: "Du får: ladede kWh × satsen.",
      note: "Tallet er et skøn og ændrer sig hver dag. Clever oplyser den endelige sats i starten af næste måned."
    };
    if (Number.isFinite(rate)) {
      const ore = rateInOre(rate);
      lines.rate = `${monthName.charAt(0).toUpperCase()}${monthName.slice(1)} indtil nu: ${fmtPrice.format(ore / 100)} kr. pr. kWh`;
      lines.example = `Du får: ladede kWh × satsen. Lader du fx 100 kWh, får du ${ore.toLocaleString("da-DK")} kr.`;
      if (premium && Number.isFinite(businessRate)) {
        const diff = ore - rateInOre(businessRate);
        if (diff > 0) lines.example += ` Det er ${diff.toLocaleString("da-DK")} kr. mere end med Clever One Business.`;
      }
    }
    return lines;
  }

  let currentRate = null;
  let currentPremiumRate = null;

  function showExplanation(plan = "business") {
    let dialog = document.getElementById("cleverDialog");
    if (!dialog) {
      dialog = document.createElement("dialog");
      dialog.id = "cleverDialog";
      dialog.className = "calculation-dialog";
      dialog.setAttribute("aria-labelledby", "cleverDialogTitle");
      dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
      document.body.append(dialog);
    }
    const lines = plan === "premium"
      ? explanationLines("premium", currentPremiumRate, new Date(), currentRate)
      : explanationLines("business", currentRate, new Date());
    const body = document.createElement("div");
    body.className = "calculation-dialog-body";
    const add = (tag, className, text, id) => {
      const el = document.createElement(tag);
      if (className) el.className = className;
      if (id) el.id = id;
      el.textContent = text;
      body.append(el);
      return el;
    };
    add("h2", "", lines.title, "cleverDialogTitle");
    add("p", "clever-steps-title", lines.stepsTitle);
    const steps = document.createElement("ol");
    steps.className = "clever-steps";
    for (const text of lines.steps) {
      const item = document.createElement("li");
      item.textContent = text;
      steps.append(item);
    }
    body.append(steps);
    if (lines.rate) add("p", "clever-dialog-rate", lines.rate);
    add("p", "calculation-lead", lines.example);
    add("p", "calculation-note", lines.note);
    const actions = document.createElement("div");
    actions.className = "dialog-actions";
    const close = document.createElement("button");
    close.type = "button";
    close.className = "save-button";
    close.textContent = "Luk";
    close.addEventListener("click", () => dialog.close());
    actions.append(close);
    body.append(actions);
    dialog.replaceChildren(body);
    if (dialog.open) return;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }

  // Langt tryk (ca. et halvt sekund) eller højreklik på bjælken åbner forklaringen.
  function enableLongPress(bar, plan = "business") {
    let timer = null;
    let startX = 0;
    let startY = 0;
    const cancel = () => { if (timer) { clearTimeout(timer); timer = null; } };
    bar.addEventListener("pointerdown", (event) => {
      if (event.button) return;
      startX = event.clientX; startY = event.clientY;
      cancel();
      timer = setTimeout(() => { timer = null; showExplanation(plan); }, 500);
    });
    bar.addEventListener("pointermove", (event) => {
      if (Math.abs(event.clientX - startX) > 10 || Math.abs(event.clientY - startY) > 10) cancel();
    });
    ["pointerup", "pointerleave", "pointercancel"].forEach((type) => bar.addEventListener(type, cancel));
    bar.addEventListener("contextmenu", (event) => { event.preventDefault(); cancel(); showExplanation(plan); });
    bar.style.userSelect = "none";
    bar.style.webkitUserSelect = "none";
    bar.style.webkitTouchCallout = "none";
    bar.style.touchAction = "manipulation";
  }

  // Bjælken med Premium-satsen oprettes her som en kopi af Clever-bjælken og placeres lige under den.
  function premiumBarElements(bar) {
    let premium = document.getElementById("cleverPremiumBar");
    if (!premium) {
      premium = document.createElement("section");
      premium.id = "cleverPremiumBar";
      premium.className = bar.className;
      premium.hidden = true;
      const text = document.createElement("div");
      text.className = "month-average-text";
      const label = document.createElement("span");
      label.id = "cleverPremiumLabel";
      label.className = "summary-label";
      const note = document.createElement("span");
      note.id = "cleverPremiumNote";
      note.className = "summary-note";
      text.append(label, note);
      const price = document.createElement("strong");
      price.id = "cleverPremiumPrice";
      premium.append(text, price);
      bar.insertAdjacentElement("afterend", premium);
      enableLongPress(premium, "premium");
    }
    return premium;
  }

  function renderPremiumBar(bar, hoursByArea, now, monthName) {
    const premium = premiumBarElements(bar);
    const toDate = cleverMonthToDate(hoursByArea, now, "premium");
    const calc = cleverRate(toDate.spot);
    currentPremiumRate = calc ? calc.rate : null;
    premium.hidden = !calc;
    if (!calc) return;
    const last = toDate.lastDay.getDate();
    const incomplete = toDate.hours < toDate.expectedHours - 1;
    document.getElementById("cleverPremiumLabel").textContent = `Clever Premium ${monthName} indtil nu`;
    document.getElementById("cleverPremiumPrice").textContent = `${fmtPrice.format(rateInOre(calc.rate) / 100)} kr./kWh`;
    document.getElementById("cleverPremiumNote").textContent = `${last > 1 ? `1.–${last}.` : "1."} ${monthName} · skøn · hele døgnet`
      + (incomplete ? " · nogle timer mangler" : "");
  }

  async function renderCleverBar() {
    const bar = document.getElementById("cleverBar");
    if (!bar) return;
    const now = new Date();
    const monthName = fmtMonth.format(now);
    const hoursByArea = await fetchCleverMonth(now);
    const toDate = cleverMonthToDate(hoursByArea, now);
    const calc = cleverRate(toDate.spot);
    document.getElementById("cleverBarLabel").textContent = `Clever-sats ${monthName} indtil nu`;
    bar.hidden = false;
    currentRate = calc ? calc.rate : null;
    renderPremiumBar(bar, hoursByArea, now, monthName);
    if (!calc) {
      document.getElementById("cleverBarPrice").textContent = "–";
      document.getElementById("cleverBarNote").textContent = "Priserne kunne ikke hentes lige nu.";
      return;
    }
    const last = toDate.lastDay.getDate();
    // Ved skift til vintertid tælles den dobbelte time kun én gang, derfor tolereres én time.
    const incomplete = toDate.hours < toDate.expectedHours - 1;
    document.getElementById("cleverBarPrice").textContent = `${fmtPrice.format(rateInOre(calc.rate) / 100)} kr./kWh`;
    document.getElementById("cleverBarNote").textContent = `${last > 1 ? `1.–${last}.` : "1."} ${monthName} · skøn · ${now.getMonth() >= 3 && now.getMonth() <= 8 ? "kl. 00–06 og 11–17" : "kl. 00–06"}`
      + (incomplete ? " · nogle timer mangler" : "");
  }

  if (hasDocument && document.getElementById("cleverBar")) {
    enableLongPress(document.getElementById("cleverBar"));
    renderCleverBar();
    const refresh = document.getElementById("refreshButton");
    if (refresh) refresh.addEventListener("click", () => renderCleverBar());
    setInterval(renderCleverBar, 60 * 60 * 1000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) renderCleverBar(); });
  }

  // Eksporteres kun for de automatiske, lokale kontroller.
  if (typeof module !== "undefined" && module.exports) module.exports = { cleverHourApplies, cleverRate, cleverMonthToDate, rowsToHours, explanationLines };
})();
