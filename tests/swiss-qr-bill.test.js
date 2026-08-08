"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const qr = require("../js/swiss-qr-bill.js");

describe("splitStreetAndBuilding", () => {
  it("splits street name and building number", () => {
    assert.deepEqual(qr.splitStreetAndBuilding("Impasse des Griottes 3"), {
      street: "Impasse des Griottes",
      building: "3"
    });
    assert.deepEqual(qr.splitStreetAndBuilding("Rue du Lac 12A"), {
      street: "Rue du Lac",
      building: "12A"
    });
  });

  it("keeps whole value as street when no trailing number", () => {
    assert.deepEqual(qr.splitStreetAndBuilding("Yverdon-les-Bains"), {
      street: "Yverdon-les-Bains",
      building: ""
    });
  });

  it("returns empty parts for blank input", () => {
    assert.deepEqual(qr.splitStreetAndBuilding(""), { street: "", building: "" });
    assert.deepEqual(qr.splitStreetAndBuilding(null), { street: "", building: "" });
  });
});

describe("buildQRRef", () => {
  it("returns 27 digits with recursive Mod10 check digit", () => {
    const ref = qr.buildQRRef("FAC-2026-0042");
    assert.match(ref, /^\d{27}$/);

    const digits = ref.slice(0, 26);
    const table = [0, 9, 4, 6, 8, 2, 7, 1, 3, 5];
    let carry = 0;
    for (const d of digits) carry = table[(carry + parseInt(d, 10)) % 10];
    assert.equal(ref.slice(-1), String((10 - carry) % 10));
    assert.equal(digits.endsWith("20260042".padStart(26, "0").slice(-8)), true);
  });

  it("avoids all-zero references by forcing a trailing 1 in the seed", () => {
    const ref = qr.buildQRRef("ABC");
    assert.match(ref, /^\d{27}$/);
    assert.equal(ref.slice(0, 26), "0".repeat(25) + "1");
  });

  it("is stable for the same invoice number", () => {
    assert.equal(qr.buildQRRef("FAC-2026-0001"), qr.buildQRRef("FAC-2026-0001"));
  });
});

describe("buildSwissQrLines / buildSwissQrPayload", () => {
  const creditor = {
    name: "Brimot Nettoyage",
    address: "Impasse des Griottes 3",
    npa: "1462",
    ville: "Yvonand",
    pays: "CH"
  };

  it("builds SPC 0200 payload with QRR reference and CHF amount", () => {
    const lines = qr.buildSwissQrLines({
      iban: "CH95 3000 5291 1478 8940 K",
      creditor,
      debtor: {
        name: "ACME SA",
        address: "Rue Centrale 10",
        npa: "1000",
        ville: "Lausanne",
        pays: "ch"
      },
      amount: 123.4,
      refSeed: "FAC-2026-0042",
      message: "Facture FAC-2026-0042"
    });

    assert.equal(lines[0], "SPC");
    assert.equal(lines[1], "0200");
    assert.equal(lines[2], "1");
    assert.equal(lines[3], "CH953000529114788940K");
    assert.equal(lines[5], "Brimot Nettoyage");
    assert.equal(lines[6], "Impasse des Griottes");
    assert.equal(lines[7], "3");
    assert.equal(lines[18], "123.40");
    assert.equal(lines[19], "CHF");
    assert.equal(lines[20], "S");
    assert.equal(lines[21], "ACME SA");
    assert.equal(lines[27], "QRR");
    assert.equal(lines[28], qr.buildQRRef("FAC-2026-0042"));
    assert.equal(lines[30], "EPD");
    assert.equal(lines.length, 32);

    const payload = qr.buildSwissQrPayload({
      iban: "CH953000529114788940K",
      creditor,
      debtor: { name: "ACME SA", npa: "1000", ville: "Lausanne" },
      amount: 10,
      reference: lines[28],
      message: "Facture FAC-2026-0042"
    });
    assert.equal(payload.split("\n")[0], "SPC");
    assert.equal(payload.includes("\nQRR\n"), true);
  });

  it("omits debtor block when address is incomplete", () => {
    const lines = qr.buildSwissQrLines({
      iban: "CH953000529114788940K",
      creditor,
      debtor: { name: "ACME SA" },
      amount: 50,
      refSeed: "FAC-1",
      message: "Facture FAC-1"
    });
    assert.equal(lines[20], "");
    assert.equal(lines[21], "");
    assert.equal(lines[24], "");
    assert.equal(lines[25], "");
    assert.equal(lines[27], "QRR");
  });

  it("truncates free-text message to 140 chars", () => {
    const long = "x".repeat(200);
    const lines = qr.buildSwissQrLines({
      iban: "CH953000529114788940K",
      creditor,
      amount: 1,
      reference: qr.buildQRRef("1"),
      message: long
    });
    assert.equal(lines[29].length, 140);
  });
});
