"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const prio = require("../js/dispatch-national-priority.js");

describe("normalizeServiceLevel", () => {
  it("maps aliases to express / 24h / 48h", () => {
    assert.equal(prio.normalizeServiceLevel({ service_level: "express" }), "express");
    assert.equal(prio.normalizeServiceLevel({ speed: "priority" }), "24h");
    assert.equal(prio.normalizeServiceLevel({ service_type: "prio" }), "24h");
    assert.equal(prio.normalizeServiceLevel({ service_level: "standard" }), "48h");
    assert.equal(prio.normalizeServiceLevel({}), "48h");
  });
});

describe("normalizeSwissPostcode", () => {
  it("extracts a valid Swiss NPA and rejects invalid values", () => {
    assert.equal(prio.normalizeSwissPostcode("1000 Lausanne"), "1000");
    assert.equal(prio.normalizeSwissPostcode("CH-1201"), "1201");
    assert.equal(prio.normalizeSwissPostcode("0123"), null);
    assert.equal(prio.normalizeSwissPostcode(""), null);
  });
});

describe("nextBusinessDay / addBusinessHours", () => {
  it("skips weekend when computing the next business day", () => {
    // Friday 2026-08-07 -> Monday 2026-08-10
    const friday = new Date(2026, 7, 7, 15, 0, 0);
    const next = prio.nextBusinessDay(friday);
    assert.equal(next.getDay(), 1);
    assert.equal(next.getDate(), 10);
  });

  it("lands on same-day 18:00 for ≤24h and skips weekends for 48h", () => {
    const monday = new Date(2026, 7, 10, 9, 0, 0); // Mon Aug 10
    const sameDay = prio.addBusinessHours(monday, 24);
    assert.equal(sameDay.getHours(), 18);
    assert.equal(sameDay.getDate(), 10);

    const twoDay = prio.addBusinessHours(monday, 48);
    // +1 business day from Monday => Tuesday 18:00
    assert.equal(twoDay.getDate(), 11);
    assert.equal(twoDay.getDay(), 2);
  });
});

describe("calculatePriorityScore", () => {
  const now = new Date("2026-08-11T10:00:00.000Z");

  it("ranks express above 24h and overdue above on-time", () => {
    const base = {
      origin_region_code: "ROM",
      destination_region_code: "ROM",
      latest_delivery_date: "2026-08-11T20:00:00.000Z" // 10h left
    };
    const express = prio.calculatePriorityScore(
      { ...base, service_level: "express" },
      now
    );
    const day = prio.calculatePriorityScore({ ...base, service_level: "24h" }, now);
    const std = prio.calculatePriorityScore({ ...base, service_level: "48h" }, now);
    assert.ok(express > day);
    assert.ok(day > std);

    const overdue = prio.calculatePriorityScore(
      {
        ...base,
        service_level: "48h",
        latest_delivery_date: "2026-08-11T08:00:00.000Z"
      },
      now
    );
    // overdue (+100) outranks on-time <18h (+25)
    assert.equal(overdue, 110);
    assert.ok(overdue > std);
  });

  it("adds inter-region urgency", () => {
    const local = prio.calculatePriorityScore(
      {
        service_level: "48h",
        origin_region_code: "ROM",
        destination_region_code: "ROM",
        latest_delivery_date: "2026-08-12T10:00:00.000Z"
      },
      now
    );
    const cross = prio.calculatePriorityScore(
      {
        service_level: "48h",
        origin_region_code: "ROM",
        destination_region_code: "ALE",
        latest_delivery_date: "2026-08-12T10:00:00.000Z"
      },
      now
    );
    assert.equal(cross, local + 10);
  });
});
