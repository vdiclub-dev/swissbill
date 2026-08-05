"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const mapping = require("../client/js/import-mapping.js");

describe("detectColumnMapping", () => {
  it("maps common French import headers", () => {
    const detected = mapping.detectColumnMapping([
      "Référence client",
      "Nom destinataire",
      "Adresse livraison",
      "NPA",
      "Ville",
      "Nombre de colis",
      "Poids kg",
      "Code tarif"
    ]);

    assert.equal(detected["Référence client"], "external_reference");
    assert.equal(detected["Nom destinataire"], "delivery_name");
    assert.equal(detected["Adresse livraison"], "delivery_address");
    assert.equal(detected["NPA"], "delivery_zip");
    assert.equal(detected["Ville"], "delivery_city");
    assert.equal(detected["Nombre de colis"], "parcel_count");
    assert.equal(detected["Poids kg"], "weight_kg");
    assert.equal(detected["Code tarif"], "tariff_code");
  });

  it("maps an explicit delivery address header and ignores unknown columns", () => {
    const detected = mapping.detectColumnMapping(["ColonneInconnueXYZ", "Adresse livraison"]);
    assert.equal(detected["Adresse livraison"], "delivery_address");
    assert.equal(detected.ColonneInconnueXYZ || "", "");
  });
});

describe("validateMapping", () => {
  it("requires core delivery fields", () => {
    const ok = mapping.validateMapping({
      A: "external_reference",
      B: "delivery_name",
      C: "delivery_address",
      D: "delivery_zip",
      E: "delivery_city",
      F: "parcel_count"
    });
    assert.equal(ok.ok, true);

    const bad = mapping.validateMapping({ A: "external_reference", B: "weight_kg" });
    assert.equal(bad.ok, false);
    assert.ok(bad.missing.includes("delivery_name"));
    assert.ok(bad.missing.includes("parcel_count"));
  });
});

describe("applyMapping", () => {
  it("coerces numeric parcel/weight fields and keeps raw data", () => {
    const headers = mapping.detectColumnMapping([
      "Référence",
      "Destinataire",
      "Adresse",
      "NPA",
      "Ville",
      "Colis",
      "Poids"
    ]);
    const row = {
      Référence: "CMD-1",
      Destinataire: "Alice",
      Adresse: "Rue 1",
      NPA: "1200",
      Ville: "Genève",
      Colis: "3",
      Poids: "12,5"
    };
    const out = mapping.applyMapping(row, headers, { service_level: "eco_48h" });
    assert.equal(out.external_reference, "CMD-1");
    assert.equal(out.parcel_count, 3);
    assert.equal(out.weight_kg, 12.5);
    assert.equal(out.service_level, "eco_48h");
    assert.equal(out.raw_import_data.Poids, "12,5");
  });
});
