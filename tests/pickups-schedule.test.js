"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fx = require("../js/pickups-schedule.js");

describe("postcodeFrom / cityFromAddress", () => {
  it("extracts Swiss NPA and city after the postcode", () => {
    assert.equal(fx.postcodeFrom("Rue du Lac 12, 1003 Lausanne"), "1003");
    assert.equal(fx.cityFromAddress("Rue du Lac 12, 1003 Lausanne"), "Lausanne");
    assert.equal(fx.postcodeFrom("Geneva"), "");
    assert.equal(fx.postcodeFrom("0123 invalid leading zero"), "");
  });
});

describe("dayIndex", () => {
  it("maps Sunday to 7 and Monday to 1", () => {
    assert.equal(fx.dayIndex(new Date("2026-08-17T12:00:00")), 1); // Monday
    assert.equal(fx.dayIndex(new Date("2026-08-16T12:00:00")), 7); // Sunday
  });
});

describe("scheduleMatchesDate", () => {
  it("rejects inactive schedules", () => {
    assert.equal(
      fx.scheduleMatchesDate(
        { is_active: false, frequency_type: "daily" },
        new Date("2026-08-17T12:00:00")
      ),
      false
    );
  });

  it("matches daily regardless of weekday", () => {
    assert.equal(
      fx.scheduleMatchesDate(
        { is_active: true, frequency_type: "daily" },
        new Date("2026-08-16T12:00:00")
      ),
      true
    );
  });

  it("matches weekly days_of_week using ISO-style Mon=1…Sun=7", () => {
    const schedule = { is_active: true, days_of_week: [1, 3, 5] };
    assert.equal(fx.scheduleMatchesDate(schedule, new Date("2026-08-17T12:00:00")), true);
    assert.equal(fx.scheduleMatchesDate(schedule, new Date("2026-08-18T12:00:00")), false);
    assert.equal(fx.scheduleDays({ days_of_week: ["2", 0, null, 4] }).join(","), "2,4");
  });
});

describe("findPostalZone", () => {
  it("uses fallback bands when no DB zones provided", () => {
    const lausanne = fx.findPostalZone("1003");
    assert.equal(lausanne.region_code, "ROM");
    assert.equal(lausanne.zone_code, "ROM_VD_GE");

    const zurich = fx.findPostalZone("8001 Zürich");
    assert.equal(zurich.region_code, "ALE");
    assert.equal(zurich.zone_code, "ALE_ZH_AG");

    assert.equal(fx.findPostalZone(""), null);
  });

  it("prefers provided zone list over fallback", () => {
    const custom = [{ postcode_from: 1000, postcode_to: 1010, region_code: "X", zone_code: "CUSTOM" }];
    assert.equal(fx.findPostalZone("1003", custom).zone_code, "CUSTOM");
    assert.equal(fx.findPostalZone("1200", custom), null);
  });
});

describe("pickupPayloadFromSchedule", () => {
  it("builds recurring pickup payload with postal region defaults", () => {
    const payload = fx.pickupPayloadFromSchedule(
      {
        id: "sch-1",
        client_id: "cli-9",
        pickup_address: "Avenue de la Gare 1, 1003 Lausanne",
        pickup_lat: 46.5,
        pickup_lng: 6.6,
        time_window_start: "08:00:00",
        time_window_end: "10:30:00",
        estimated_parcels: 4
      },
      "2026-08-20"
    );
    assert.equal(payload.schedule_id, "sch-1");
    assert.equal(payload.pickup_date, "2026-08-20");
    assert.equal(payload.pickup_postcode, "1003");
    assert.equal(payload.pickup_city, "Lausanne");
    assert.equal(payload.origin_region_code, "ROM");
    assert.equal(payload.origin_zone_code, "ROM_VD_GE");
    assert.equal(payload.source, "recurring");
    assert.equal(payload.status, "pending");
    assert.equal(payload.estimated_parcels, 4);
  });

  it("falls back to ROM / PICKUP_MANUAL when postcode missing", () => {
    const payload = fx.pickupPayloadFromSchedule(
      { id: "sch-2", pickup_address: "Somewhere without NPA" },
      "2026-08-20"
    );
    assert.equal(payload.pickup_postcode, null);
    assert.equal(payload.origin_region_code, "ROM");
    assert.equal(payload.origin_zone_code, "PICKUP_MANUAL");
  });
});
