"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const report = require("../client/js/csv-error-report.js");

describe("generateErrorCsv", () => {
  it("emits a French header row and semicolon-separated values", () => {
    const csv = report.generateErrorCsv([
      {
        rowNumber: 2,
        reference: "CMD-1",
        field: "delivery_zip",
        message: "NPA invalide",
        value: "12"
      }
    ]);
    const lines = csv.split("\n");
    assert.equal(lines[0], "ligne;reference;champ;message;valeur");
    assert.equal(lines[1], "2;CMD-1;delivery_zip;NPA invalide;12");
  });

  it("escapes quotes, semicolons and newlines for spreadsheet safety", () => {
    const csv = report.generateErrorCsv([
      {
        rowNumber: 5,
        reference: 'ACME; "VIP"',
        field: "message",
        message: "Ligne 1\nLigne 2",
        value: 'a;b"c'
      }
    ]);
    assert.ok(csv.includes('5;"ACME; ""VIP""";message;'));
    assert.ok(csv.includes('"Ligne 1\nLigne 2"'));
    assert.ok(csv.includes('"a;b""c"'));
  });

  it("tolerates empty or partial error objects", () => {
    const csv = report.generateErrorCsv([null, {}, { rowNumber: 1, message: "x" }]);
    const lines = csv.split("\n");
    assert.equal(lines.length, 4);
    assert.equal(lines[1], ";;;;");
    assert.equal(lines[3], "1;;;x;");
  });
});
