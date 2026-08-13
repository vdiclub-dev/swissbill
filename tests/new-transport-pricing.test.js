"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const nt = require("../js/new-transport-pricing.js");

describe("computeNewTransportPrice", () => {
  it("returns null without a finite distance", () => {
    assert.equal(nt.computeNewTransportPrice({}), null);
    assert.equal(nt.computeNewTransportPrice({ distanceKm: NaN }), null);
  });

  it("computes base + km + kg before surcharges", () => {
    // 18 + 10*1.8 + 4*0.5 = 18 + 18 + 2 = 38
    const r = nt.computeNewTransportPrice({ distanceKm: 10, weightKg: 4 });
    assert.equal(r.kmCost, 18);
    assert.equal(r.kgCost, 2);
    assert.equal(r.urgentSurcharge, 0);
    assert.equal(r.price, 38);
  });

  it("stacks urgent (+80%) then night (+30%) on the running total", () => {
    // base path 38 → urgent 30.4 → 68.4 → night 20.52 → 88.92 → ceil to 0.05 → 88.95
    const r = nt.computeNewTransportPrice({
      distanceKm: 10,
      weightKg: 4,
      priority: "urgent",
      nightDelivery: true
    });
    assert.ok(Math.abs(r.urgentSurcharge - 30.4) < 1e-9);
    assert.ok(Math.abs(r.nightSurcharge - 20.52) < 1e-9);
    assert.equal(r.price, 88.95);
  });

  it("adds express / same_day flats and enforces floor 25", () => {
    const express = nt.computeNewTransportPrice({
      distanceKm: 1,
      weightKg: 0,
      serviceType: "express"
    });
    // 18 + 1.8 + 15 = 34.8
    assert.equal(express.serviceSurcharge, 15);
    assert.equal(express.price, 34.8);

    const sameDay = nt.computeNewTransportPrice({
      distanceKm: 1,
      weightKg: 0,
      serviceType: "same_day"
    });
    assert.equal(sameDay.serviceSurcharge, 25);
    assert.equal(sameDay.price, 44.8);

    const floor = nt.computeNewTransportPrice({ distanceKm: 0, weightKg: 0 });
    assert.equal(floor.price, 25);
  });

  it("rounds up to the next 0.05 CHF", () => {
    assert.equal(nt.roundUpTo005(25.01), 25.05);
    assert.equal(nt.roundUpTo005(25.05), 25.05);
    assert.equal(nt.roundUpTo005(25), 25);
  });
});
