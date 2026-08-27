"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const tva = require("../js/finances-tva.js");

describe("normTvaKey", () => {
  it("snaps near CH rates and zeros tiny/invalid values", () => {
    assert.equal(tva.normTvaKey(8.1), "8.1");
    assert.equal(tva.normTvaKey(8.05), "8.1");
    assert.equal(tva.normTvaKey(2.55), "2.6");
    assert.equal(tva.normTvaKey(3.8), "3.8");
    assert.equal(tva.normTvaKey(0), "0");
    assert.equal(tva.normTvaKey("x"), "0");
    assert.equal(tva.normTvaKey(7.7), "7.70");
  });
});

describe("colixoTtcSplit", () => {
  it("splits TTC with factor 1.081 so HT + TVA = TTC", () => {
    const s = tva.colixoTtcSplit(108.1);
    assert.equal(tva.COLIXO_TTC_FACTOR, 1.081);
    assert.ok(Math.abs(s.ht - 100) < 1e-9);
    assert.ok(Math.abs(s.tva - 8.1) < 1e-9);
    assert.equal(s.ttc, 108.1);
    assert.ok(Math.abs(s.ht + s.tva - s.ttc) < 1e-12);
  });

  it("treats missing/invalid as zero", () => {
    assert.deepEqual(tva.colixoTtcSplit(null), { ttc: 0, ht: 0, tva: 0 });
    assert.deepEqual(tva.colixoTtcSplit("nope"), { ttc: 0, ht: 0, tva: 0 });
  });
});

describe("brimotComptaOk", () => {
  it("accepts facture/payee and rejects devis or other statuses", () => {
    assert.equal(tva.brimotComptaOk({ statut: "facture" }), true);
    assert.equal(tva.brimotComptaOk({ statut: "payee" }), true);
    assert.equal(tva.brimotComptaOk({ statut: "facture", type: "devis" }), false);
    assert.equal(tva.brimotComptaOk({ statut: "brouillon" }), false);
    assert.equal(tva.brimotComptaOk(null), false);
  });
});

describe("aggregateTvaBuckets", () => {
  const colixo = [{ price_chf: 108.1 }, { price_chf: 216.2 }];
  const brimot = [
    {
      statut: "facture",
      tva_pct: 8.1,
      montant_ht: 50,
      montant_tva: 4.05,
      montant_ttc: 54.05
    },
    {
      statut: "payee",
      tva_pct: 2.55,
      montant_ht: 100,
      montant_tva: 2.6,
      montant_ttc: 102.6
    },
    {
      type: "devis",
      statut: "facture",
      tva_pct: 8.1,
      montant_ht: 999,
      montant_tva: 80,
      montant_ttc: 1079
    }
  ];

  it("aggregates Colixo-only at 8.1%", () => {
    const { rowsTva, tot } = tva.aggregateTvaBuckets({
      entity: "colixo",
      colixoTransports: colixo,
      brimotFactures: brimot
    });
    assert.equal(tot.nb, 2);
    assert.ok(Math.abs(tot.ttc - 324.3) < 1e-9);
    assert.equal(rowsTva.length, 1);
    assert.equal(rowsTva[0].taux, "8.1");
    assert.ok(Math.abs(rowsTva[0].ht - 300) < 1e-9);
  });

  it("merges Brimot rates (snapping 2.55→2.6) and skips devis", () => {
    const { rowsTva, tot } = tva.aggregateTvaBuckets({
      entity: "brimot",
      colixoTransports: colixo,
      brimotFactures: brimot
    });
    assert.equal(tot.nb, 2);
    assert.ok(Math.abs(tot.ht - 150) < 1e-9);
    const rates = rowsTva.map((r) => r.taux);
    assert.deepEqual(rates, ["8.1", "2.6"]);
  });

  it("combines both entities into shared buckets", () => {
    const { rowsTva, tot } = tva.aggregateTvaBuckets({
      entity: "both",
      colixoTransports: colixo,
      brimotFactures: brimot
    });
    assert.equal(tot.nb, 4);
    const normal = rowsTva.find((r) => r.taux === "8.1");
    assert.ok(Math.abs(normal.ht - 350) < 1e-9);
  });
});
