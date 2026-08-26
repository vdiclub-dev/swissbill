"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const sla = require("../js/dispatch-local-sla.js");

describe("getDispatchServiceLevel", () => {
  it("maps express/prio/same_day to 24h and defaults to 48h", () => {
    assert.equal(sla.getDispatchServiceLevel({ service_type: "express" }), "24h");
    assert.equal(sla.getDispatchServiceLevel({ speed: "prio" }), "24h");
    assert.equal(sla.getDispatchServiceLevel({ service_type: "same_day" }), "24h");
    assert.equal(sla.getDispatchServiceLevel({ service_type: "standard" }), "48h");
    assert.equal(sla.getDispatchServiceLevel({}), "48h");
  });
});

describe("calcDeliveryDate", () => {
  it("adds 1 business day for 24h and skips weekends", () => {
    // Friday validated → Monday delivery for 24h
    const d = sla.calcDeliveryDate({
      validated_at: "2026-08-07T10:00:00",
      service_type: "express"
    });
    assert.ok(d);
    assert.equal(d.getDay(), 1);
    assert.equal(d.getDate(), 10);
    assert.equal(d.getMonth(), 7);
  });

  it("adds 2 business days for 48h", () => {
    // Monday validated → Wednesday for 48h
    const d = sla.calcDeliveryDate({
      validated_at: "2026-08-10T09:00:00",
      service_type: "standard"
    });
    assert.ok(d);
    assert.equal(d.getDay(), 3);
    assert.equal(d.getDate(), 12);
  });

  it("returns null without validated_at", () => {
    assert.equal(sla.calcDeliveryDate({ service_type: "express" }), null);
  });
});

describe("getDispatchPriority / dispatchPriorityRank", () => {
  const now = new Date(2026, 7, 12, 10, 0, 0); // Wed Aug 12

  it("marks closed orders as done", () => {
    assert.equal(
      sla.getDispatchPriority({ status: "delivered", created_at: "2026-08-10" }, now),
      "done"
    );
    assert.equal(
      sla.getDispatchPriority({ admin_status: "refused", created_at: "2026-08-10" }, now),
      "done"
    );
  });

  it("flags 48h pending orders older than 1 day as reporte", () => {
    const order = {
      service_type: "standard",
      status: "pending",
      created_at: "2026-08-10T08:00:00",
      tournee_id: null
    };
    assert.equal(sla.getDispatchPriority(order, now), "48h_reporte");
    assert.equal(sla.dispatchPriorityRank(order, now), 0);
  });

  it("keeps same-day 48h and assigned 48h as 48h", () => {
    assert.equal(
      sla.getDispatchPriority(
        {
          service_type: "standard",
          status: "pending",
          created_at: "2026-08-12T08:00:00"
        },
        now
      ),
      "48h"
    );
    assert.equal(
      sla.getDispatchPriority(
        {
          service_type: "standard",
          status: "assigned",
          tournee_id: "t1",
          created_at: "2026-08-10T08:00:00"
        },
        now
      ),
      "48h"
    );
  });

  it("ranks 24h ahead of fresh 48h", () => {
    const express = { service_type: "express", created_at: "2026-08-12T08:00:00" };
    const std = { service_type: "standard", created_at: "2026-08-12T08:00:00" };
    assert.equal(sla.getDispatchPriority(express, now), "24h");
    assert.ok(sla.dispatchPriorityRank(express, now) < sla.dispatchPriorityRank(std, now));
  });
});

describe("routeHealth", () => {
  it("classifies normal / tolerance / watch / split", () => {
    assert.equal(sla.routeHealth(400, 40).cls, "route-normal");
    assert.equal(sla.routeHealth(600, 100).cls, "route-tolerance"); // density 100/600 > 0.15
    assert.equal(sla.routeHealth(600, 10).cls, "route-watch"); // density too low
    assert.equal(sla.routeHealth(700, 200).cls, "route-split");
  });
});
