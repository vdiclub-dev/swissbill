"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const d = require("../js/dispatch-national-decision.js");

const POSTAL = [
  { postcode_from: 1000, postcode_to: 1199, region_code: "ROM", zone_code: "ROM_VD_GE" },
  { postcode_from: 8000, postcode_to: 8099, region_code: "ALE", zone_code: "ALE_ZH_AG" }
];

const ZONES = [
  {
    code: "ROM_VD_GE",
    region_code: "ROM",
    service_24h: true,
    service_express: true,
    direct_colixo: true
  },
  {
    code: "ALE_ZH_AG",
    region_code: "ALE",
    service_24h: true,
    service_express: false,
    direct_colixo: false,
    default_partner_required: true
  },
  {
    code: "ROM_VS",
    region_code: "ROM",
    service_24h: false,
    service_express: true,
    direct_colixo: false,
    default_partner_required: true
  }
];

const LINEHAULS = [
  {
    id: "lh1",
    name: "ROM→ALE nuit",
    active: true,
    origin_region_code: "ROM",
    destination_region_code: "ALE",
    service_levels: ["48h", "24h"]
  },
  {
    id: "lh-inactive",
    name: "dead",
    active: false,
    origin_region_code: "ROM",
    destination_region_code: "ALE",
    service_levels: ["48h"]
  }
];

const PARTNERS = [
  {
    id: "p1",
    name: "Partner ZH",
    active: true,
    zone_codes: ["ALE_ZH_AG"],
    service_levels: ["48h", "express"]
  },
  {
    id: "p-std",
    name: "Partner VS",
    active: true,
    zone_codes: ["ROM_VS"],
    service_levels: ["standard"]
  }
];

function catalog(extra) {
  return Object.assign(
    {
      zones: ZONES,
      postalZones: POSTAL,
      linehauls: LINEHAULS,
      partners: PARTNERS
    },
    extra || {}
  );
}

describe("normalizeServiceLevel", () => {
  it("maps aliases without mangling priority", () => {
    assert.equal(d.normalizeServiceLevel({ service_level: "express" }), "express");
    assert.equal(d.normalizeServiceLevel({ speed: "priority" }), "24h");
    assert.equal(d.normalizeServiceLevel({ service_type: "prio" }), "24h");
    assert.equal(d.normalizeServiceLevel({ service_level: "standard" }), "48h");
    assert.equal(d.normalizeServiceLevel({}), "48h");
  });
});

describe("assignOriginAndDestinationZones", () => {
  it("resolves NPA from address fields and defaults unknown to ROM", () => {
    const o = d.assignOriginAndDestinationZones(
      {
        pickup_address: "Rue du Midi 1, 1003 Lausanne",
        delivery_postal: "8001"
      },
      POSTAL
    );
    assert.equal(o.pickup_postcode, "1003");
    assert.equal(o.delivery_postcode, "8001");
    assert.equal(o.origin_region_code, "ROM");
    assert.equal(o.destination_region_code, "ALE");
    assert.equal(o.origin_zone_code, "ROM_VD_GE");
    assert.equal(o.destination_zone_code, "ALE_ZH_AG");
  });

  it("preserves explicit region/zone overrides", () => {
    const o = d.assignOriginAndDestinationZones(
      {
        pickup_postcode: "1000",
        delivery_postcode: "8000",
        origin_region_code: "TIC",
        destination_zone_code: "CUSTOM"
      },
      POSTAL
    );
    assert.equal(o.origin_region_code, "TIC");
    assert.equal(o.destination_zone_code, "CUSTOM");
  });
});

describe("findAvailableLinehaul / findAvailablePartner", () => {
  it("matches active linehaul; catalog with 48h still covers other levels", () => {
    assert.equal(
      d.findAvailableLinehaul(LINEHAULS, "ROM", "ALE", "24h").id,
      "lh1"
    );
    // Legacy fallback: presence of "48h" in service_levels also matches express.
    assert.equal(
      d.findAvailableLinehaul(LINEHAULS, "ROM", "ALE", "express").id,
      "lh1"
    );
    assert.equal(d.findAvailableLinehaul(LINEHAULS, "TIC", "ALE", "48h"), null);
    const only48 = [
      {
        id: "lh48",
        name: "any",
        active: true,
        origin_region_code: "ROM",
        destination_region_code: "ALE",
        service_levels: ["48h"]
      }
    ];
    assert.equal(d.findAvailableLinehaul(only48, "ROM", "ALE", "24h").id, "lh48");
  });

  it("matches partner zones and maps 48h↔standard", () => {
    assert.equal(
      d.findAvailablePartner(PARTNERS, "ALE_ZH_AG", "48h").id,
      "p1"
    );
    assert.equal(
      d.findAvailablePartner(PARTNERS, "ROM_VS", "48h").id,
      "p-std"
    );
    assert.equal(d.findAvailablePartner(PARTNERS, "ROM_VS", "24h"), null);
  });
});

describe("suggestDispatchDecision", () => {
  it("routes same-region Colixo zones to local_route", () => {
    const decision = d.suggestDispatchDecision(
      {
        pickup_postcode: "1000",
        delivery_postcode: "1003",
        service_level: "48h"
      },
      catalog()
    );
    assert.equal(decision.type, "local_route");
    assert.equal(decision.order.origin_region_code, "ROM");
  });

  it("prefers linehaul for cross-region when available", () => {
    const decision = d.suggestDispatchDecision(
      {
        pickup_postcode: "1000",
        delivery_postcode: "8001",
        service_level: "48h"
      },
      catalog()
    );
    assert.equal(decision.type, "linehaul");
    assert.equal(decision.linehaul.id, "lh1");
  });

  it("falls back to partner then manual when no linehaul", () => {
    const partnerOnly = d.suggestDispatchDecision(
      {
        pickup_postcode: "1000",
        delivery_postcode: "8001",
        service_level: "48h"
      },
      catalog({ linehauls: [] })
    );
    assert.equal(partnerOnly.type, "partner");
    assert.equal(partnerOnly.partner.id, "p1");

    const manual = d.suggestDispatchDecision(
      {
        pickup_postcode: "1000",
        delivery_postcode: "8001",
        service_level: "48h"
      },
      catalog({ linehauls: [], partners: [] })
    );
    assert.equal(manual.type, "manual");
    assert.equal(manual.requires_admin, true);
  });

  it("gates express: uncovered / Colixo direct / partner / manual", () => {
    const uncovered = d.suggestDispatchDecision(
      {
        pickup_postcode: "1000",
        delivery_postcode: "8001",
        service_level: "express"
      },
      catalog()
    );
    assert.equal(uncovered.type, "manual_express");
    assert.match(uncovered.reason, /Express non activé/);

    const direct = d.suggestDispatchDecision(
      {
        pickup_postcode: "1000",
        delivery_postcode: "1003",
        service_level: "express"
      },
      catalog()
    );
    assert.equal(direct.type, "local_route");
    assert.equal(direct.requires_admin, true);

    // ROM_VS is express-capable but has no express partner in the default catalog.
    const missingExpressPartner = d.suggestDispatchDecision(
      {
        origin_region_code: "ROM",
        destination_region_code: "ROM",
        destination_zone_code: "ROM_VS",
        service_level: "express"
      },
      catalog()
    );
    assert.equal(missingExpressPartner.type, "manual_express");

    const vsPartner = d.suggestDispatchDecision(
      {
        origin_region_code: "ALE",
        destination_region_code: "ROM",
        destination_zone_code: "ROM_VS",
        service_level: "express"
      },
      catalog({
        partners: [
          {
            id: "px",
            name: "Express VS",
            active: true,
            zone_codes: ["ROM_VS"],
            service_levels: ["express"]
          }
        ]
      })
    );
    assert.equal(vsPartner.type, "partner");
    assert.equal(vsPartner.partner.id, "px");

    const noPartner = d.suggestDispatchDecision(
      {
        origin_region_code: "ALE",
        destination_region_code: "ROM",
        destination_zone_code: "ROM_VS",
        service_level: "express"
      },
      catalog({ partners: [] })
    );
    assert.equal(noPartner.type, "manual_express");
    assert.match(noPartner.reason, /aucun transporteur/);
  });

  it("blocks 24h when zone disables it", () => {
    const decision = d.suggestDispatchDecision(
      {
        origin_region_code: "ROM",
        destination_region_code: "ROM",
        destination_zone_code: "ROM_VS",
        service_level: "24h"
      },
      catalog()
    );
    assert.equal(decision.type, "manual");
    assert.match(decision.reason, /24h non activé/);
  });
});
