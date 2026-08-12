"use strict";

// Pointage night/sunday/holiday uses Date#getHours / getDay — lock Swiss wall-clock.
process.env.TZ = "Europe/Zurich";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const rh = require("../js/rh-pointage-hours.js");

describe("isFeriesCH", () => {
  it("detects fixed federal holidays", () => {
    assert.equal(rh.isFeriesCH(new Date(2026, 0, 1)), true); // Nouvel An
    assert.equal(rh.isFeriesCH(new Date(2026, 7, 1)), true); // 1er août
    assert.equal(rh.isFeriesCH(new Date(2026, 11, 25)), true); // Noël
    assert.equal(rh.isFeriesCH(new Date(2026, 2, 10)), false); // weekday
  });

  it("detects movable Easter-based holidays (2026)", () => {
    // Easter Sunday 2026-04-05 → Good Friday 04-03, Easter Monday 04-06
    assert.equal(rh.isFeriesCH(new Date(2026, 3, 3)), true);
    assert.equal(rh.isFeriesCH(new Date(2026, 3, 6)), true);
    // Ascension = Easter + 39 → 2026-05-14
    assert.equal(rh.isFeriesCH(new Date(2026, 4, 14)), true);
  });
});

describe("calculerHeuresDetailees", () => {
  it("returns zeros for missing bounds", () => {
    assert.deepEqual(rh.calculerHeuresDetailees(null, null, 0), {
      heures_total: 0,
      heures_nuit: 0,
      heures_dimanche: 0,
      heures_feries: 0,
      heures_supp: 0
    });
  });

  it("subtracts pause, caps overtime above 8h, counts night 23h–6h", () => {
    // Wednesday 2026-08-12 20:00–04:00 (+01), 30 min pause
    // Total span 8h − 0.5 pause = 7.5h worked; nuit 23–4 = 5h (not 23–6 window end for short shift)
    const r = rh.calculerHeuresDetailees(
      "2026-08-12T20:00:00+02:00",
      "2026-08-13T04:00:00+02:00",
      30
    );
    assert.equal(r.heures_total, 7.5);
    assert.equal(r.heures_supp, 0);
    assert.equal(r.heures_nuit, 5);
    assert.equal(r.heures_dimanche, 0);
    assert.equal(r.heures_feries, 0);
  });

  it("counts sunday minutes and overtime after pause", () => {
    // Sunday 2026-08-09 08:00–18:00 = 10h − 60 pause = 9h → 1h supp; all sunday
    const r = rh.calculerHeuresDetailees(
      "2026-08-09T08:00:00+02:00",
      "2026-08-09T18:00:00+02:00",
      60
    );
    assert.equal(r.heures_total, 9);
    assert.equal(r.heures_supp, 1);
    assert.equal(r.heures_dimanche, 10);
    assert.equal(r.heures_nuit, 0);
  });

  it("attributes holiday minutes instead of sunday on 1 August", () => {
    // Saturday 2026-08-01 is Fête nationale
    const r = rh.calculerHeuresDetailees(
      "2026-08-01T09:00:00+02:00",
      "2026-08-01T12:00:00+02:00",
      0
    );
    assert.equal(r.heures_total, 3);
    assert.equal(r.heures_feries, 3);
    assert.equal(r.heures_dimanche, 0);
  });
});
