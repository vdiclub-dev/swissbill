"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const rh = require("../js/rh-planning-hours.js");

describe("timeToMin / shiftDurationHours", () => {
  it("parses HH:MM and subtracts pause", () => {
    assert.equal(rh.timeToMin("08:30"), 510);
    assert.equal(
      rh.shiftDurationHours({
        heure_debut: "07:00",
        heure_fin: "15:45",
        pause_type: "bloc",
        pause_minutes: 45
      }),
      (8 * 60 + 45 - 45) / 60
    );
  });

  it("handles overnight shifts and pause_type none", () => {
    assert.equal(
      rh.shiftDurationHours({
        heure_debut: "22:00",
        heure_fin: "06:00",
        pause_type: "none",
        pause_minutes: 45
      }),
      8
    );
  });
});

describe("getShiftType", () => {
  it("classifies night / afternoon / split / day", () => {
    assert.equal(rh.getShiftType({ heure_debut: "21:00", heure_fin: "05:00" }), "night");
    assert.equal(rh.getShiftType({ heure_debut: "14:00", heure_fin: "22:00" }), "afternoon");
    assert.equal(
      rh.getShiftType({ heure_debut: "07:00", heure_fin: "15:00", pause_type: "split" }),
      "split"
    );
    assert.equal(rh.getShiftType({ heure_debut: "07:00", heure_fin: "15:00" }), "day");
  });
});

describe("calcNightMinutes (23h–5h)", () => {
  it("counts only minutes inside the night window", () => {
    // 22:00–06:00 → 23:00–05:00 = 6h = 360 min
    assert.equal(
      rh.calcNightMinutes({ heure_debut: "22:00", heure_fin: "06:00" }),
      360
    );
    // Full day shift → 0
    assert.equal(
      rh.calcNightMinutes({ heure_debut: "08:00", heure_fin: "16:00" }),
      0
    );
    // Entirely inside night → all minutes
    assert.equal(
      rh.calcNightMinutes({ heure_debut: "23:30", heure_fin: "04:30" }),
      5 * 60
    );
  });

  it("exposes 10% night bonus hours", () => {
    assert.ok(Math.abs(rh.nightBonusHours(360) - 0.6) < 1e-9);
  });
});

describe("restHoursBetween / isInsufficientRest", () => {
  it("flags rest under 9h but ignores large negative gaps", () => {
    process.env.TZ = "Europe/Zurich";
    const prev = { date: "2026-08-10", heure_fin: "22:00" };
    const tooSoon = { date: "2026-08-11", heure_debut: "05:00" };
    const ok = { date: "2026-08-11", heure_debut: "08:00" };
    assert.equal(rh.restHoursBetween(prev, tooSoon), 7);
    assert.equal(rh.isInsufficientRest(prev, tooSoon), true);
    assert.equal(rh.isInsufficientRest(prev, ok), false);
  });
});
