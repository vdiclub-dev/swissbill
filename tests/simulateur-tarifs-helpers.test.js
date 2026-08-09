"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const helpers = require("../js/simulateur-tarifs-helpers.js");

describe("slugify / ensureUniqueCode", () => {
  it("slugifies accented tariff names used as auto codes", () => {
    assert.equal(helpers.slugify("Livraison régionale"), "livraison_regionale");
    assert.equal(helpers.slugify("  Eco 48h !! "), "eco_48h");
  });

  it("deduplicates codes within a save batch", () => {
    const used = new Set();
    assert.equal(helpers.ensureUniqueCode("", "Express local", used), "express_local");
    assert.equal(helpers.ensureUniqueCode("", "Express local", used), "express_local_2");
    assert.equal(helpers.ensureUniqueCode("custom", "Ignored", used), "custom");
    assert.equal(helpers.ensureUniqueCode("custom", "Ignored", used), "custom_2");
  });

  it("returns empty when label cannot produce a code", () => {
    assert.equal(helpers.ensureUniqueCode("", "!!!", new Set()), "");
  });
});

describe("normalizeTariff / toDbPayload", () => {
  it("applies defaults and coerces numbers", () => {
    const row = helpers.normalizeTariff({ label: "Test", base_price_chf: "12.5" });
    assert.equal(row.service_type, "eco");
    assert.equal(row.base_price_chf, 12.5);
    assert.equal(row.multiplier, 1);
    assert.equal(row.minimum_billable_weight_kg, 2);
    assert.equal(row.is_active, true);
    assert.equal(row.sort_order, 100);
  });

  it("treats explicit is_active=false as inactive", () => {
    assert.equal(helpers.normalizeTariff({ is_active: false }).is_active, false);
  });

  it("maps only persisted fields into the RPC payload", () => {
    const payload = helpers.toDbPayload(
      helpers.normalizeTariff({
        id: "uuid",
        code: "eco_a",
        label: "Eco A",
        service_type: "eco",
        isNew: true
      })
    );
    assert.equal(payload.code, "eco_a");
    assert.equal(payload.label, "Eco A");
    assert.equal("id" in payload, false);
    assert.equal("isNew" in payload, false);
  });
});

describe("isValidServiceType / formatSaveError", () => {
  it("accepts only eco/priority/express", () => {
    assert.equal(helpers.isValidServiceType("eco"), true);
    assert.equal(helpers.isValidServiceType("priority"), true);
    assert.equal(helpers.isValidServiceType("express"), true);
    assert.equal(helpers.isValidServiceType("same_day"), false);
  });

  it("maps duplicate-key and RLS errors to actionable French messages", () => {
    assert.match(
      helpers.formatSaveError({ message: "duplicate key value violates unique constraint pricing_simulator_tariffs_code_key" }),
      /existe déjà/
    );
    assert.match(
      helpers.formatSaveError({ message: "new row violates row-level security policy" }),
      /SQL 051/
    );
    assert.match(helpers.formatSaveError({ message: "Service tarif invalide" }), /Eco, Priority ou Express/);
    assert.equal(helpers.formatSaveError({ message: "boom" }), "boom");
  });
});
