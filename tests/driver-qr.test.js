"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const qr = require("../js/driver-qr.js");

describe("parseDriverQrPayload", () => {
  it("returns null for empty input", () => {
    assert.equal(qr.parseDriverQrPayload(""), null);
    assert.equal(qr.parseDriverQrPayload(null), null);
    assert.equal(qr.parseDriverQrPayload("   "), null);
  });

  it("parses JSON payloads with alternate id/order keys", () => {
    const parsed = qr.parseDriverQrPayload(
      JSON.stringify({ order_id: "abc-1", numero: "LC-1001" })
    );
    assert.equal(parsed.id, "abc-1");
    assert.equal(parsed.orderNumber, "LC-1001");
  });

  it("parses absolute URL query params used on parcel labels", () => {
    const parsed = qr.parseDriverQrPayload(
      "https://www.colixo.ch/admin/driver-app.html?id=11111111-1111-1111-1111-111111111111&order=LC-2048&token=xyz"
    );
    assert.equal(parsed.id, "11111111-1111-1111-1111-111111111111");
    assert.equal(parsed.orderNumber, "LC-2048");
  });

  it("extracts prefixed plain-text order tokens", () => {
    const parsed = qr.parseDriverQrPayload("Commande: LC-77");
    assert.equal(parsed.id, null);
    assert.equal(parsed.orderNumber, "LC-77");
  });

  it("detects UUID-looking plain tokens as ids", () => {
    const id = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    const parsed = qr.parseDriverQrPayload(id);
    assert.equal(parsed.id, id);
    assert.equal(parsed.orderNumber, id);
  });

  it("falls back to raw text as orderNumber for opaque scans", () => {
    const parsed = qr.parseDriverQrPayload("COL 12345");
    assert.equal(parsed.id, null);
    assert.equal(parsed.orderNumber, "COL 12345");
  });
});
